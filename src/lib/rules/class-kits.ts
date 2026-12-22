import type { CharacterClass } from "@/db/schema";
import { catalogItem, kindFor } from "@/lib/rules/equipment";

/**
 * Class starting kits: Jay's sheet "Class Starting Equipment Kits"
 * (DnD_Starting_Equipment_Kits_Revised.xlsx, 10 Dec 2026), one kit per class,
 * passed on by Lars as a feature request. A player may take the kit of the
 * character's class instead of picking from the price list. Like any starting
 * kit it costs nothing (ruling starting-gold: 3d6 x 10 gp is what is left after
 * buying gear), and Jay approves it.
 *
 * Every line is kept in the sheet's order, as `as` (the sheet's words). A line
 * that is plainly one or more items on the price list (WW p. 17) adds those
 * items, with their weight from WW p. 18. The vault reads Leather backpack as
 * Backpack, Quarterstaff as Staff, Magic book as Spellbook, Whistle as Signal
 * Whistle, and Garlic and wolfsbane as one sprig and one bunch.
 *
 * A line that isn't on the price list, or could be more than one item on it, is
 * pending class-kit-lines. Until Jay says, it goes on the gear list as written,
 * off the price list, with its weight unknown (WW p. 18 gives 1 unit to either
 * rope, so that one is known).
 *
 * The sheet also keeps numbers "from the original lists": Sword (1), Quarterstaff
 * (3), Iron rations, 1 week (1), and Die: 3 and Die: 2 beside thieves and
 * magic-users. Most match WW p. 18 units, but not all (WW p. 18 gives iron
 * rations 2), so the vault takes weights from WW p. 18 and doesn't use them.
 */
export const CLASS_KITS_SOURCE = "Jay's class kits, 10 Dec 2026";

export type OffListKind = "Weapon" | "Gear";

export type KitLine = { as: string } & (
  | { items: { key: string; quantity: number }[] }
  | { offList: { name: string; kind: OffListKind; quantity: number; enc: number | null; consumable: boolean } }
);

const p = (as: string, ...items: [key: string, quantity?: number][]): KitLine => ({
  as,
  items: items.map(([key, quantity = 1]) => ({ key, quantity })),
});
/** Pending class-kit-lines: added as written, weight unknown unless every reading weighs the same. */
/** `consumable`: used up in play, counted one piece per item (src/lib/rules/supplies.ts). */
const open = (
  as: string,
  kind: OffListKind,
  { name = as, quantity = 1, enc = null as number | null, consumable = false } = {},
): KitLine => ({
  as,
  offList: { name, kind, quantity, enc, consumable },
});

