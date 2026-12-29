import type { Alignment, CharacterClass, CharacterStatus } from "@/db/schema";
import { ABILITIES, ABILITY_NAMES, abilityModifier, type Ability } from "./abilities";
import { CLASS_NAMES, xpBelowRolledLevel } from "./advancement";
import { HIT_DIE_ADJUST, hitDieGain } from "./dice";
import { alignmentsFor, ALIGNMENTS } from "./creation";

/**
 * Editing stats by hand on the character sheet.
 *
 * Tier 1, play state: current hit points and coins. The player tracks them
 * once Jay approves the character; Jay and admins can change them on any
 * submitted or approved character. No dice are involved.
 *
 * Tier 2, overrides: Jay and admins set abilities, maximum hit points, XP,
 * name, alignment and patron directly, with a reason. The rolls behind the
 * old values stay in the roll log; the sheet marks the hand-set values.
 *
 * Drafts are left to the build wizard so creation rolls keep their meaning.
 */

/** 3d6 gives 3 to 18 (WW p. 5). Jay's ruling "ability-range" (17 Nov 2026): scores stay between 3 and 18. */
export const ABILITY_MIN = 3;
export const ABILITY_MAX = 18;
/** Input limits, not game rules. The low end matches the sheet import form. */
export const HP_MIN = -99;
export const HP_LIMIT = 999;
export const GP_MIN = -1_000_000;
export const COIN_MAX = 10_000_000;
export const XP_LIMIT = 10_000_000;
export const NAME_MAX = 60;
export const DEITY_MAX = 60;
export const REASON_MAX = 200;

/** Fields the sheet marks as set by hand rather than rolled. */
export type ManualField = Ability | "hpMax";
export const MANUAL_FIELDS: readonly ManualField[] = [...ABILITIES, "hpMax"];

const PLAY_STATUSES: CharacterStatus[] = ["submitted", "approved"];

/** Players track play state on approved characters; staff on submitted ones too. */
export function playStateOpen(status: CharacterStatus, staff: boolean): boolean {
  return staff ? PLAY_STATUSES.includes(status) : status === "approved";
}

export function overrideOpen(status: CharacterStatus): boolean {
  return PLAY_STATUSES.includes(status);
}

const isWhole = (n: number) => Number.isInteger(n);

/* ---------- Tier 1: hit points, coins and XP ---------- */

export type XpChange = { mode: "add" | "set"; amount: number };

/**
 * Works out a class's new XP total: the amount earned added to it, or a new
 * total typed in. Adding only goes up; a lower total is set. The caller still
 * checks Jay's ruling one-level-per-adventure (awardTooBig) and the floor of
 * the levels already rolled (xpBelowRolledLevel). WW p. 11: earned XP gets no
 * bonus or penalty for high or low scores, so the amount is added as typed.
 */
export function applyXpChange(xp: number, change: XpChange): number | string {
  const { mode, amount } = change;
  if (!isWhole(amount)) return "Enter a whole number of XP.";
  let next: number;
  if (mode === "add") {
    if (amount < 1) return "Enter the XP earned, 1 or more.";
    next = xp + amount;
  } else if (mode === "set") {
    if (amount < 0) return "XP can't go below 0.";
    next = amount;
  } else return "Choose add or set.";
  if (next > XP_LIMIT) return `XP can't go above ${XP_LIMIT.toLocaleString("en-US")}.`;
  return next;
}

export type HpChange = { mode: "damage" | "heal" | "set"; amount: number };

/**
 * Works out new current hit points. Healing stops at the maximum. Only Jay
 * and admins may set current hit points above the maximum. Nothing changes
 * automatically at 0 or below; hpCondition says what it means.
 */
export function applyHpChange(
  hp: { current: number; max: number },
  change: HpChange,
  staff: boolean,
): number | string {
  const { mode, amount } = change;
  if (!isWhole(amount)) return "Enter a whole number of hit points.";
  if (mode === "damage" || mode === "heal") {
    if (amount < 1) return "Enter how many hit points, 1 or more.";
    if (amount > HP_LIMIT) return `Enter ${HP_LIMIT} or less.`;
  }
  let next: number;
  if (mode === "damage") next = hp.current - amount;
  else if (mode === "heal") next = Math.max(hp.current, Math.min(hp.max, hp.current + amount));
  else if (mode === "set") next = amount;
  else return "Choose damage, heal or set.";
  if (next < HP_MIN) return `Current hit points can't go below ${HP_MIN}.`;
  if (next > HP_LIMIT) return `Current hit points can't go above ${HP_LIMIT}.`;
  if (!staff && next > hp.max && next > hp.current) return `Current hit points can't go above the maximum of ${hp.max}.`;
  return next;
}

