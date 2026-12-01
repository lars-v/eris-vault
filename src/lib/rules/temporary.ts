import { ABILITIES, ABILITY_NAMES, type Ability } from "./abilities";
import { ABILITY_MAX, ABILITY_MIN } from "./overrides";

/**
 * Ability scores changed for a time. The books change scores this way: the
 * Strength spell adds 2-8 to a fighter's Strength for 8 game hours (WW p. 45),
 * and diseases such as Methuselah's Curse lower them (WW p. 64). The source of
 * each change says how much and for how long, so the points come from the
 * table and are entered on the sheet the way hit points and energy drain are
 * (src/lib/rules/energy-drain.ts). The app rolls nothing and ends nothing by
 * itself: a change lasts until someone ends it.
 *
 * The score itself never changes. Each change is a row beside it
 * (`temporary_changes`), so ending one puts the score back as it was.
 *
 * Jay's ruling ability-range (17 Nov 2026): scores stay between 3 and 18,
 * "for example through magic". So the changed score stops at 3 and 18.
 * Energy drain (WW p. 56) then comes off, and can go lower.
 *
 * Table decision temporary-scores (Lars, 30 Nov 2026): while a score is
 * changed, every bonus and penalty (WW p. 5) follows the changed score, and a
 * hit die rolled then uses it (bonusScores). Drain still counts from the full
 * score (drainedOut in energy-drain.ts), and drained points don't move a bonus
 * until Jay rules on drain-modifiers.
 */
export const TEMPORARY_SOURCE = "Jay's ruling ability-range; table decision temporary-scores";

/** Input limits, not game rules: a score from 3 to 18 can't move further than 15. */
export const TEMP_AMOUNT_MAX = ABILITY_MAX - ABILITY_MIN;
export const TEMP_REASON_MAX = 80;
/** Changes in force on one character at once. An input limit, not a game rule. */
export const TEMP_OPEN_MAX = 12;

export function isAbility(a: string): a is Ability {
  return (ABILITIES as readonly string[]).includes(a);
}

export type TempInput = { ability: string; mode: string; amount: number; reason: string };
/** `amount` is signed: above 0 raises the score, below 0 lowers it. */
export type TempChange = { ability: Ability; amount: number; reason: string };

/**
 * Checks a new change against the score and the changes already in force.
 * Returns the change to record, or the problem as a message.
 */
export function checkTempChange(score: number | null, input: TempInput, open: number): TempChange | string {
  if (!isAbility(input.ability)) return "Choose an ability.";
  const name = ABILITY_NAMES[input.ability];
  if (score === null) return `${name} isn't assigned yet.`;
  if (input.mode !== "raise" && input.mode !== "lower") return "Choose raise or lower.";
  if (!Number.isInteger(input.amount) || input.amount < 1) return "Enter how many points, 1 or more.";
  if (input.amount > TEMP_AMOUNT_MAX) return `Enter ${TEMP_AMOUNT_MAX} points or less.`;
  const reason = input.reason.trim();
  if (!reason) return "Say what causes it, for example a Strength spell.";
  if (reason.length > TEMP_REASON_MAX) return `Keep what causes it to ${TEMP_REASON_MAX} characters.`;
  if (open >= TEMP_OPEN_MAX) return `A character can have ${TEMP_OPEN_MAX} changes at once. End one first.`;
  return { ability: input.ability, amount: input.mode === "raise" ? input.amount : -input.amount, reason };
}

export type ScoreNow = {
  full: number;
  /** The changes in force, added together. */
  change: number;
  /** The full score plus the changes, kept within 3 to 18 (Jay's ruling ability-range). */
  changed: number;
  /** True when the 3 to 18 limit cut the changes short. */
  limited: boolean;
  drained: number;
  /** The score as it stands: the changed score less drained points, never below 0 (WW p. 56). */
  now: number;
};

/** One score as it stands, from the full score, the changes in force on it and the points drained. */
export function scoreNow(full: number, amounts: readonly number[], drained = 0): ScoreNow {
  const change = amounts.reduce((n, a) => n + a, 0);
  const raw = full + change;
  const changed = Math.min(ABILITY_MAX, Math.max(ABILITY_MIN, raw));
  return { full, change, changed, limited: changed !== raw, drained, now: Math.max(0, changed - drained) };
}

export type Scores = Record<Ability, number | null>;

/**
 * The scores every bonus and penalty comes from (WW p. 5): each full score
 * with its changes in force, kept within 3 to 18 (table decision
 * temporary-scores). Drained points don't count (pending drain-modifiers). An
 * unassigned score stays null.
 */
export function bonusScores(scores: Scores, changes: readonly { ability: string; amount: number }[]): Scores {
  const out = {} as Scores;
  for (const a of ABILITIES) {
    const full = scores[a];
    out[a] = full === null ? null : scoreNow(full, amountsFor(changes, a)).changed;
  }
  return out;
}

/** The changes in force on one score. */
export function amountsFor(changes: readonly { ability: string; amount: number }[], ability: Ability): number[] {
  return changes.filter((c) => c.ability === ability).map((c) => c.amount);
}
