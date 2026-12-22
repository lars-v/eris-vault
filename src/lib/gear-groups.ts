import { carriedUnits, unknownUnitItems, type CarriedItem } from "@/lib/rules/encumbrance";

/**
 * The groups of the sheet's gear list. Not a rule: it only sorts items for
 * reading. Each group's units are counted as the encumbrance total counts them
 * (WW pp. 16, 18; magic gear counts 0, campaign ruling), so the groups add up
 * to the Encumbrance panel.
 */
export type GearGroupKey = "weapons" | "armor" | "supplies" | "gear" | "elsewhere";

const TITLES: Record<GearGroupKey, string> = {
  weapons: "Weapons",
  armor: "Armor",
  supplies: "Supplies",
  gear: "Gear",
  elsewhere: "Not carried",
};
const ORDER: GearGroupKey[] = ["weapons", "armor", "supplies", "gear", "elsewhere"];

/**
 * `kind` is `inventory.kind`; `weapon` is set when the weapon table (WW p. 21)
 * knows the item; `supply` when it is used up in play (src/lib/rules/supplies.ts).
 * Ammunition and darts stay with the weapons.
 */
export type Groupable = CarriedItem & { kind: string; weapon: unknown; supply: unknown };

export type GearGroup<T> = {
  key: GearGroupKey;
  title: string;
  items: T[];
  /** Carried units in this group. Always 0 for "elsewhere", which isn't carried. */
  units: number;
  /** Some carried item here has no weight entered, so `units` is a floor. */
  floor: boolean;
};

function groupOf(i: Groupable): GearGroupKey {
  if (i.location !== "carried") return "elsewhere";
  if (i.weapon || i.kind === "Weapon") return "weapons";
  if (i.kind === "Armor") return "armor";
  if (i.supply) return "supplies";
  return "gear";
}

/** The non-empty groups in a fixed order, each keeping the items' order. */
export function gearGroups<T extends Groupable>(items: T[]): GearGroup<T>[] {
  return ORDER.map((key) => {
    const list = items.filter((i) => groupOf(i) === key);
    return { key, title: TITLES[key], items: list, units: carriedUnits(list), floor: unknownUnitItems(list) > 0 };
  }).filter((g) => g.items.length > 0);
}