export type HpCondition = "up" | "unconscious" | "dead";

/**
 * What current hit points mean (WW p. 6; Jay's ruling "hp-below-zero",
 * 17 Nov 2026). At 0 a character is unconscious and loses 1 hit point a
 * round. For each level the total may drop one point into the negatives and
 * the character still lives, unconscious ("a 3rd level pc could go to -3");
 * below that, dead. Healing back to 1 or more revives at once (WW p. 6).
 * `level` is null when it isn't known yet, so only "unconscious" can be said.
 */
export function hpCondition(current: number, level: number | null): HpCondition {
  if (current > 0) return "up";
  if (level !== null && current < -level) return "dead";
  return "unconscious";
}

export type Coins = { gp: number; sp: number; cp: number };

/** Gold may be negative (a debt, as on Liz's sheet); silver and copper may not. */
export function checkCoins(c: Coins): Coins | string {
  if (![c.gp, c.sp, c.cp].every(isWhole)) return "Enter whole numbers of coins.";
  if (c.gp < GP_MIN || c.gp > COIN_MAX) return `Gold must be between ${GP_MIN.toLocaleString("en-US")} and ${COIN_MAX.toLocaleString("en-US")}.`;
  if (c.sp < 0 || c.sp > COIN_MAX) return `Silver must be between 0 and ${COIN_MAX.toLocaleString("en-US")}.`;
  if (c.cp < 0 || c.cp > COIN_MAX) return `Copper must be between 0 and ${COIN_MAX.toLocaleString("en-US")}.`;
  return c;
}

/* ---------- Tier 2: overrides by Jay and admins ---------- */

/**
 * One class record. `hpMax` is the class's own maximum (WW p. 10: an elf keeps
 * hit points per class), null until rolled. `hpDice` is every die behind it
 * when they are all on record and maximum hit points weren't set by hand;
 * null when they can't be recounted (levels from an imported sheet, or a
 * hand-set maximum).
 */
export type OverrideClass = {
  id: string;
  class: CharacterClass;
  xp: number;
  highestHitDie: number;
  hpMax: number | null;
  hpDice: HpDieRecord[] | null;
};

/**
 * One die behind maximum hit points: the 1st-level roll (`id` null) or a
 * hit_dice row. `face` is null for a level with fixed hit points (10th, WW
 * pp. 7-9), which Constitution doesn't change.
 */
export type HpDieRecord = { id: string | null; cls: CharacterClass; level: number; face: number | null; gain: number };

/**
 * Jay's ruling "con-change-hp" (17 Nov 2026): when Constitution changes,
 * maximum hit points are recounted with the new modifier for every level.
 * Each die keeps its face; the class adjustment and minimums still apply
 * (WW pp. 5-6; at least 1 per later die, hit-die-floor).
 */
export function recountHp(dice: readonly HpDieRecord[], conModifier: number): { hpMax: number; gains: { id: string | null; gain: number }[] } {
  const gains = dice.map((d) => ({
    id: d.id,
    gain: d.face === null ? d.gain : hitDieGain(d.level, d.face + HIT_DIE_ADJUST[d.cls] + conModifier),
  }));
  return { hpMax: gains.reduce((n, g) => n + g.gain, 0), gains };
}

export type OverrideCurrent = Record<Ability, number | null> & {
  name: string;
  alignment: Alignment | null;
  deity: string | null;
  classes: OverrideClass[];
};

export type OverrideInput = Record<Ability, number> & {
  name: string;
  alignment: string;
  deity: string;
  /** Keyed by character_classes.id. NaN (left empty) for a class with no hit points yet. */
  hpMax: Record<string, number>;
  /** Keyed by character_classes.id. */
  xp: Record<string, number>;
  /** Jay says maximum hit points already follow a new Constitution, where they can't be recounted from the rolls. */
  hpRecounted: boolean;
};

export type FieldChange = { field: string; label: string; from: unknown; to: unknown };

