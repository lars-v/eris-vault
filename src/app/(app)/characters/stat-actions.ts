"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { and, count, eq, isNotNull, isNull, max } from "drizzle-orm";
import { db } from "@/db";
import { characterClasses, characters, hitDice, inventory, rolls, sheetChanges, temporaryChanges } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { recordChange } from "@/lib/history";
import { can } from "@/lib/roles";
import { ABILITIES, ABILITY_NAMES, abilityModifier, type Ability } from "@/lib/rules/abilities";
import { HIT_DIE_ADJUST, hitDieGain } from "@/lib/rules/dice";
import { applyDrain, isDrainable, type DrainChange, type Drainable } from "@/lib/rules/energy-drain";
import {
  ALWAYS_AUDITED,
  canUndo,
  readDetail,
  undoCoins,
  undoDrain,
  undoHp,
  undoScore,
  undoSupply,
  undoXp,
  type ChangeDetail,
} from "@/lib/rules/history";
import { CLASS_NAMES, levelRow, xpBelowRolledLevel } from "@/lib/rules/advancement";
import { awardTooBig } from "@/lib/rules/levelup";
import {
  applyHpChange,
  applyXpChange,
  checkCoins,
  mergeManual,
  overrideOpen,
  planOverride,
  planScoreChange,
  playStateOpen,
  REASON_MAX,
  type HpChange,
  type HpDieRecord,
  type HpMaxChange,
  type OverrideClass,
  type OverrideInput,
  type ScorePlan,
  type XpChange,
} from "@/lib/rules/overrides";
import { piecesLeft, supplyOf } from "@/lib/rules/supplies";
import { checkTempChange, isAbility, TEMP_OPEN_MAX } from "@/lib/rules/temporary";
import { requireUser, type CurrentUser } from "@/lib/session";

/**
 * Editing stats by hand on the character sheet (see src/lib/rules/overrides.ts).
 * Hit points and coins: the player on an approved character, Jay and admins on
 * submitted ones too. Scores changed for a time or for good: the same people,
 * every change audited. Overrides: Jay and admins only, with a reason, audited.
 * Each change in play goes on the sheet's history, where it can be undone
 * (src/lib/rules/history.ts, undoChange).
 */

export type StatResult = { error: string | null; at: number };

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (fd: FormData, k: string) => {
  const raw = str(fd, k);
  return raw === "" ? NaN : Number(raw);
};
const UUID = /^[0-9a-f-]{36}$/i;

async function guard(formData: FormData, impl: (fd: FormData) => Promise<void>): Promise<StatResult> {
  try {
    await impl(formData);
    return { error: null, at: Date.now() };
  } catch (e) {
    unstable_rethrow(e);
    const msg = e instanceof Error ? e.message : "Something went wrong.";
    return { error: msg.slice(0, 200), at: Date.now() };
  }
}

function refresh(id: string) {
  revalidatePath(`/characters/${id}`);
  revalidatePath("/party");
  revalidatePath("/gm");
}

async function lockCharacter(tx: Tx, id: string) {
  if (!UUID.test(id)) throw new Error("Unknown character");
  const [c] = await tx
    .select()
    .from(characters)
    .where(and(eq(characters.id, id), isNull(characters.deletedAt)))
    .for("update");
  if (!c) throw new Error("Unknown character");
  return c;
}

/** Checks the viewer may change hit points and coins on this character now. */
function checkPlayState(viewer: CurrentUser, c: typeof characters.$inferSelect) {
  if (!can.editPlayState(viewer, c)) throw new Error("Only the player or Jay can change this character's hit points and coins.");
  const staff = can.approve(viewer);
  if (!playStateOpen(c.status, staff)) {
    throw new Error(
      staff
        ? "Hit points and coins change here once the character is submitted. Drafts use the build steps."
        : "You can track hit points and coins once Jay approves the character.",
    );
  }
  return staff;
}

/** Every GM and admin action is audited; a player's changes to their own character are not. */
async function audit(viewer: CurrentUser, action: string, characterId: string, before: unknown, after: unknown) {
  if (viewer.role === "player") return;
  await writeAudit(viewer, { action, characterId, before, after });
}

/* ---------- Tier 1: hit points and coins ---------- */

