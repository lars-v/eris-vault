import type { CharacterClass, SheetChangeKind } from "@/db/schema";
import { ABILITY_NAMES, formatModifier, type Ability } from "./abilities";
import { CLASS_NAMES } from "./advancement";
import { applyDrain, type Drainable } from "./energy-drain";
import { ABILITY_MAX, ABILITY_MIN, applyHpChange, checkCoins, type Coins, type HpMaxChange } from "./overrides";
import { countFor, type Count, type Supply } from "./supplies";

/**
 * The sheet's change history and its Undo (`sheet_changes`). Not a game rule:
 * the vault's own bookkeeping, so a slip at the table can be taken back.
 *
 * Each change made in play is recorded with what it needs to be undone. An
 * undo is a new change that takes back what the first one did, worked out
 * from the value as it stands now: undoing 5 damage heals 5, even after more
 * damage since. It goes through the same rules as any other change (the
 * maximum hit points, coins left, XP floor, 3 to 18), so an undo that would
 * break one is refused with the reason. Dice rolls, levels and Jay's
 * overrides are not in the history: they stay final, or Jay fixes them by
 * hand.
 *
 * A player undoes their own changes; Jay and admins undo anyone's. A change
 * is undone once, and an undo is not itself undone (make the change again).
 */
export const HISTORY_SOURCE = "Sheet history, not a game rule";

/** How many recent changes the sheet lists. An input limit, not a game rule. */
export const HISTORY_SHOWN = 30;

/** Supply counts before and after, as pieces left and the row's packs. */
export type SupplyCount = { quantity: number; used: number; left: number };

/** A gear row as it was, so an item used up can come back. */
export type ItemSnapshot = Record<string, unknown> & { id: string; name: string };

export type ChangeDetail =
  | { kind: "hp"; classId: string; cls: CharacterClass; named: boolean; from: number; to: number }
  | { kind: "coins"; from: Coins; to: Coins }
  | { kind: "xp"; classId: string; cls: CharacterClass; named: boolean; from: number; to: number }
  | { kind: "drain"; ability: Drainable; from: number; to: number }
  | { kind: "temp_added" | "temp_ended"; changeId: string; ability: Ability; amount: number; reason: string }
  | {
      kind: "score";
      ability: Ability;
      from: number;
      to: number;
      reason: string;
      hpMax: HpMaxChange[];
      /** True when this change marked the score as set by hand; its undo takes the mark off again. */
      markAdded: boolean;
    }
  | { kind: "supply"; itemId: string; name: string; from: SupplyCount; to: SupplyCount | null; row: ItemSnapshot | null };

/** The detail without its kind, as the `detail` column holds it. */
export function detailColumn(d: ChangeDetail): Record<string, unknown> {
  const rest: Record<string, unknown> = { ...d };
  delete rest.kind;
  return rest;
}

/** A stored row back as a detail. */
export function readDetail(kind: SheetChangeKind, detail: Record<string, unknown>): ChangeDetail {
  return { kind, ...detail } as ChangeDetail;
}

/** Changes the player's own hand is audited for too, as the actions that make them are. */
export const ALWAYS_AUDITED: readonly SheetChangeKind[] = ["xp", "temp_added", "temp_ended", "score"];

const n = (v: number) => v.toLocaleString("en-US");
const plural = (v: number, one: string, many = `${one}s`) => `${n(v)} ${v === 1 ? one : many}`;
const COIN_NAMES: Record<keyof Coins, string> = { gp: "Gold", sp: "Silver", cp: "Copper" };

