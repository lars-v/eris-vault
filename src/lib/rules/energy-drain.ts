import { ABILITY_NAMES } from "./abilities";

/**
 * Energy drain. Woundwort's Warren p. 56 (house rules of 28 Nov 2026):
 *
 *   * Wights, wraiths and other lesser undead drain 1d6 Constitution.
 *   * Spectres, vampires and other greater undead drain 2d4 Constitution.
 *   * Shadows drain 1d6 Strength.
 *   * Scores recover at a rate of 1 per day.
 *   * A character drained to 0 in a score is lost,
 *     and becomes an undead of the given type.
 *
 * Jay's rulings drain-xp, drain-hp-current and regain-drained-level (17 Nov
 * 2026): the campaign has no level drain, only this. drain-hp-current adds that
 * a wight's hit takes as many hit points as the Constitution it drains.
 *
 * The drain dice go with the monster's hit, like its damage, so they are rolled
 * at the table, and the points are entered on the sheet the way hit points are
 * (src/lib/rules/overrides.ts). The ability scores themselves never change:
 * the points drained are kept beside them, so recovery can't overshoot the
 * score and the rolls behind it stay as they were.
 *
 * Pending ruling drain-modifiers: until Jay rules, every bonus and penalty
 * still comes from the full score.
 */
export const ENERGY_DRAIN_SOURCE = "WW p. 56";

/** The only scores WW p. 56 drains. */
export const DRAINABLE = ["str", "con"] as const;
export type Drainable = (typeof DRAINABLE)[number];
export type Drained = Record<Drainable, number>;

/** WW p. 56, line by line, for the sheet. */
export const DRAINERS: readonly { who: string; dice: string; ability: Drainable }[] = [
  { who: "Wights, wraiths and other lesser undead", dice: "1d6", ability: "con" },
  { who: "Spectres, vampires and other greater undead", dice: "2d4", ability: "con" },
  { who: "Shadows", dice: "1d6", ability: "str" },
];

/** WW p. 56: "Scores recover at a rate of 1 per day." */
export const RECOVERY_PER_DAY = 1;

export function isDrainable(a: string): a is Drainable {
  return (DRAINABLE as readonly string[]).includes(a);
}

export type DrainChange = { ability: Drainable; mode: "drain" | "recover"; amount: number };

/**
 * The points drained from one score after a change, or the problem as a
 * message. A drain stops at the score (0 left, WW p. 56); recovery stops at
 * none drained.
 */
export function applyDrain(score: number | null, drained: number, change: DrainChange): number | string {
  const { ability, mode, amount } = change;
  if (!isDrainable(ability)) return "Only Strength and Constitution are drained (WW p. 56).";
  const name = ABILITY_NAMES[ability];
  if (score === null) return `${name} isn't assigned yet.`;
  if (!Number.isInteger(amount) || amount < 1) return "Enter how many points, 1 or more.";
  if (mode === "drain") {
    const left = score - drained;
    if (left <= 0) return `${name} is already drained to 0.`;
    if (amount > left) return `${name} has ${left} left to drain.`;
    return drained + amount;
  }
  if (mode === "recover") {
    if (drained === 0) return `No ${name} is drained.`;
    if (amount > drained) return `Only ${drained} ${name} is drained.`;
    return drained - amount;
  }
  return "Choose drain or recover.";
}

/** The score as it stands while drained: never below 0. */
export function currentScore(score: number, drained: number): number {
  return Math.max(0, score - drained);
}

/** WW p. 56: drained to 0 in a score, the character is lost and becomes an undead. */
export function drainedOut(score: number | null, drained: number): boolean {
  return score !== null && drained > 0 && score - drained <= 0;
}