async function changeHitPointsImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const change: HpChange = { mode: str(formData, "mode") as HpChange["mode"], amount: num(formData, "amount") };
  const result = await db.transaction(async (tx) => {
    const c = await lockCharacter(tx, id);
    const staff = checkPlayState(viewer, c);
    // The class being played: an elf keeps hit points per class (WW p. 10).
    const [k] = await tx
      .select()
      .from(characterClasses)
      .where(and(eq(characterClasses.characterId, id), eq(characterClasses.active, true)));
    if (!k || k.hpMax === null || k.hpCurrent === null) throw new Error("This character has no hit points yet.");
    const next = applyHpChange({ current: k.hpCurrent, max: k.hpMax }, change, staff);
    if (typeof next === "string") throw new Error(next);
    if (next === k.hpCurrent) return null;
    await tx.update(characterClasses).set({ hpCurrent: next }).where(eq(characterClasses.id, k.id));
    await tx.update(characters).set({ updatedAt: new Date() }).where(eq(characters.id, id));
    await recordChange(tx, viewer.userId, id, { kind: "hp", classId: k.id, cls: k.class, named: c.race === "elf", from: k.hpCurrent, to: next });
    return { from: k.hpCurrent, to: next, cls: k.class };
  });
  if (result) {
    await audit(viewer, "character.hp_changed", id, { class: result.cls, hpCurrent: result.from }, { class: result.cls, hpCurrent: result.to, ...change });
  }
  refresh(id);
}

/** Checks the viewer may record energy drain on this character now. */
function checkDrainAccess(viewer: CurrentUser, c: typeof characters.$inferSelect) {
  if (!can.editPlayState(viewer, c)) throw new Error("Only the player or Jay can record energy drain on this character.");
  if (!playStateOpen(c.status, can.approve(viewer))) {
    throw new Error(
      can.approve(viewer) ? "Energy drain is recorded once the character is submitted." : "You can record energy drain once Jay approves the character.",
    );
  }
}

const drainColumn = (a: Drainable) => (a === "str" ? "strDrained" : "conDrained");

/** Energy drain (WW p. 56): points of Strength or Constitution drained or recovered, kept beside the score. */
async function changeDrainImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const ability = str(formData, "ability");
  if (!isDrainable(ability)) throw new Error("Only Strength and Constitution are drained (WW p. 56).");
  const change: DrainChange = { ability, mode: str(formData, "mode") as DrainChange["mode"], amount: num(formData, "amount") };
  const column = drainColumn(ability);
  const result = await db.transaction(async (tx) => {
    const c = await lockCharacter(tx, id);
    checkDrainAccess(viewer, c);
    const before = c[column];
    const next = applyDrain(c[ability], before, change);
    if (typeof next === "string") throw new Error(next);
    await tx.update(characters).set({ [column]: next, updatedAt: new Date() }).where(eq(characters.id, id));
    await recordChange(tx, viewer.userId, id, { kind: "drain", ability, from: before, to: next });
    return { from: before, to: next };
  });
  await audit(viewer, "character.drain_changed", id, { ability, drained: result.from }, { ability, drained: result.to, mode: change.mode, amount: change.amount });
  refresh(id);
}

async function setCoinsImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const coins = checkCoins({ gp: num(formData, "gp"), sp: num(formData, "sp"), cp: num(formData, "cp") });
  if (typeof coins === "string") throw new Error(coins);
  const result = await db.transaction(async (tx) => {
    const c = await lockCharacter(tx, id);
    checkPlayState(viewer, c);
    const before = { gp: c.coinsGp, sp: c.coinsSp, cp: c.coinsCp };
    if (before.gp === coins.gp && before.sp === coins.sp && before.cp === coins.cp) return null;
    await tx
      .update(characters)
      .set({ coinsGp: coins.gp, coinsSp: coins.sp, coinsCp: coins.cp, updatedAt: new Date() })
      .where(eq(characters.id, id));
    await recordChange(tx, viewer.userId, id, { kind: "coins", from: before, to: coins });
    return before;
  });
  if (result) await audit(viewer, "character.coins_changed", id, result, coins);
  refresh(id);
}

/* ---------- Scores changed for a time ---------- */

/**
 * Checks the viewer may change scores for a time on this character now: the
 * player once approved, Jay and admins once submitted, like energy drain.
 */
function checkTemporary(viewer: CurrentUser, c: typeof characters.$inferSelect) {
  if (!can.editPlayState(viewer, c)) throw new Error("Only the player or Jay can change this character's scores for a time.");
  const staff = can.approve(viewer);
  if (!playStateOpen(c.status, staff)) {
    throw new Error(
      staff ? "Scores change for a time once the character is submitted." : "You can change scores for a time once Jay approves the character.",
    );
  }
}

