"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { characterClasses, characters, inventory } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { can } from "@/lib/roles";
import { cappedLevelFor } from "@/lib/rules/advancement";
import { playStateOpen } from "@/lib/rules/overrides";
import { checkBuySpellBook, SPELL_BOOK_UNITS, spellBookState } from "@/lib/rules/spell-books";
import { castsSpells } from "@/lib/rules/spells";
import { requireUser } from "@/lib/session";

/**
 * Buying the spellbook or prayer scroll for a level of spells (WW p. 25,
 * Jay's ruling spell-book-costs): its cost comes off the gold and the book
 * goes in the gear, weighing one unit, or a prayer scroll nothing. Like
 * coins: the player once approved, Jay and admins once submitted. Only Jay
 * and admins add one without payment (a book found, or an offering made in
 * treasure). Every purchase is audited, the player's too, so Jay sees it.
 */

export type SpellBookResult = { error: string | null; at: number };

const UUID = /^[0-9a-f-]{36}$/i;

export async function buySpellBook(_prev: SpellBookResult, formData: FormData): Promise<SpellBookResult> {
  try {
    await buySpellBookImpl(formData);
    return { error: null, at: Date.now() };
  } catch (e) {
    unstable_rethrow(e);
    const msg = e instanceof Error ? e.message : "Something went wrong.";
    return { error: msg.slice(0, 240), at: Date.now() };
  }
}

async function buySpellBookImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = String(formData.get("id") ?? "");
  const spellLevel = Number(formData.get("spellLevel"));
  const free = formData.get("free") === "1";
  if (!UUID.test(id)) throw new Error("Unknown character");
  if (!Number.isInteger(spellLevel)) throw new Error("Choose a level of spells.");
  const staff = can.approve(viewer);
  if (free && !staff) throw new Error("Only Jay can add a book without payment.");

  await db.transaction(async (tx) => {
    const [c] = await tx
      .select()
      .from(characters)
      .where(and(eq(characters.id, id), isNull(characters.deletedAt)))
      .for("update");
    if (!c) throw new Error("Unknown character");
    if (!can.editPlayState(viewer, c)) throw new Error("Only the player or Jay can buy books for this character.");
    if (!playStateOpen(c.status, staff)) {
      throw new Error(staff ? "Books are bought once the character is submitted." : "You can buy books once Jay approves the character.");
    }
    const [k] = await tx
      .select()
      .from(characterClasses)
      .where(and(eq(characterClasses.characterId, id), eq(characterClasses.active, true)));
    if (!k || !castsSpells(k.class)) throw new Error("Only magic-users and clerics buy spellbooks and prayer scrolls (WW p. 25).");
    const owned = await tx
      .select({ level: inventory.spellBookLevel })
      .from(inventory)
      .where(eq(inventory.characterId, id));
    const level = cappedLevelFor(c.race, k.class, k.xp).level;
    const state = spellBookState(c.race, k.class, level, c.wis, owned.map((o) => o.level));
    const checked = checkBuySpellBook(state, spellLevel, c.coinsGp, free);
    if (typeof checked === "string") throw new Error(checked);

    const units = SPELL_BOOK_UNITS[k.class];
    const [item] = await tx
      .insert(inventory)
      .values({
        characterId: id,
        name: checked.line.name,
        kind: "Gear",
        quantity: 1,
        encUnits: units,
        // The magic-user's book is the price list's Spellbook (WW p. 17, "Special"; 1 unit, p. 18).
        catalogKey: k.class === "magic-user" ? "spellbook" : null,
        spellBookLevel: spellLevel,
        notes: free ? "Added by Jay without payment." : `Bought for ${checked.costGp.toLocaleString("en-US")} gp (WW p. 25).`,
      })
      .returning({ id: inventory.id });
    const gp = c.coinsGp - checked.costGp;
    await tx.update(characters).set({ coinsGp: gp, updatedAt: new Date() }).where(eq(characters.id, id));
    await writeAudit(
      viewer,
      {
        action: "character.spell_book_bought",
        characterId: id,
        before: { gp: c.coinsGp },
        after: { gp, itemId: item.id, name: checked.line.name, spellLevel, costGp: checked.costGp, free, encUnits: units },
      },
      tx,
    );
  });
  revalidatePath(`/characters/${id}`);
  revalidatePath("/party");
  revalidatePath("/gm");
}
