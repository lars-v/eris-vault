import { ITEM_MAX_QUANTITY } from "./equipment";
import { ammoKindOf, WEAPON_RULES, type AmmoKind } from "./weapons";

/**
 * Supplies: gear that is used up in play, counted by the piece.
 *
 * - Woundwort's Warren p. 17 (and Men & Magic p. 14) sell these in packs: rations
 *   for 7 days, torches by the half dozen, candles and iron spikes by the dozen,
 *   arrows, bolts and iron sling stones by the score, silver sling stones by the
 *   dozen, darts in threes, chalk in tens, parchment in fives. The pack sizes
 *   below are read from those names.
 * - Neither book says how fast anything is used up (how long a torch burns, how
 *   much a character eats, whether an arrow can be picked up again). So the vault
 *   never uses anything by itself: the player says what was used.
 * - `inventory.quantity` still counts packs, and `inventory.used` the pieces taken
 *   from the opened one, so pieces left = quantity × size − used. A part-used pack
 *   weighs its full units until its last piece is used (pending ruling
 *   part-used-pack-weight; WW p. 16 counts a group of small items as a whole).
 * - Which group a supply shows in (food, light, ammunition) only sorts the
 *   sheet's Supplies card. It is not a rule.
 */
export const SUPPLIES_SOURCE = "Woundwort's Warren p. 17";

export type SupplyGroup = "food" | "light" | "ammo" | "other";

export type Supply = {
  /** Pieces in one pack as the price list sells it. */
  size: number;
  /** What one piece is called, singular and plural: "day", "days". Null off the price list. */
  unit: readonly [string, string] | null;
  /** What one pack is called: "score", "scores". */
  pack: readonly [string, string];
  group: SupplyGroup;
};

const PACK = ["pack", "packs"] as const;
const SCORE = ["score", "scores"] as const;
const DOZEN = ["dozen", "dozens"] as const;
const one = (u1: string, uN: string, group: SupplyGroup = "other"): Supply => ({ size: 1, unit: [u1, uN], pack: PACK, group });
const many = (size: number, u1: string, uN: string, group: SupplyGroup, pack: readonly [string, string] = PACK): Supply => ({
  size,
  unit: [u1, uN],
  pack,
  group,
});

/** Price-list items used up in play, keyed by `CATALOG` key, with their pack sizes (WW p. 17). */
export const SUPPLIES: Record<string, Supply> = {
  // Weapons sold by the piece or in packs.
  "arrow-silver": one("silver-tipped arrow", "silver-tipped arrows", "ammo"),
  "arrows-score": many(20, "arrow", "arrows", "ammo", SCORE),
  "bolts-score": many(20, "bolt", "bolts", "ammo", SCORE),
  "darts-3": many(3, "dart", "darts", "ammo", ["set of 3", "sets of 3"]),
  "sling-stones-iron": many(20, "sling stone", "sling stones", "ammo", SCORE),
  "sling-stones-silver": many(12, "silver sling stone", "silver sling stones", "ammo", DOZEN),
  // Food.
  "rations-iron": many(7, "day", "days", "food"),
  "rations-standard": many(7, "day", "days", "food"),
  // Light.
  torches: many(6, "torch", "torches", "light", ["half dozen", "half dozens"]),
  candles: many(12, "candle", "candles", "light", DOZEN),
  oil: one("flask of oil", "flasks of oil", "light"),
  // The rest.
  "iron-spikes": many(12, "iron spike", "iron spikes", "other", DOZEN),
  chalk: many(10, "piece of chalk", "pieces of chalk", "other"),
  parchment: many(5, "sheet of parchment", "sheets of parchment", "other"),
  "holy-water": one("vial of holy water", "vials of holy water"),
  ink: one("ounce of ink", "ounces of ink"),
  garlic: one("sprig of garlic", "sprigs of garlic"),
  belladonna: one("bunch of belladonna", "bunches of belladonna"),
  wolfsbane: one("bunch of wolfsbane", "bunches of wolfsbane"),
  wine: one("bottle of wine", "bottles of wine"),
};

/** The short name of each kind of ration on the Supplies card. */
const FOOD_NAME: Record<string, string> = { "rations-standard": "standard", "rations-iron": "iron" };

/** What the supply functions read from an `inventory` row. */
export type SupplyItem = {
  id?: string;
  name: string;
  catalogKey: string | null;
  /** `inventory.consumable`: an item off the price list marked as used up in play. */
  consumable: boolean;
  quantity: number;
  used: number;
  location: string;
};

/**
 * How an item is counted, or null when it isn't used up. A price-list item
 * follows SUPPLIES; one off the list counts one piece per item when the player
 * marked it used up.
 */
export function supplyOf(i: Pick<SupplyItem, "catalogKey" | "consumable" | "name">): Supply | null {
  if (i.catalogKey) return SUPPLIES[i.catalogKey] ?? null;
  if (!i.consumable) return null;
  return { size: 1, unit: null, pack: PACK, group: ammoKindOf(null, i.name) ? "ammo" : "other" };
}