/**
 * Raises or lowers one score for a time (src/lib/rules/temporary.ts), for
 * example by a Strength spell (WW p. 45). The score itself stays as it is. A
 * player can't otherwise change abilities once hit points are rolled, so every
 * change is audited, the player's too, and Jay sees it.
 */
async function addTemporaryChangeImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const input = { ability: str(formData, "ability"), mode: str(formData, "mode"), amount: num(formData, "amount"), reason: str(formData, "reason") };
  await db.transaction(async (tx) => {
    const c = await lockCharacter(tx, id);
    checkTemporary(viewer, c);
    const [open] = await tx
      .select({ n: count() })
      .from(temporaryChanges)
      .where(and(eq(temporaryChanges.characterId, id), isNull(temporaryChanges.endedAt)));
    const change = checkTempChange(isAbility(input.ability) ? c[input.ability] : null, input, open?.n ?? 0);
    if (typeof change === "string") throw new Error(change);
    const [row] = await tx
      .insert(temporaryChanges)
      .values({ characterId: id, ...change, addedBy: viewer.userId })
      .returning({ id: temporaryChanges.id });
    await tx.update(characters).set({ updatedAt: new Date() }).where(eq(characters.id, id));
    await recordChange(tx, viewer.userId, id, { kind: "temp_added", changeId: row.id, ...change });
    await writeAudit(viewer, { action: "character.temporary_added", characterId: id, before: null, after: { change: row.id, ...change } }, tx);
  });
  refresh(id);
}

/** Ends a change: the score goes back as it was. The row stays, with who ended it. */
async function endTemporaryChangeImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const changeId = str(formData, "changeId");
  if (!UUID.test(changeId)) throw new Error("Unknown change");
  await db.transaction(async (tx) => {
    const c = await lockCharacter(tx, id);
    checkTemporary(viewer, c);
    const [row] = await tx
      .update(temporaryChanges)
      .set({ endedAt: new Date(), endedBy: viewer.userId })
      .where(and(eq(temporaryChanges.id, changeId), eq(temporaryChanges.characterId, id), isNull(temporaryChanges.endedAt)))
      .returning();
    if (!row) throw new Error("That change has already ended.");
    await tx.update(characters).set({ updatedAt: new Date() }).where(eq(characters.id, id));
    await recordChange(tx, viewer.userId, id, { kind: "temp_ended", changeId: row.id, ability: row.ability, amount: row.amount, reason: row.reason });
    await writeAudit(
      viewer,
      {
        action: "character.temporary_ended",
        characterId: id,
        before: { change: row.id, ability: row.ability, amount: row.amount, reason: row.reason },
        after: null,
      },
      tx,
    );
  });
  refresh(id);
}

/* ---------- Tier 2: overrides by Jay and admins ---------- */

/**
 * Every die behind one class's maximum hit points, for a Constitution recount
 * (Jay's ruling con-change-hp). Null when they can't all be read from the
 * rolls: a character from a sheet, levels the sheet brought in, a hand-set
 * maximum, or a total that doesn't match the dice. The 1st-level die's gain
 * is worked out from its face and the Constitution as it stands (WW pp. 5-6),
 * as the recount does, so a second recount, or its undo, still adds up: the
 * roll's own total keeps the Constitution it was rolled with.
 */
async function hpDiceFor(
  tx: Tx,
  c: typeof characters.$inferSelect,
  k: typeof characterClasses.$inferSelect,
): Promise<HpDieRecord[] | null> {
  if (c.source !== "app" || !k.hpRollId || k.hpMax === null || k.baseHpLevel !== 1 || c.manualFields.includes("hpMax")) return null;
  const [first] = await tx.select({ dice: rolls.dice, totals: rolls.totals }).from(rolls).where(eq(rolls.id, k.hpRollId));
  const later = await tx
    .select({ id: hitDice.id, cls: hitDice.class, level: hitDice.level, gain: hitDice.gain, dice: rolls.dice })
    .from(hitDice)
    .leftJoin(rolls, eq(rolls.id, hitDice.rollId))
    .where(and(eq(hitDice.characterId, c.id), eq(hitDice.class, k.class), isNull(hitDice.lostAt)));
  const face = first?.dice[0]?.[0];
  if (face === undefined) return null;
  const firstGain = c.con === null ? first.totals[0] : hitDieGain(1, face + HIT_DIE_ADJUST[k.class] + abilityModifier(c.con));
  const dice: HpDieRecord[] = [
    { id: null, cls: k.class, level: 1, face, gain: firstGain },
    ...later.map((d) => ({ id: d.id, cls: d.cls, level: d.level, face: d.dice?.[0]?.[0] ?? null, gain: d.gain ?? 0 })),
  ];
  if (dice.reduce((n, d) => n + d.gain, 0) !== k.hpMax) return null;
  return dice;
}