export type OverridePlan = {
  changes: FieldChange[];
  /** Column values for `characters` that change. */
  set: Partial<Record<Ability, number> & { name: string; alignment: Alignment; deity: string | null }>;
  /** New maximum hit points per character_classes.id. */
  hpMax: Record<string, number>;
  /** New XP per character_classes.id. */
  xp: Record<string, number>;
  /** Ability and hit point fields that become hand-set. */
  manual: ManualField[];
  /** Hit dice whose gain changes in a Constitution recount (hit_dice.id). */
  dieGains: { id: string; gain: number }[];
};

/**
 * Checks an override against the current character and lists what changes.
 * The active class decides which alignments are allowed (WW p. 9).
 */
export function planOverride(cur: OverrideCurrent, input: OverrideInput, activeClass: CharacterClass | null): OverridePlan | string {
  const changes: FieldChange[] = [];
  const set: OverridePlan["set"] = {};
  const manual: ManualField[] = [];

  const name = input.name.trim();
  if (!name) return "Give the character a name.";
  if (name.length > NAME_MAX) return `Keep the name to ${NAME_MAX} characters.`;
  if (name !== cur.name) {
    changes.push({ field: "name", label: "Name", from: cur.name, to: name });
    set.name = name;
  }

  const alignment = input.alignment as Alignment;
  if (!ALIGNMENTS.includes(alignment)) return "Choose lawful, neutral or chaotic.";
  if (activeClass && !alignmentsFor(activeClass).includes(alignment)) return "Thieves may be neutral or chaotic (WW p. 9).";
  if (alignment !== cur.alignment) {
    changes.push({ field: "alignment", label: "Alignment", from: cur.alignment, to: alignment });
    set.alignment = alignment;
  }

  const deityText = input.deity.trim();
  if (deityText.length > DEITY_MAX) return `Keep the patron to ${DEITY_MAX} characters.`;
  const deity = deityText || null;
  if (deity !== cur.deity) {
    changes.push({ field: "deity", label: "Patron", from: cur.deity, to: deity });
    set.deity = deity;
  }

  for (const a of ABILITIES) {
    const v = input[a];
    if (!isWhole(v) || v < ABILITY_MIN || v > ABILITY_MAX) {
      return `${ABILITY_NAMES[a]} must be a whole number from ${ABILITY_MIN} to ${ABILITY_MAX} (3d6, WW p. 5).`;
    }
    if (v !== cur[a]) {
      changes.push({ field: a, label: ABILITY_NAMES[a], from: cur[a], to: v });
      set[a] = v;
      manual.push(a);
    }
  }

  // Maximum hit points, per class (an elf has two, WW p. 10).
  const dieGains: OverridePlan["dieGains"] = [];
  const hpMax: OverridePlan["hpMax"] = {};
  const conModChanged = cur.con !== null && abilityModifier(cur.con) !== abilityModifier(input.con);
  const several = cur.classes.length > 1;
  let unrecountable = false;
  for (const k of cur.classes) {
    const which = several ? ` (${CLASS_NAMES[k.class]})` : "";
    const field = several ? `hpMax:${k.class}` : "hpMax";
    const v = input.hpMax[k.id];
    // A class whose hit points aren't rolled yet may be left empty.
    if (k.hpMax === null && (v === undefined || Number.isNaN(v))) continue;
    if (v === undefined || !isWhole(v) || v < 1 || v > HP_LIMIT) {
      return `Maximum hit points${which} must be a whole number from 1 to ${HP_LIMIT}.`;
    }
    if (v !== k.hpMax) {
      // A maximum typed by hand wins over the recount.
      changes.push({ field, label: `Maximum hit points${which}`, from: k.hpMax, to: v });
      hpMax[k.id] = v;
      if (!manual.includes("hpMax")) manual.push("hpMax");
    } else if (conModChanged && k.hpMax !== null) {
      if (!k.hpDice) {
        unrecountable = true;
        continue;
      }
      const r = recountHp(k.hpDice, abilityModifier(input.con));
      for (const g of r.gains) {
        const before = k.hpDice.find((d) => d.id === g.id)!;
        if (g.id !== null && g.gain !== before.gain) dieGains.push({ id: g.id, gain: g.gain });
      }
      if (r.hpMax !== k.hpMax) {
        changes.push({ field, label: `Maximum hit points${which} (recounted for Constitution)`, from: k.hpMax, to: r.hpMax });
        hpMax[k.id] = r.hpMax;
      }
    }
  }
  if (unrecountable && !input.hpRecounted) {
    return "A new Constitution modifier changes maximum hit points for every level (Jay's ruling), and this character's can't be recounted from the rolls. Enter the new maximum, or tick that it is right.";
  }
  for (const key of Object.keys(input.hpMax)) {
    if (!cur.classes.some((k) => k.id === key)) return "Unknown class";
  }

  const xp: Record<string, number> = {};
  for (const k of cur.classes) {
    const v = input.xp[k.id];
    if (v === undefined) return `Enter XP for ${CLASS_NAMES[k.class]}.`;
    if (!isWhole(v) || v < 0 || v > XP_LIMIT) return `XP for ${CLASS_NAMES[k.class]} must be a whole number from 0 to ${XP_LIMIT.toLocaleString("en-US")}.`;
    // Hit dice already rolled for higher levels would be left hanging (WW p. 6).
    const below = xpBelowRolledLevel(k.class, v, k.highestHitDie);
    if (below) return below;
    if (v !== k.xp) {
      changes.push({ field: `xp:${k.class}`, label: `XP (${CLASS_NAMES[k.class]})`, from: k.xp, to: v });
      xp[k.id] = v;
    }
  }
  for (const key of Object.keys(input.xp)) {
    if (!cur.classes.some((k) => k.id === key)) return "Unknown class";
  }

  if (changes.length === 0) return "Nothing changed.";
  return { changes, set, hpMax, xp, manual, dieGains };
}

