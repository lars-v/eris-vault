"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { characterClasses, characters } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import type { AwardedShare } from "@/lib/queries";
import { can } from "@/lib/roles";
import { CLASS_NAMES } from "@/lib/rules/advancement";
import { awardTooBig } from "@/lib/rules/levelup";
import { XP_LIMIT } from "@/lib/rules/overrides";
import { awardTotal, parseAward, sharesTooBig } from "@/lib/rules/xp-award";
import { requireUser } from "@/lib/session";

/**
 * `done` is the award just made, shown above the form. `doneAt` changes only when
 * an award goes through, and stays through a later error, so the page can start
 * a fresh form after each award without clearing one Jay is still fixing.
 */
export type AwardResult = { error: string | null; at: number; done: { note: string; shares: AwardedShare[] } | null; doneAt: number };

/**
 * Awards an adventure's XP (src/lib/rules/xp-award.ts, WW pp. 11-12) to the
 * characters Jay picked, each share to one class (an elf's goes to the class it
 * played as, table decision elf-starting-xp). Jay and admins only. All or
 * nothing: one share that can't be given stops the whole award. No single award
 * gains more than one level (Jay's ruling one-level-per-adventure). Each
 * character gets a `character.xp_awarded` audit entry, and the award as a whole
 * an `xp.award` entry, which /gm/xp lists.
 */
async function awardXpImpl(formData: FormData): Promise<AwardResult["done"]> {
  const viewer = await requireUser();
  if (!can.awardXp(viewer)) throw new Error("Only Jay and admins can award XP.");
  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("award") ?? ""));
  } catch {
    throw new Error("The award didn't come through. Reload the page and try again.");
  }
  const award = parseAward(raw);
  const { monsters, treasure, total } = awardTotal(award);
  const tooMuch = sharesTooBig(total, award.shares);
  if (tooMuch) throw new Error(tooMuch);

  const awardId = randomUUID();
  const shares = await db.transaction(async (tx) => {
    // Lock every character first, in one statement, so two awards can't interleave.
    const ids = award.shares.map((s) => s.characterId);
    const locked = await tx
      .select()
      .from(characters)
      .where(and(inArray(characters.id, ids), isNull(characters.deletedAt)))
      .orderBy(characters.id)
      .for("update");
    const out: AwardedShare[] = [];
    for (const s of award.shares) {
      const c = locked.find((x) => x.id === s.characterId);
      if (!c) throw new Error("A character in this award was deleted. Reload the page.");
      if (!can.editXp(viewer, c) || (c.status !== "submitted" && c.status !== "approved")) {
        throw new Error(`${c.name} isn't submitted or approved, so it can't get XP. Reload the page.`);
      }
      const [k] = await tx
        .select()
        .from(characterClasses)
        .where(and(eq(characterClasses.id, s.classId), eq(characterClasses.characterId, c.id)));
      if (!k) throw new Error(`${c.name} has no such class. Reload the page.`);
      const xp = k.xp + s.amount;
      if (xp > XP_LIMIT) throw new Error(`${c.name} would pass ${XP_LIMIT.toLocaleString("en-US")} XP.`);
      const tooBig = awardTooBig(c.race, k.class, k.xp, xp);
      if (tooBig) throw new Error(`${c.name} (${CLASS_NAMES[k.class]}, ${k.xp.toLocaleString("en-US")} XP): ${tooBig}`);
      await tx.update(characterClasses).set({ xp }).where(eq(characterClasses.id, k.id));
      await tx.update(characters).set({ updatedAt: new Date() }).where(eq(characters.id, c.id));
      await writeAudit(
        viewer,
        {
          action: "character.xp_awarded",
          characterId: c.id,
          before: { class: k.class, xp: k.xp },
          after: { class: k.class, xp, award: s.amount, note: award.note, awardId },
        },
        tx,
      );
      out.push({ characterId: c.id, name: c.name, class: k.class, amount: s.amount, xpBefore: k.xp, xpAfter: xp });
    }
    await writeAudit(
      viewer,
      {
        action: "xp.award",
        after: {
          awardId,
          note: award.note,
          total: total / 100,
          monsterXp: monsters / 100,
          treasureXp: treasure / 100,
          monsters: award.monsters,
          treasure: award.treasure,
          shares: out,
        },
      },
      tx,
    );
    return out;
  });

  revalidatePath("/gm");
  revalidatePath("/gm/xp");
  revalidatePath("/party");
  for (const s of shares) revalidatePath(`/characters/${s.characterId}`);
  return { note: award.note, shares };
}

export async function awardXp(prev: AwardResult, formData: FormData): Promise<AwardResult> {
  try {
    const done = await awardXpImpl(formData);
    const at = Date.now();
    return { error: null, at, done, doneAt: at };
  } catch (e) {
    unstable_rethrow(e);
    const msg = e instanceof Error ? e.message : "Something went wrong.";
    return { error: msg.slice(0, 300), at: Date.now(), done: null, doneAt: prev.doneAt };
  }
}