async function overrideStatsImpl(formData: FormData) {
  const viewer = await requireUser();
  if (!can.overrideStats(viewer)) throw new Error("Only Jay or an admin can set stats by hand.");
  const id = str(formData, "id");
  const reason = str(formData, "reason");
  if (!reason) throw new Error("Give a reason. It goes in the audit log and on the sheet.");
  if (reason.length > REASON_MAX) throw new Error(`Keep the reason to ${REASON_MAX} characters.`);

  const result = await db.transaction(async (tx) => {
    const c = await lockCharacter(tx, id);
    if (!overrideOpen(c.status)) throw new Error("Stats are set by hand on submitted or approved characters. Drafts use the build steps.");
    const classRows = await tx.select().from(characterClasses).where(eq(characterClasses.characterId, id));
    const rolled = await tx
      .select({ class: hitDice.class, top: max(hitDice.level) })
      .from(hitDice)
      .where(and(eq(hitDice.characterId, id), isNull(hitDice.lostAt)))
      .groupBy(hitDice.class);
    const xpInput: Record<string, number> = {};
    const hpInput: Record<string, number> = {};
    for (const k of classRows) {
      xpInput[k.id] = num(formData, `xp-${k.id}`);
      hpInput[k.id] = num(formData, `hpMax-${k.id}`);
    }
    const input = {
      ...Object.fromEntries(ABILITIES.map((a) => [a, num(formData, a)])),
      name: str(formData, "name"),
      alignment: str(formData, "alignment"),
      deity: str(formData, "deity"),
      hpMax: hpInput,
      xp: xpInput,
      hpRecounted: formData.get("hpRecounted") === "on",
    } as OverrideInput;
    const active = classRows.find((k) => k.active) ?? classRows[0];
    const classes: OverrideClass[] = [];
    for (const k of classRows) {
      classes.push({
        id: k.id,
        class: k.class,
        xp: k.xp,
        highestHitDie: rolled.find((r) => r.class === k.class)?.top ?? 0,
        hpMax: k.hpMax,
        hpDice: await hpDiceFor(tx, c, k),
      });
    }
    const plan = planOverride(
      {
        ...Object.fromEntries(ABILITIES.map((a) => [a, c[a]])),
        name: c.name,
        alignment: c.alignment,
        deity: c.deity,
        classes,
      } as Parameters<typeof planOverride>[0],
      input,
      active?.class ?? null,
    );
    if (typeof plan === "string") throw new Error(plan);
    await tx
      .update(characters)
      .set({ ...plan.set, manualFields: mergeManual(c.manualFields, plan.manual), updatedAt: new Date() })
      .where(eq(characters.id, id));
    for (const [classId, xp] of Object.entries(plan.xp)) {
      await tx.update(characterClasses).set({ xp }).where(and(eq(characterClasses.id, classId), eq(characterClasses.characterId, id)));
    }
    // The class row holds maximum hit points; the trigger copies the active class's to the character.
    for (const [classId, hp] of Object.entries(plan.hpMax)) {
      await tx.update(characterClasses).set({ hpMax: hp }).where(and(eq(characterClasses.id, classId), eq(characterClasses.characterId, id)));
    }
    // Constitution recount (Jay's ruling con-change-hp): each hit die keeps its roll and records its new gain.
    for (const d of plan.dieGains) {
      await tx.update(hitDice).set({ gain: d.gain }).where(and(eq(hitDice.id, d.id), eq(hitDice.characterId, id)));
    }
    return plan.changes;
  });

  await writeAudit(viewer, {
    action: "character.override",
    characterId: id,
    before: Object.fromEntries(result.map((ch) => [ch.field, ch.from])),
    after: { ...Object.fromEntries(result.map((ch) => [ch.field, ch.to])), reason },
  });
  refresh(id);
  revalidatePath(`/characters/${id}/build`);
}

/* ---------- XP ---------- */

/** Checks the viewer may change XP on this character now (can.editXp). */
function checkXpAccess(viewer: CurrentUser, c: typeof characters.$inferSelect) {
  if (!can.editXp(viewer, c)) {
    throw new Error(c.ownerId === viewer.userId ? "You can change XP once Jay approves the character." : "Only the player or Jay can change this character's XP.");
  }
  if (c.status !== "submitted" && c.status !== "approved") throw new Error("XP changes here once the character is submitted.");
}