export const CLASS_KITS: Record<CharacterClass, KitLine[]> = {
  "fighting-man": [
    p("Long sword", ["long-sword"]),
    p("Crossbow", ["crossbow"]),
    // WW p. 17 sells bolts by the score (20).
    open("24 bolts", "Weapon", { name: "Bolts", quantity: 24, consumable: true }),
    p("Dagger", ["dagger"]),
    p("Chainmail", ["chain-mail"]),
    p("Shield", ["shield"]),
    p("Backpack", ["backpack"]),
    // Hemp or silk (WW p. 17); both weigh 1 unit (WW p. 18).
    open("50' rope", "Gear", { enc: 1 }),
    p("1 large sack", ["sack-large"]),
    p("6 torches", ["torches"]),
    p("Full water skin", ["waterskin"]),
    p("Iron rations, 1 week", ["rations-iron"]),
  ],
  cleric: [
    p("Mace", ["mace"]),
    p("Chainmail", ["chain-mail"]),
    p("Shield", ["shield"]),
    p("Backpack", ["backpack"]),
    // Wooden or silver (WW p. 17), 0 or 1 unit (WW p. 18).
    open("Holy symbol", "Gear"),
    // Not on the price list.
    open("Incense", "Gear", { consumable: true }),
    p("Garlic and wolfsbane", ["garlic"], ["wolfsbane"]),
    p("2 small sacks", ["sack-small", 2]),
    p("Mirror", ["mirror"]),
    p("6 torches", ["torches"]),
    p("Full water skin", ["waterskin"]),
    p("Iron rations, 1 week", ["rations-iron"]),
  ],
  thief: [
    // Short, long or bastard sword (WW p. 17), 1 or 2 units (WW p. 18).
    open("Sword", "Weapon"),
    p("Dagger", ["dagger"]),
    p("Leather armor", ["leather-armor"]),
    p("Leather backpack", ["backpack"]),
    p("2 small sacks", ["sack-small", 2]),
    p("6 torches", ["torches"]),
    p("Silver holy symbol", ["holy-symbol-silver"]),
    p("Thieves' pick & tools", ["thieves-tools"]),
    p("Full water skin", ["waterskin"]),
    p("Iron rations, 1 week", ["rations-iron"]),
    p("Sling", ["sling"]),
    // WW p. 17 sells iron sling stones by the score (20).
    open("24 sling bullets", "Weapon", { name: "Sling bullets", quantity: 24, consumable: true }),
    p("Crowbar", ["crowbar"]),
  ],
  "magic-user": [
    p("Quarterstaff", ["staff"]),
    p("Dagger", ["dagger"]),
    p("Leather backpack", ["backpack"]),
    p("1 large sack", ["sack-large"]),
    p("50' of hemp rope", ["rope-hemp"]),
    p("Shovel", ["shovel"]),
    // Not on the price list.
    open("Glue", "Gear"),
    p("6 torches", ["torches"]),
    // Parchment and ink are on the price list (WW p. 17); paper and reeds aren't.
    open("Paper, reeds & ink", "Gear"),
    // Not on the price list.
    open("Surgical tools", "Gear"),
    p("Whistle", ["signal-whistle"]),
    p("Magic book", ["spellbook"]),
    p("Full water skin", ["waterskin"]),
    p("Iron rations, 1 week", ["rations-iron"]),
  ],
};

export function isKitClass(s: string): s is CharacterClass {
  return Object.hasOwn(CLASS_KITS, s);
}

/** An `inventory` row a kit adds, without the character. */
export type ClassKitRow = {
  name: string;
  kind: string;
  quantity: number;
  encUnits: number | null;
  catalogKey: string | null;
  classKit: CharacterClass;
  /** Off the price list and used up in play (`inventory.consumable`). */
  consumable: boolean;
};

/**
 * The gear-list rows for a kit: price-list items once each, summed when two
 * lines name the same one, in the kit's order; off-list lines as written.
 */
export function kitRows(cls: CharacterClass): ClassKitRow[] {
  const rows: ClassKitRow[] = [];
  const byKey = new Map<string, ClassKitRow>();
  for (const line of CLASS_KITS[cls]) {
    if ("offList" in line) {
      const o = line.offList;
      rows.push({ name: o.name, kind: o.kind, quantity: o.quantity, encUnits: o.enc, catalogKey: null, classKit: cls, consumable: o.consumable });
      continue;
    }
    for (const { key, quantity } of line.items) {
      const had = byKey.get(key);
      if (had) {
        had.quantity += quantity;
        continue;
      }
      const item = catalogItem(key);
      if (!item) throw new Error(`Kit item ${key} isn't on the price list.`);
      const row = { name: item.name, kind: kindFor(item.category), quantity, encUnits: item.enc, catalogKey: key, classKit: cls, consumable: false };
      byKey.set(key, row);
      rows.push(row);
    }
  }
  return rows;
}

/** The kit's lines that wait on Jay (pending class-kit-lines), as the sheet words them. */
export function openLines(cls: CharacterClass): string[] {
  return CLASS_KITS[cls].filter((l) => "offList" in l).map((l) => l.as);
}