export function piecesLeft(i: Pick<SupplyItem, "quantity" | "used">, s: Supply): number {
  return i.quantity * s.size - i.used;
}

/** The most pieces one row can hold: ITEM_MAX_QUANTITY packs. */
export const maxPieces = (s: Supply) => ITEM_MAX_QUANTITY * s.size;

/** A row's new packs and opened-pack count, or `remove` when nothing is left. */
export type Count = { quantity: number; used: number } | { remove: true };

/** The packs that hold `left` pieces: the last one opened when it isn't full. Or a problem. */
export function countFor(s: Supply, left: number): Count | string {
  if (!Number.isInteger(left) || left < 0) return "Give a whole number, 0 or more.";
  if (left === 0) return { remove: true };
  if (left > maxPieces(s)) return `The most one item can hold is ${maxPieces(s)}.`;
  const quantity = Math.ceil(left / s.size);
  return { quantity, used: quantity * s.size - left };
}

/** Uses `n` pieces, or gives `-n` back when `n` is negative. Using the last one removes the item. */
export function afterUse(i: Pick<SupplyItem, "quantity" | "used">, s: Supply, n: number): Count | string {
  if (!Number.isInteger(n) || n === 0) return "Give a whole number other than 0.";
  const left = piecesLeft(i, s);
  if (n > left) return `Only ${left} left.`;
  return countFor(s, left - n);
}

const plural = (n: number, [one, many]: readonly [string, string]) => (n === 1 ? one : many);

/** "18 days", "1 torch"; off the price list just the number. */
export function countLabel(s: Supply, left: number): string {
  return s.unit ? `${left} ${plural(left, s.unit)}` : String(left);
}

/** The line under the item in the gear list: "18 days left · 3 packs, one opened". */
export function rowLabel(i: Pick<SupplyItem, "quantity" | "used">, s: Supply): string {
  const left = piecesLeft(i, s);
  const head = `${countLabel(s, left)} left`;
  if (s.size === 1) return head;
  const opened = i.used > 0 ? (i.quantity === 1 ? ", opened" : ", one opened") : "";
  return `${head} · ${i.quantity} ${plural(i.quantity, s.pack)}${opened}`;
}

/** What a piece is called in a button: "Use 1 day", "Use 3 arrows". */
export function pieces(s: Supply, n: number): string {
  return s.unit ? `${n} ${plural(n, s.unit)}` : String(n);
}

export type SummaryLine = { itemId: string | undefined; text: string };
export type SummaryGroup = { key: SupplyGroup; title: string; total: string | null; lines: SummaryLine[] };

const GROUPS: { key: SupplyGroup; title: string }[] = [
  { key: "food", title: "Food" },
  { key: "light", title: "Light" },
  { key: "ammo", title: "Ammo" },
  { key: "other", title: "Other" },
];

/** Days of rations carried (WW p. 17 sells rations for 7 days). */
export function foodDays(items: SupplyItem[]): number {
  return items
    .filter((i) => i.location === "carried")
    .reduce((n, i) => {
      const s = supplyOf(i);
      return s?.group === "food" ? n + piecesLeft(i, s) : n;
    }, 0);
}

/**
 * The Supplies card: what is carried, by group. Food always shows, as "none"
 * when nothing is carried; the other groups only when they hold something.
 */
export function supplySummary(items: SupplyItem[]): SummaryGroup[] {
  const carried = items.filter((i) => i.location === "carried");
  return GROUPS.flatMap(({ key, title }): SummaryGroup[] => {
    const rows = carried.flatMap((i) => {
      const s = supplyOf(i);
      return s && s.group === key ? [{ i, s, left: piecesLeft(i, s) }] : [];
    });
    if (key === "food") {
      const days = rows.reduce((n, r) => n + r.left, 0);
      const lines = rows.length > 1 ? rows.map((r) => ({ itemId: r.i.id, text: `${FOOD_NAME[r.i.catalogKey ?? ""] ?? r.i.name} ${r.left}` })) : [];
      return [{ key, title, total: days === 0 ? "none" : `${days} day${days === 1 ? "" : "s"}`, lines }];
    }
    if (rows.length === 0) return [];
    return [
      {
        key,
        title,
        total: null,
        lines: rows.map((r) => ({ itemId: r.i.id, text: r.s.unit ? countLabel(r.s, r.left) : `${r.left} × ${r.i.name}` })),
      },
    ];
  });
}

/** The carried items a launcher shoots (WW p. 21: bows arrows, crossbows bolts, slings stones). */
export function ammoFor<T extends SupplyItem>(launcherKey: string, items: T[]): T[] {
  const kind: AmmoKind | undefined = WEAPON_RULES[launcherKey]?.ammo?.name;
  if (!kind) return [];
  return items.filter((i) => i.location === "carried" && ammoKindOf(i.catalogKey, i.name) === kind && supplyOf(i) !== null);
}