/**
 * Checks a class's new XP total: no single change gains more than one level
 * (Jay's ruling one-level-per-adventure; Jay fixes a mistake with Set stats by
 * hand, which needs a reason), and XP doesn't drop below a level whose hit
 * points are rolled (WW p. 6).
 */
async function checkXpTotal(tx: Tx, viewer: CurrentUser, c: typeof characters.$inferSelect, k: typeof characterClasses.$inferSelect, xp: number) {
  const tooBig = awardTooBig(c.race, k.class, k.xp, xp);
  if (tooBig) throw new Error(tooBig);
  if (xp >= k.xp) return;
  const [row] = await tx
    .select({ level: max(hitDice.level) })
    .from(hitDice)
    .where(and(eq(hitDice.characterId, c.id), eq(hitDice.class, k.class), isNull(hitDice.lostAt)));
  const top = row?.level ?? 0;
  const below = xpBelowRolledLevel(k.class, xp, top);
  if (below) {
    const floor = levelRow(k.class, top).xp.toLocaleString("en-US");
    throw new Error(
      can.approve(viewer)
        ? below
        : `${CLASS_NAMES[k.class]} has hit points rolled for level ${top}, so XP can't go below ${floor}. Ask Jay if you lost a level.`,
    );
  }
}

/**
 * Changes one class's XP on the sheet: the XP earned added to the total
 * (mode "add"), or a new total typed in (mode "set"). The player on an
 * approved character, Jay and admins on submitted ones too (can.editXp).
 * The new total is worked out under the character's lock, so two adds at once
 * both count. Every change is audited, the player's too, so Jay sees it.
 * WW p. 11: no bonus or penalty to earned XP for high or low scores.
 */
async function setXpImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const classId = str(formData, "classId");
  const xpChange: XpChange = { mode: str(formData, "mode") as XpChange["mode"], amount: num(formData, "amount") };
  if (!UUID.test(classId)) throw new Error("Unknown class");
  // Check the input before taking the lock; the total is worked out under it.
  const checked = applyXpChange(0, xpChange);
  if (typeof checked === "string") throw new Error(checked);
  const change = await db.transaction(async (tx) => {
    const c = await lockCharacter(tx, id);
    checkXpAccess(viewer, c);
    const [k] = await tx
      .select()
      .from(characterClasses)
      .where(and(eq(characterClasses.id, classId), eq(characterClasses.characterId, id)));
    if (!k) throw new Error("Unknown class");
    const xp = applyXpChange(k.xp, xpChange);
    if (typeof xp === "string") throw new Error(xp);
    if (xp === k.xp) return null;
    await checkXpTotal(tx, viewer, c, k, xp);
    await tx.update(characterClasses).set({ xp }).where(eq(characterClasses.id, k.id));
    await tx.update(characters).set({ updatedAt: new Date() }).where(eq(characters.id, id));
    await recordChange(tx, viewer.userId, id, { kind: "xp", classId: k.id, cls: k.class, named: c.race === "elf", from: k.xp, to: xp });
    await writeAudit(
      viewer,
      {
        action: "character.xp_set",
        characterId: id,
        before: { class: k.class, xp: k.xp },
        after: { class: k.class, xp, ...(xpChange.mode === "add" ? { added: xpChange.amount } : {}) },
      },
      tx,
    );
    return true;
  });
  if (change) refresh(id);
}

/* ---------- A score changed for good ---------- */

/**
 * Checks the viewer may change a score for good on this character now: the
 * player once approved, Jay and admins once submitted (table decision
 * permanent-scores). Drafts use the build steps.
 */
function checkScoreAccess(viewer: CurrentUser, c: typeof characters.$inferSelect) {
  if (!can.editPlayState(viewer, c)) throw new Error("Only the player or Jay can change this character's scores.");
  const staff = can.approve(viewer);
  if (!playStateOpen(c.status, staff)) {
    throw new Error(
      staff
        ? "Scores change on the sheet once the character is submitted. Drafts use the build steps."
        : "You can change scores on the sheet once Jay approves the character.",
    );
  }
}