/** Adds newly hand-set fields to the ones already marked, keeping the order of MANUAL_FIELDS. */
export function mergeManual(existing: readonly string[], added: readonly ManualField[]): ManualField[] {
  const all = new Set<string>([...existing, ...added]);
  return MANUAL_FIELDS.filter((f) => all.has(f));
}

/* ---------- A score changed for good on the sheet ---------- */

/** One class's maximum hit points before and after a score changes for good. */
export type HpMaxChange = { classId: string; cls: CharacterClass; from: number; to: number };

export type ScorePlan = {
  /** Classes whose maximum hit points change in a Constitution recount. */
  hpMax: HpMaxChange[];
  /** Hit dice whose gain changes in that recount (hit_dice.id). */
  dieGains: { id: string; gain: number }[];
};

/**
 * One score changed for good from the sheet's score editor, by the player or
 * by Jay (table decision permanent-scores, Lars, 28 Dec 2026: some changes
 * last, and the player makes them, with a reason, audited). The score stays
 * within 3 to 18 (Jay's ruling ability-range). A new Constitution modifier
 * recounts maximum hit points for every level (Jay's ruling con-change-hp),
 * as Set stats by hand does. Where they can't be recounted from the rolls
 * (an imported sheet, or a hand-set maximum), only Jay can change
 * Constitution, through Set stats by hand.
 */
export function planScoreChange(
  ability: Ability,
  score: number | null,
  target: number,
  classes: readonly OverrideClass[],
): ScorePlan | string {
  const name = ABILITY_NAMES[ability];
  if (score === null) return `${name} isn't assigned yet.`;
  if (!isWhole(target) || target < ABILITY_MIN || target > ABILITY_MAX) {
    return `${name} stays between ${ABILITY_MIN} and ${ABILITY_MAX} (Jay's ruling).`;
  }
  if (target === score) return "Nothing changed.";
  const plan: ScorePlan = { hpMax: [], dieGains: [] };
  if (ability !== "con" || abilityModifier(score) === abilityModifier(target)) return plan;
  for (const k of classes) {
    if (k.hpMax === null) continue;
    if (!k.hpDice) {
      return "A new Constitution modifier recounts maximum hit points for every level (Jay's ruling), and this character's can't be recounted from the rolls. Ask Jay to change Constitution with Set stats by hand.";
    }
    const r = recountHp(k.hpDice, abilityModifier(target));
    for (const g of r.gains) {
      const before = k.hpDice.find((d) => d.id === g.id)!;
      if (g.id !== null && g.gain !== before.gain) plan.dieGains.push({ id: g.id, gain: g.gain });
    }
    if (r.hpMax !== k.hpMax) plan.hpMax.push({ classId: k.id, cls: k.class, from: k.hpMax, to: r.hpMax });
  }
  return plan;
}
