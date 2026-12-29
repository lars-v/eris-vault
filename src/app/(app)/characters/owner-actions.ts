"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { characters, profiles, sheetUploads, users } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { can } from "@/lib/roles";
import { isGmAccount, requireUser } from "@/lib/session";

/**
 * Who a character belongs to. Any character on Jay's (the GM's) account is
 * free for a player to take from its sheet (`takeCharacter`), with no offer or
 * approval first; the first player to take it becomes its owner. Jay and
 * admins give any character to another account (`giveCharacter`), which is how
 * a character taken by mistake goes back. Not a game rule. Every change goes
 * in the audit log, the player's too.
 */

const UUID = /^[0-9a-f-]{36}$/i;

function idOf(fd: FormData) {
  const id = String(fd.get("id") ?? "");
  if (!UUID.test(id)) throw new Error("Unknown character");
  return id;
}

/** Runs the change; a refusal comes back to the sheet as `?error=`. */
async function onSheet(fd: FormData, tab: string | null, impl: (id: string) => Promise<void>) {
  const id = String(fd.get("id") ?? "");
  try {
    await impl(idOf(fd));
  } catch (e) {
    unstable_rethrow(e);
    const msg = (e instanceof Error ? e.message : "Something went wrong.").slice(0, 200);
    const q = new URLSearchParams({ ...(tab ? { tab } : {}), error: msg });
    redirect(`/characters/${encodeURIComponent(id)}?${q}`);
  }
  revalidatePath(`/characters/${id}`);
  revalidatePath("/party");
}

async function lockCharacter(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], id: string) {
  const [c] = await tx
    .select({ id: characters.id, name: characters.name, ownerId: characters.ownerId })
    .from(characters)
    .where(and(eq(characters.id, id), isNull(characters.deletedAt)))
    .for("update");
  if (!c) throw new Error("Unknown character");
  return c;
}

async function nameOf(userId: string) {
  const [u] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId));
  return u?.name ?? null;
}

/** The signed-in player takes a character on Jay's account. The row lock lets only one player have it. */
export async function takeCharacter(formData: FormData) {
  await onSheet(formData, null, async (id) => {
    const viewer = await requireUser();
    await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, id);
      if (c.ownerId === viewer.userId) throw new Error(`${c.name} is already yours.`);
      const ownerIsGm = await isGmAccount(c.ownerId);
      if (!can.takeCharacter(viewer, { ownerId: c.ownerId, ownerIsGm })) {
        throw new Error(
          ownerIsGm
            ? "Jay and admins use Give on the GM tab."
            : `Only characters Jay made can be taken. ${c.name} belongs to ${(await nameOf(c.ownerId)) ?? "someone else"}.`,
        );
      }
      await tx
        .update(characters)
        .set({ ownerId: viewer.userId, updatedAt: new Date() })
        .where(eq(characters.id, id));
      // An uploaded sheet goes with the character, so its new player can open it.
      await tx.update(sheetUploads).set({ ownerId: viewer.userId }).where(eq(sheetUploads.characterId, id));
      await writeAudit(
        viewer,
        {
          action: "character.taken",
          characterId: id,
          targetUserId: viewer.userId,
          before: { ownerId: c.ownerId, ownerName: await nameOf(c.ownerId) },
          after: { ownerId: viewer.userId, ownerName: viewer.name },
        },
        tx,
      );
    });
  });
}

/** Jay or an admin gives a character to another account. */
export async function giveCharacter(formData: FormData) {
  await onSheet(formData, "gm", async (id) => {
    const viewer = await requireUser();
    if (!can.giveCharacter(viewer)) throw new Error("Only Jay and admins give characters to someone else.");
    const to = String(formData.get("to") ?? "");
    const [target] = await db
      .select({ name: users.name, status: profiles.status })
      .from(users)
      .leftJoin(profiles, eq(profiles.userId, users.id))
      .where(eq(users.id, to))
      .limit(1);
    if (!target || (target.status ?? "active") !== "active") throw new Error("Choose an active account.");
    await db.transaction(async (tx) => {
      const c = await lockCharacter(tx, id);
      if (c.ownerId === to) throw new Error(`${c.name} already belongs to ${target.name ?? "that account"}.`);
      await tx
        .update(characters)
        .set({ ownerId: to, updatedAt: new Date() })
        .where(eq(characters.id, id));
      await tx.update(sheetUploads).set({ ownerId: to }).where(eq(sheetUploads.characterId, id));
      await writeAudit(
        viewer,
        {
          action: "character.given",
          characterId: id,
          targetUserId: to,
          before: { ownerId: c.ownerId, ownerName: await nameOf(c.ownerId) },
          after: { ownerId: to, ownerName: target.name },
        },
        tx,
      );
    });
  });
}