/** Every class with its maximum hit points and the dice behind them, for planScoreChange. */
async function scoreClasses(tx: Tx, c: typeof characters.$inferSelect): Promise<OverrideClass[]> {
  // The class being played first, so the history names its hit points first.
  const rows = (await tx.select().from(characterClasses).where(eq(characterClasses.characterId, c.id))).sort((x, y) => Number(y.active) - Number(x.active));
  const out: OverrideClass[] = [];
  for (const k of rows) out.push({ id: k.id, class: k.class, xp: k.xp, highestHitDie: 0, hpMax: k.hpMax, hpDice: await hpDiceFor(tx, c, k) });
  return out;
}

/**
 * Writes a new score and the maximum hit points its Constitution recount
 * changes (Jay's ruling con-change-hp). The class row holds maximum hit
 * points; the trigger copies the active class's to the character. Drained
 * points stay beside the score (WW p. 56), so a score can't go to or below
 * them: that would leave the character drained out by a slip.
 */
async function writeScore(
  tx: Tx,
  c: typeof characters.$inferSelect,
  ability: Ability,
  target: number,
  plan: ScorePlan,
  manualFields: string[],
) {
  if (isDrainable(ability)) {
    const drained = c[drainColumn(ability)];
    if (drained > 0 && drained >= target) {
      throw new Error(`${ABILITY_NAMES[ability]} has ${drained} drained, so ${target} would leave none (WW p. 56). Recover the drain first, or ask Jay.`);
    }
  }
  await tx
    .update(characters)
    .set({ [ability]: target, manualFields: manualFields as typeof c.manualFields, updatedAt: new Date() })
    .where(eq(characters.id, c.id));
  for (const h of plan.hpMax) {
    await tx.update(characterClasses).set({ hpMax: h.to }).where(and(eq(characterClasses.id, h.classId), eq(characterClasses.characterId, c.id)));
  }
  for (const d of plan.dieGains) {
    await tx.update(hitDice).set({ gain: d.gain }).where(and(eq(hitDice.id, d.id), eq(hitDice.characterId, c.id)));
  }
}

/**
 * The fields of a score change as Set stats by hand writes them to the audit
 * log, so the sheet's "set by hand" note names who made it and why.
 */
function overrideFields(ability: Ability, value: number, hp: HpMaxChange[], side: "from" | "to", several: boolean) {
  return { [ability]: value, ...Object.fromEntries(hp.map((h) => [several ? `hpMax:${h.cls}` : "hpMax", h[side]])) };
}

/**
 * Changes one score for good from the sheet's score editor (table decision
 * permanent-scores): the player once approved, Jay and admins once
 * submitted, with a reason. The score is marked as set by hand, a new
 * Constitution modifier recounts maximum hit points (planScoreChange), and
 * it is audited as an override, the player's too, so Jay sees it. The rolls
 * stay as they were.
 */
async function changeScoreImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const ability = str(formData, "ability");
  const target = num(formData, "score");
  const reason = str(formData, "reason");
  if (!isAbility(ability)) throw new Error("Choose an ability.");
  if (!reason) throw new Error("Say what changed it for good. It goes in Jay's log and on the sheet.");
  if (reason.length > REASON_MAX) throw new Error(`Keep the reason to ${REASON_MAX} characters.`);
  await db.transaction(async (tx) => {
    const c = await lockCharacter(tx, id);
    checkScoreAccess(viewer, c);
    const classes = await scoreClasses(tx, c);
    const plan = planScoreChange(ability, c[ability], target, classes);
    if (typeof plan === "string") throw new Error(plan);
    const from = c[ability]!;
    await writeScore(tx, c, ability, target, plan, mergeManual(c.manualFields, [ability]));
    await recordChange(tx, viewer.userId, id, {
      kind: "score",
      ability,
      from,
      to: target,
      reason,
      hpMax: plan.hpMax,
      markAdded: !c.manualFields.includes(ability),
    });
    const several = classes.length > 1;
    await writeAudit(
      viewer,
      {
        action: "character.override",
        characterId: id,
        before: overrideFields(ability, from, plan.hpMax, "from", several),
        after: { ...overrideFields(ability, target, plan.hpMax, "to", several), reason },
      },
      tx,
    );
  });
  refresh(id);
  revalidatePath(`/characters/${id}/build`);
}

/* ---------- Undo (src/lib/rules/history.ts) ---------- */

/**
 * Takes back one change, under the same permission and rules as making it,
 * and returns what the undo did, for the history.
 */
