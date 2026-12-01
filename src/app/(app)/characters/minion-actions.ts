"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { characters } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { can } from "@/lib/roles";
import { assignmentProblem, checkLoyalty, initialLoyalty } from "@/lib/rules/minions";
import { openTempChanges } from "@/lib/queries";
import { bonusScores } from "@/lib/rules/temporary";
import { requireUser } from "@/lib/session";

/**
 * Minions on the character sheet (src/lib/rules/minions.ts, WW pp. 12-15):
 * one character serving another. The player who owns both characters, or Jay
 * and admins, assign one; the player who owns either, or Jay and admins, let
 * one go; only Jay and admins change loyalty afterwards (WW p. 15). Every
 * change goes in the audit log, the player's too, so Jay sees who hired whom.
 */

export type MinionResult = { error: string | null; at: number };

const UUID = /^[0-9a-f-]{36}$/i;

/** Held while a pairing is checked and written, so two at once can't close a loop. */
const MINION_LOCK = 4_310_220;

async function run(impl: () => Promise<void>): Promise<MinionResult> {
  try {
    await impl();
    return { error: null, at: Date.now() };
  } catch (e) {
    unstable_rethrow(e);
    return { error: (e instanceof Error ? e.message : "Something went wrong.").slice(0, 200), at: Date.now() };
  }
}

function refresh(...ids: (string | null | undefined)[]) {
  for (const id of new Set(ids)) if (id) revalidatePath(`/characters/${id}`);
  revalidatePath("/party");
}

function idOf(fd: FormData, key: string) {
  const id = String(fd.get(key) ?? "");
  if (!UUID.test(id)) throw new Error("Choose a character.");
  return id;
}

/** Makes `minionId` serve `masterId`. Loyalty starts at the master's Charisma bonus (WW p. 15). */
export async function assignMinion(_prev: MinionResult, formData: FormData): Promise<MinionResult> {
  let changed: string[] = [];
  const result = await run(async () => {
    const viewer = await requireUser();
    const minionId = idOf(formData, "minionId");
    const masterId = idOf(formData, "masterId");
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${MINION_LOCK})`);
      const rows = await tx
        .select()
        .from(characters)
        .where(and(inArray(characters.id, [minionId, masterId]), isNull(characters.deletedAt)))
        .for("update");
      const minion = rows.find((r) => r.id === minionId);
      const master = rows.find((r) => r.id === masterId);
      if (!minion || !master) throw new Error("Unknown character");
      if (!can.assignMinion(viewer, minion, master)) {
        throw new Error("You can make one of your characters a minion of another of yours. Jay can pair any two.");
      }
      const links = await tx
        .select({ id: characters.id, masterId: characters.masterId })
        .from(characters)
        .where(isNull(characters.deletedAt));
      const masterOf = new Map(links.map((r) => [r.id, r.masterId]));
      // Serving someone still in the vault: let it go first, so a new master never
      // quietly replaces the old one or resets the loyalty Jay set.
      if (minion.masterId && minion.masterId !== masterId && masterOf.has(minion.masterId)) {
        const [old] = await tx.select({ name: characters.name }).from(characters).where(eq(characters.id, minion.masterId));
        throw new Error(`${minion.name} serves ${old?.name ?? "another character"}. Let ${minion.name} go first.`);
      }
      const problem = assignmentProblem(minion, master, masterOf);
      if (problem) throw new Error(problem);
      // Charisma changed for a time counts (table decision temporary-scores).
      const cha = bonusScores(master, await openTempChanges([master.id], tx)).cha ?? master.cha!;
      const loyalty = initialLoyalty(cha);
      await tx.update(characters).set({ masterId, loyalty, updatedAt: new Date() }).where(eq(characters.id, minionId));
      await writeAudit(
        viewer,
        {
          action: "minion.assigned",
          characterId: minionId,
          before: { masterId: minion.masterId, loyalty: minion.loyalty },
          after: { masterId, master: master.name, loyalty, cha },
        },
        tx,
      );
      changed = [minionId, masterId, minion.masterId ?? ""];
    });
  });
  refresh(...changed);
  return result;
}

/** Ends a minion's service. Its loyalty score goes with it. */
export async function releaseMinion(_prev: MinionResult, formData: FormData): Promise<MinionResult> {
  let changed: string[] = [];
  const result = await run(async () => {
    const viewer = await requireUser();
    const minionId = idOf(formData, "minionId");
    await db.transaction(async (tx) => {
      const [minion] = await tx
        .select()
        .from(characters)
        .where(and(eq(characters.id, minionId), isNull(characters.deletedAt)))
        .for("update");
      if (!minion) throw new Error("Unknown character");
      if (!minion.masterId) throw new Error(`${minion.name} serves no one.`);
      // A deleted master still names whose minion it was; only the minion's side decides then.
      const [master] = await tx
        .select({ ownerId: characters.ownerId, status: characters.status, name: characters.name, deletedAt: characters.deletedAt })
        .from(characters)
        .where(eq(characters.id, minion.masterId));
      if (!can.releaseMinion(viewer, minion, master && !master.deletedAt ? master : null)) {
        throw new Error("Only the players who own these characters, or Jay, can end this service.");
      }
      await tx.update(characters).set({ masterId: null, loyalty: null, updatedAt: new Date() }).where(eq(characters.id, minionId));
      await writeAudit(
        viewer,
        {
          action: "minion.released",
          characterId: minionId,
          before: { masterId: minion.masterId, master: master?.name ?? null, loyalty: minion.loyalty },
          after: { masterId: null, loyalty: null },
        },
        tx,
      );
      changed = [minionId, minion.masterId];
    });
  });
  refresh(...changed);
  return result;
}

/** Jay sets a minion's loyalty score (WW p. 15: "awarded by the referee"). */
export async function setLoyalty(_prev: MinionResult, formData: FormData): Promise<MinionResult> {
  let changed: string[] = [];
  const result = await run(async () => {
    const viewer = await requireUser();
    if (!can.setLoyalty(viewer)) throw new Error("Only Jay changes a minion's loyalty (WW p. 15).");
    const minionId = idOf(formData, "minionId");
    const raw = String(formData.get("loyalty") ?? "").trim().replace("−", "-");
    const loyalty = checkLoyalty(raw === "" ? NaN : Number(raw));
    if (typeof loyalty === "string") throw new Error(loyalty);
    await db.transaction(async (tx) => {
      const [minion] = await tx
        .select()
        .from(characters)
        .where(and(eq(characters.id, minionId), isNull(characters.deletedAt)))
        .for("update");
      if (!minion) throw new Error("Unknown character");
      if (!minion.masterId || minion.loyalty === null) throw new Error(`${minion.name} serves no one.`);
      if (minion.loyalty === loyalty) return;
      await tx.update(characters).set({ loyalty, updatedAt: new Date() }).where(eq(characters.id, minionId));
      await writeAudit(
        viewer,
        { action: "minion.loyalty_set", characterId: minionId, before: { loyalty: minion.loyalty }, after: { loyalty, masterId: minion.masterId } },
        tx,
      );
      changed = [minionId, minion.masterId];
    });
  });
  refresh(...changed);
  return result;
}
