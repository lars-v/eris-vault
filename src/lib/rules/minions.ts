import { abilityModifier, formatModifier } from "./abilities";

/**
 * Minions: one character serving another. Woundwort's Warren calls them
 * retainers (WW pp. 12-15). A character made in the vault serves the way a
 * henchman does, an adventurer "seeking the employ of higher level characters
 * as a means of profit, protection, and/or apprenticeship" (WW p. 13).
 *
 * The vault records who serves whom and the minion's loyalty score:
 *
 *   * A new retainer's loyalty score is the employing character's Charisma
 *     bonus or penalty (WW pp. 6, 14, 15), from the table on WW p. 5.
 *   * "In the course of play, increases or penalties to a retainer's loyalty
 *     score may be awarded by the referee" (WW p. 15), so only Jay and admins
 *     change it after that.
 *   * The Retainer Loyalty Table (WW p. 15) names the minion's fidelity.
 *
 * Open for Jay (rulings seed in scripts/migrate.mjs):
 *
 *   * minion-limit: Charisma changes "the maximum number of special retainers
 *     allowed", normally 5 (WW pp. 5-6). Whether a minion counts is not said.
 *     Until then, the vault sets no limit.
 *   * minion-master-level: henchmen "will rarely serve a character below 4th
 *     level of experience" (WW p. 13). Until then, the sheet notes it and
 *     allows it.
 */
export const MINION_SOURCE = "WW pp. 12-15";
export const LOYALTY_SOURCE = "WW p. 15";

/** WW pp. 6, 14, 15: a new retainer's loyalty is the employer's Charisma bonus or penalty. */
export function initialLoyalty(masterCha: number): number {
  return abilityModifier(masterCha);
}

/** The vault's input limit for a loyalty score Jay sets, not a rule: WW p. 15 has no bounds. */
export const LOYALTY_LIMIT = 20;

export type LoyaltyBand = {
  /** Lowest score in the band; null for "-7 or less". */
  min: number | null;
  fidelity: string;
  description: string;
};

/** The Retainer Loyalty Table, WW p. 15, highest band first. */
export const LOYALTY_TABLE: readonly LoyaltyBand[] = [
  { min: 7, fidelity: "Fanatic loyalty", description: "Will serve unquestioningly, even at risk of own life." },
  { min: 4, fidelity: "Great loyalty", description: "Will support master's cause, even at great personal risk." },
  { min: 0, fidelity: "Loyal", description: "Will support master's cause if no extreme risk is involved." },
  { min: -3, fidelity: "Minimal loyalty", description: "May seek own advantage if master shows weakness." },
  { min: -6, fidelity: "Disloyal", description: "Will seek own advantage. May steal, desert, or both." },
  { min: null, fidelity: "Hostile", description: "Will seek to kill, capture, injure, and/or desert." },
];

/** The row of the Retainer Loyalty Table (WW p. 15) for a score. */
export function loyaltyBand(score: number): LoyaltyBand {
  return LOYALTY_TABLE.find((b) => b.min === null || score >= b.min)!;
}

/** "+1", "0", "−2": loyalty scores read like the modifiers they start from. */
export const formatLoyalty = formatModifier;

/**
 * The score range of a band as printed on WW p. 15: counted out from 0, so
 * "+4 to +6" and "-4 to -6", then "+7 or more" and "-7 or less".
 */
export function bandRange(band: LoyaltyBand): string {
  const i = LOYALTY_TABLE.indexOf(band);
  const above = i > 0 ? LOYALTY_TABLE[i - 1].min : null;
  if (band.min === null) return `${formatLoyalty((LOYALTY_TABLE[i - 1].min ?? 0) - 1)} or less`;
  if (above === null) return `${formatLoyalty(band.min)} or more`;
  const top = above - 1;
  return band.min < 0 ? `${formatLoyalty(top)} to ${formatLoyalty(band.min)}` : `${formatLoyalty(band.min)} to ${formatLoyalty(top)}`;
}

/** WW p. 13: henchmen "will rarely serve a character below 4th level of experience." */
export const HENCHMAN_MASTER_LEVEL = 4;

/**
 * True when the master is below 4th level in every class it has, so the sheet
 * notes WW p. 13. Pending ruling minion-master-level: a note, never a refusal.
 */
export function belowHenchmanLevel(masterLevels: readonly number[]): boolean {
  return masterLevels.length > 0 && Math.max(...masterLevels) < HENCHMAN_MASTER_LEVEL;
}

/**
 * True when making `minionId` serve `masterId` would close a loop: the master
 * already serves the minion, directly or through other minions. `masterOf`
 * maps each character to the one it serves.
 */
export function wouldLoop(minionId: string, masterId: string, masterOf: ReadonlyMap<string, string | null>): boolean {
  const seen = new Set<string>();
  for (let at: string | null = masterId; at; at = masterOf.get(at) ?? null) {
    if (at === minionId || seen.has(at)) return true;
    seen.add(at);
  }
  return false;
}

/** A character offered in the sheet's minion forms (minionChoices in src/lib/queries.ts). */
export type MinionChoice = {
  id: string;
  name: string;
  ownerName: string | null;
  /** The loyalty the minion would start with: the master's Charisma bonus (WW p. 15). */
  loyalty: number;
  /** The master is below 4th level, where henchmen rarely serve (WW p. 13). */
  belowLevel: boolean;
};

type Side = { id: string; name: string };

/** Why `minion` can't serve `master`, or null when it can. */
export function assignmentProblem(
  minion: Side & { masterId: string | null },
  master: Side & { cha: number | null },
  masterOf: ReadonlyMap<string, string | null>,
): string | null {
  if (minion.id === master.id) return "A character can't be its own minion.";
  if (minion.masterId === master.id) return `${minion.name} already serves ${master.name}.`;
  if (wouldLoop(minion.id, master.id, masterOf)) return `${master.name} already serves ${minion.name}, so ${minion.name} can't serve ${master.name}.`;
  if (master.cha === null) {
    return `${master.name} has no Charisma yet. A minion's loyalty starts at its master's Charisma bonus (WW p. 15).`;
  }
  return null;
}

/** A loyalty score Jay typed, checked; or the problem as a message. */
export function checkLoyalty(raw: number): number | string {
  if (!Number.isInteger(raw)) return "Loyalty is a whole number.";
  if (Math.abs(raw) > LOYALTY_LIMIT) return `Keep loyalty between -${LOYALTY_LIMIT} and +${LOYALTY_LIMIT}.`;
  return raw;
}