async function reverse(tx: Tx, viewer: CurrentUser, c: typeof characters.$inferSelect, d: ChangeDetail): Promise<ChangeDetail> {
  switch (d.kind) {
    case "hp": {
      const staff = checkPlayState(viewer, c);
      const [k] = await tx
        .select()
        .from(characterClasses)
        .where(and(eq(characterClasses.id, d.classId), eq(characterClasses.characterId, c.id)));
      if (!k || k.hpMax === null || k.hpCurrent === null) throw new Error("This character has no hit points yet.");
      const next = undoHp(d, { current: k.hpCurrent, max: k.hpMax }, staff);
      if (typeof next === "string") throw new Error(next);
      await tx.update(characterClasses).set({ hpCurrent: next }).where(eq(characterClasses.id, k.id));
      return { ...d, from: k.hpCurrent, to: next };
    }
    case "coins": {
      checkPlayState(viewer, c);
      const cur = { gp: c.coinsGp, sp: c.coinsSp, cp: c.coinsCp };
      const next = undoCoins(d, cur);
      if (typeof next === "string") throw new Error(next);
      await tx.update(characters).set({ coinsGp: next.gp, coinsSp: next.sp, coinsCp: next.cp }).where(eq(characters.id, c.id));
      return { kind: "coins", from: cur, to: next };
    }
    case "xp": {
      checkXpAccess(viewer, c);
      const [k] = await tx
        .select()
        .from(characterClasses)
        .where(and(eq(characterClasses.id, d.classId), eq(characterClasses.characterId, c.id)));
      if (!k) throw new Error("Unknown class");
      const xp = undoXp(d, k.xp);
      if (typeof xp === "string") throw new Error(xp);
      await checkXpTotal(tx, viewer, c, k, xp);
      await tx.update(characterClasses).set({ xp }).where(eq(characterClasses.id, k.id));
      return { ...d, from: k.xp, to: xp };
    }
    case "drain": {
      checkDrainAccess(viewer, c);
      const column = drainColumn(d.ability);
      const next = undoDrain(d, c[d.ability], c[column]);
      if (typeof next === "string") throw new Error(next);
      await tx.update(characters).set({ [column]: next }).where(eq(characters.id, c.id));
      return { ...d, from: c[column], to: next };
    }
    case "temp_added": {
      checkTemporary(viewer, c);
      const [row] = await tx
        .update(temporaryChanges)
        .set({ endedAt: new Date(), endedBy: viewer.userId })
        .where(and(eq(temporaryChanges.id, d.changeId), eq(temporaryChanges.characterId, c.id), isNull(temporaryChanges.endedAt)))
        .returning({ id: temporaryChanges.id });
      if (!row) throw new Error("That change has ended already.");
      return d;
    }
    case "temp_ended": {
      checkTemporary(viewer, c);
      const [open] = await tx
        .select({ n: count() })
        .from(temporaryChanges)
        .where(and(eq(temporaryChanges.characterId, c.id), isNull(temporaryChanges.endedAt)));
      if ((open?.n ?? 0) >= TEMP_OPEN_MAX) throw new Error(`A character can have ${TEMP_OPEN_MAX} changes at once. End one first.`);
      const [row] = await tx
        .update(temporaryChanges)
        .set({ endedAt: null, endedBy: null })
        .where(and(eq(temporaryChanges.id, d.changeId), eq(temporaryChanges.characterId, c.id), isNotNull(temporaryChanges.endedAt)))
        .returning({ id: temporaryChanges.id });
      if (!row) throw new Error("That change is in force already.");
      return d;
    }
    case "score": {
      checkScoreAccess(viewer, c);
      const target = undoScore(d, c[d.ability]);
      if (typeof target === "string") throw new Error(target);
      const plan = planScoreChange(d.ability, c[d.ability], target, await scoreClasses(tx, c));
      if (typeof plan === "string") throw new Error(plan);
      // The mark this change put on comes off when the score is back where it was.
      const manual = d.markAdded && target === d.from ? c.manualFields.filter((f) => f !== d.ability) : mergeManual(c.manualFields, [d.ability]);
      await writeScore(tx, c, d.ability, target, plan, manual);
      return { kind: "score", ability: d.ability, from: c[d.ability]!, to: target, reason: d.reason, hpMax: plan.hpMax, markAdded: false };
    }
    case "supply": {
      if (!can.editGear(viewer, c)) throw new Error("Only the player or Jay can change this character's gear.");
      const [item] = await tx
        .select()
        .from(inventory)
        .where(and(eq(inventory.id, d.itemId), eq(inventory.characterId, c.id)));
      const supply = item ? supplyOf(item) : null;
      if (item && !supply) throw new Error(`${d.name} isn't marked as used up in play any more.`);
      const left = item && supply ? piecesLeft(item, supply) : null;
      const next = undoSupply(d, left, supply);
      if (next === "restore") {
        if (!d.row) throw new Error(`${d.name} can't be put back. Add it again.`);
        await tx.insert(inventory).values({ ...d.row, quantity: d.from.quantity, used: d.from.used } as typeof inventory.$inferInsert);
        return { ...d, from: { quantity: 0, used: 0, left: 0 }, to: d.from, row: null };
      }
      if (typeof next === "string") throw new Error(next);
      const from = { quantity: item!.quantity, used: item!.used, left: left! };
      if ("remove" in next) {
        await tx.delete(inventory).where(eq(inventory.id, item!.id));
        return { ...d, from, to: null, row: null };
      }
      await tx.update(inventory).set(next).where(eq(inventory.id, item!.id));
      return { ...d, from, to: { ...next, left: piecesLeft(next, supply!) }, row: null };
    }
  }
}