/** What a change did, in words: `what` for the headline, `values` for the numbers. */
export function describeChange(d: ChangeDetail): { what: string; values: string } {
  switch (d.kind) {
    case "hp": {
      const label = d.named ? `Hit points (${CLASS_NAMES[d.cls]})` : "Hit points";
      const what = d.to < d.from ? `Took ${plural(d.from - d.to, "damage", "damage")}` : `Healed ${n(d.to - d.from)}`;
      return { what, values: `${label} ${d.from} → ${d.to}` };
    }
    case "coins": {
      const parts = (["gp", "sp", "cp"] as const).filter((k) => d.from[k] !== d.to[k]).map((k) => `${COIN_NAMES[k]} ${n(d.from[k])} → ${n(d.to[k])}`);
      return { what: "Coins", values: parts.join(", ") };
    }
    case "xp": {
      const label = d.named ? `XP (${CLASS_NAMES[d.cls]})` : "XP";
      return { what: d.to > d.from ? `Added ${n(d.to - d.from)} XP` : "Set XP lower", values: `${label} ${n(d.from)} → ${n(d.to)}` };
    }
    case "drain": {
      const name = ABILITY_NAMES[d.ability];
      const what = d.to > d.from ? `Drained ${n(d.to - d.from)} ${name}` : `Recovered ${n(d.from - d.to)} ${name}`;
      return { what, values: `${name} drained ${d.from} → ${d.to}` };
    }
    case "temp_added":
      return { what: `${formatModifier(d.amount)} ${ABILITY_NAMES[d.ability]} for a time`, values: d.reason };
    case "temp_ended":
      return { what: `Ended ${formatModifier(d.amount)} ${ABILITY_NAMES[d.ability]}`, values: d.reason };
    case "score": {
      const hp = d.hpMax.map((h) => `maximum hit points${d.hpMax.length > 1 ? ` (${CLASS_NAMES[h.cls]})` : ""} ${h.from} → ${h.to}`);
      return {
        what: `${ABILITY_NAMES[d.ability]} ${d.from} → ${d.to} for good`,
        values: [d.reason, ...hp].join("; "),
      };
    }
    case "supply": {
      if (!d.to) return { what: `Used up ${d.name}`, values: `${n(d.from.left)} left → none, off the gear list` };
      const what = d.to.left < d.from.left ? `Used ${n(d.from.left - d.to.left)}: ${d.name}` : `Put back ${n(d.to.left - d.from.left)}: ${d.name}`;
      return { what, values: `${n(d.from.left)} left → ${n(d.to.left)}` };
    }
  }
}

/** Who may undo a change: whoever made it, or Jay and admins. Never an undo, never twice. */
export function canUndo(
  change: { userId: string; undoes: string | null; undoneBy: string | null },
  viewer: { userId: string; staff: boolean },
): boolean {
  if (change.undoes !== null || change.undoneBy !== null) return false;
  return viewer.staff || change.userId === viewer.userId;
}

const sinceMsg = (what: string) => `${what} changed since, so this can't be undone. Change it by hand instead.`;

/** Current hit points after undoing a hit point change, or why not. */
export function undoHp(d: Extract<ChangeDetail, { kind: "hp" }>, hp: { current: number; max: number }, staff: boolean): number | string {
  const target = hp.current + (d.from - d.to);
  const next = applyHpChange(hp, { mode: "set", amount: target }, staff);
  return typeof next === "string" ? `${next} ${sinceMsg("Hit points have")}` : next;
}

/** Coins after undoing a coin change, or why not. */
export function undoCoins(d: Extract<ChangeDetail, { kind: "coins" }>, coins: Coins): Coins | string {
  const target = { gp: coins.gp + d.from.gp - d.to.gp, sp: coins.sp + d.from.sp - d.to.sp, cp: coins.cp + d.from.cp - d.to.cp };
  const next = checkCoins(target);
  return typeof next === "string" ? `${next} ${sinceMsg("The coins have")}` : next;
}

/**
 * XP after undoing an XP change, or why not. The caller still checks the
 * floor of the levels already rolled and Jay's ruling one-level-per-adventure,
 * as setXp does.
 */
export function undoXp(d: Extract<ChangeDetail, { kind: "xp" }>, xp: number): number | string {
  const target = xp + (d.from - d.to);
  return target < 0 ? sinceMsg("XP has") : target;
}

/** Points drained after undoing a drain change (WW p. 56), or why not. */
export function undoDrain(d: Extract<ChangeDetail, { kind: "drain" }>, score: number | null, drained: number): number | string {
  const back = d.from - d.to;
  const next = applyDrain(score, drained, { ability: d.ability, mode: back > 0 ? "drain" : "recover", amount: Math.abs(back) });
  return typeof next === "string" ? `${next} ${sinceMsg("Energy drain has")}` : next;
}

/** The score after undoing a change for good, or why not (Jay's ruling ability-range). */
export function undoScore(d: Extract<ChangeDetail, { kind: "score" }>, score: number | null): number | string {
  if (score === null) return `${ABILITY_NAMES[d.ability]} isn't assigned yet.`;
  const target = score + (d.from - d.to);
  if (target < ABILITY_MIN || target > ABILITY_MAX) return sinceMsg(`${ABILITY_NAMES[d.ability]} has`);
  return target;
}

/**
 * A supply's count after undoing a use (WW p. 17 packs,
 * src/lib/rules/supplies.ts), "restore" to put an item that was used up back
 * on the gear list, or why not. `left` is what the item has now; null when it
 * is off the gear list.
 */
export function undoSupply(d: Extract<ChangeDetail, { kind: "supply" }>, left: number | null, supply: Supply | null): Count | "restore" | string {
  if (left === null) return d.to === null ? "restore" : `${d.name} isn't on the gear list any more.`;
  if (d.to === null || !supply) return `${d.name} is back on the gear list already. Change it there.`;
  const next = countFor(supply, left + (d.from.left - d.to.left));
  return typeof next === "string" ? `${next} ${sinceMsg(`${d.name} has`)}` : next;
}