/**
 * Undoes one change on the sheet's history: whoever made it, or Jay and
 * admins (canUndo). The undo is a new change that points at the first; a
 * change is undone once (a unique index), and an undo isn't undone itself.
 */
async function undoChangeImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const changeId = str(formData, "changeId");
  if (!UUID.test(changeId)) throw new Error("Unknown change");
  await db.transaction(async (tx) => {
    const c = await lockCharacter(tx, id);
    const [row] = await tx
      .select()
      .from(sheetChanges)
      .where(and(eq(sheetChanges.id, changeId), eq(sheetChanges.characterId, id)));
    if (!row) throw new Error("Unknown change");
    const [later] = await tx.select({ id: sheetChanges.id }).from(sheetChanges).where(eq(sheetChanges.undoes, row.id));
    if (!canUndo({ userId: row.userId, undoes: row.undoes, undoneBy: later?.id ?? null }, { userId: viewer.userId, staff: can.approve(viewer) })) {
      throw new Error(
        row.undoes ? "An undo can't be undone. Make the change again." : later ? "That change is undone already." : "Only whoever made a change, or Jay, can undo it.",
      );
    }
    const d = readDetail(row.kind, row.detail);
    const back = await reverse(tx, viewer, c, d);
    await tx.update(characters).set({ updatedAt: new Date() }).where(eq(characters.id, id));
    await recordChange(tx, viewer.userId, id, back, row.id);
    if (d.kind === "score" && back.kind === "score") {
      const several = (await tx.select({ n: count() }).from(characterClasses).where(eq(characterClasses.characterId, id)))[0].n > 1;
      await writeAudit(
        viewer,
        {
          action: "character.override",
          characterId: id,
          before: overrideFields(back.ability, back.from, back.hpMax, "from", several),
          after: { ...overrideFields(back.ability, back.to, back.hpMax, "to", several), reason: `Undo: ${d.reason}`.slice(0, REASON_MAX) },
        },
        tx,
      );
    } else if (viewer.role !== "player" || ALWAYS_AUDITED.includes(d.kind)) {
      await writeAudit(viewer, { action: "character.change_undone", characterId: id, before: { change: row.id, ...d }, after: back }, tx);
    }
  });
  refresh(id);
  revalidatePath(`/characters/${id}/build`);
}

export async function setXp(_prev: StatResult, formData: FormData): Promise<StatResult> {
  return guard(formData, setXpImpl);
}

export async function changeHitPoints(_prev: StatResult, formData: FormData): Promise<StatResult> {
  return guard(formData, changeHitPointsImpl);
}

export async function changeDrain(_prev: StatResult, formData: FormData): Promise<StatResult> {
  return guard(formData, changeDrainImpl);
}

export async function addTemporaryChange(_prev: StatResult, formData: FormData): Promise<StatResult> {
  return guard(formData, addTemporaryChangeImpl);
}

export async function endTemporaryChange(_prev: StatResult, formData: FormData): Promise<StatResult> {
  return guard(formData, endTemporaryChangeImpl);
}

export async function setCoins(_prev: StatResult, formData: FormData): Promise<StatResult> {
  return guard(formData, setCoinsImpl);
}

export async function changeScore(_prev: StatResult, formData: FormData): Promise<StatResult> {
  return guard(formData, changeScoreImpl);
}

export async function undoChange(_prev: StatResult, formData: FormData): Promise<StatResult> {
  return guard(formData, undoChangeImpl);
}

export async function overrideStats(_prev: StatResult, formData: FormData): Promise<StatResult> {
  return guard(formData, overrideStatsImpl);
}
