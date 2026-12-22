import type { ItemLocation, Race } from "@/db/schema";
import { abilityModifier, formatModifier } from "./abilities";
import { CATALOG, catalogItem, classAllows, type CatalogItem, type WeaponClass, type Wielder } from "./equipment";

/**
 * The weapon table on page 1 of the Planet Eris character sheet: size,
 * damage, melee or ranged, and short / medium / long range.
 *
 * - Woundwort's Warren p. 21, Weapon Damage by Weapon Class: small 1d6-1,
 *   normal 1d6, two-handed 1d6+1. "Two-handed" includes fighting with two
 *   weapons. A bastard sword "may be used two-handed for 2-7 damage".
 * - WW p. 21, Missile Fire and Hurled Weapons Ranges, in feet. Short is +0 to
 *   hit, medium -1, long -2. Bows, crossbows and slings do the damage of what
 *   they shoot (arrow and bolt 1d6, sling stone 1d6-1, all on the same table).
 * - WW p. 5: Strength applies to melee "to hit" and damage rolls. Dexterity
 *   applies to "to hit" for missiles and hurled weapons, not damage.
 * - WW p. 10: halflings get +1 to hit with any hurled weapon, and can hurl a
 *   fist-sized rock for 1d3 at +2.
 * - Monsters & Treasure p. 30: magic swords add their bonus to hit only; the
 *   few with +2 or +3 against named creatures add it to damage against those.
 * - M&T p. 31: other magic weapons add their bonus to damage too. Magic bows
 *   give every arrow +1 to hit and no damage bonus. Magic axes can be thrown 3"
 *   with every target at medium range; magic war hammers +1 and +2 the same.
 *
 * Two ranges are printed so that they overlap the band before them (dart long
 * 21-45 after medium 16-30; sling long 80-160 after medium 41-80). Jay's
 * rulings "dart-long-range" and "sling-long-range" (17 Nov 2026): dart long
 * range is 31-45 and sling long range 81-160. `printedLong` keeps the book's
 * figure so an imported sheet that copied it isn't flagged as wrong.
 */
export const WEAPONS_SOURCE = "Woundwort's Warren p. 21";

export type WeaponUse = "melee" | "hurled" | "missile";
export type Ranges = readonly [short: string, medium: string, long: string];

type WeaponRule = {
  uses: WeaponUse[];
  ranges?: Ranges;
  /** Missile launchers: the ammunition that sets the damage (WW p. 21). */
  ammo?: { name: AmmoKind; weaponClass: WeaponClass };
  /** The long range as WW p. 21 prints it, where Jay's ruling corrected it. */
  printedLong?: string;
};

/** Catalog key to WW p. 21 entry. Ammunition isn't a row of its own. */
export const WEAPON_RULES: Record<string, WeaponRule> = {
  "bastard-sword": { uses: ["melee"] },
  "battle-axe": { uses: ["melee"] },
  club: { uses: ["melee"] },
  dagger: { uses: ["melee", "hurled"], ranges: ["1-10", "11-20", "21-30"] },
  "darts-3": { uses: ["hurled"], ranges: ["1-15", "16-30", "31-45"], printedLong: "21-45" },
  flail: { uses: ["melee"] },
  "hand-axe": { uses: ["melee", "hurled"], ranges: ["1-10", "11-20", "21-30"] },
  "heavy-war-hammer": { uses: ["melee"] },
  "long-sword": { uses: ["melee"] },
  mace: { uses: ["melee"] },
  "morning-star": { uses: ["melee"] },
  "pole-arm": { uses: ["melee"] },
  "short-sword": { uses: ["melee"] },
  spear: { uses: ["melee", "hurled"], ranges: ["1-20", "21-40", "41-60"] },
  staff: { uses: ["melee"] },
  "two-handed-sword": { uses: ["melee"] },
  "war-hammer": { uses: ["melee"] },
  crossbow: { uses: ["missile"], ranges: ["1-80", "81-160", "161-240"], ammo: { name: "bolt", weaponClass: "normal" } },
  "long-bow": { uses: ["missile"], ranges: ["1-70", "71-140", "141-210"], ammo: { name: "arrow", weaponClass: "normal" } },
  "short-bow": { uses: ["missile"], ranges: ["1-50", "51-100", "101-150"], ammo: { name: "arrow", weaponClass: "normal" } },
  sling: {
    uses: ["missile"],
    ranges: ["1-40", "41-80", "81-160"],
    ammo: { name: "sling stone", weaponClass: "small" },
    printedLong: "80-160",
  },
};

/** WW p. 21: damage is 1d6 moved by the weapon class. */
export const CLASS_DAMAGE: Record<WeaponClass, number> = { small: -1, normal: 0, "two-handed": 1 };
export const SIZE_LABEL: Record<WeaponClass, string> = { small: "S", normal: "N", "two-handed": "2H" };
export const RANGE_TO_HIT = [0, -1, -2] as const;

const SWORDS = new Set(["bastard-sword", "long-sword", "short-sword", "two-handed-sword"]);
const BOWS = new Set(["long-bow", "short-bow"]);
const THROWABLE_WHEN_MAGIC = new Set(["hand-axe", "battle-axe", "war-hammer", "heavy-war-hammer"]);

/** What a magic +N weapon adds (M&T pp. 30-31): swords to hit only, bows +1 to hit only, the rest both. */
export function magicAdds(key: string, bonus: number): { hit: number; damage: number } {
  if (!bonus) return { hit: 0, damage: 0 };
  if (SWORDS.has(key)) return { hit: bonus, damage: 0 };
  if (BOWS.has(key)) return { hit: 1, damage: 0 };
  return { hit: bonus, damage: bonus };
}

/** "1d6", "1d6-1", "1d6+2". */
export const dice = (mod: number) => (mod === 0 ? "1d6" : `1d6${mod > 0 ? "+" : ""}${mod}`);

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[+-]\s*\d+/g, "")
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z]/g, "")
    .replace(/s$/, "");
const WEAPON_BY_NAME = new Map<string, CatalogItem>();
for (const c of CATALOG) {
  if (!WEAPON_RULES[c.key]) continue;
  WEAPON_BY_NAME.set(norm(c.name), c);
  for (const part of c.name.split(" or ")) WEAPON_BY_NAME.set(norm(part), c);
}
WEAPON_BY_NAME.set(norm("Longbow"), catalogItem("long-bow")!);
WEAPON_BY_NAME.set(norm("Shortbow"), catalogItem("short-bow")!);
WEAPON_BY_NAME.set(norm("Polearm"), catalogItem("pole-arm")!);
WEAPON_BY_NAME.set(norm("Warhammer"), catalogItem("war-hammer")!);

/** The price-list weapon an item or a sheet row names, if WW p. 21 covers it. */
export function weaponEntry(name: string, catalogKey: string | null = null): CatalogItem | undefined {
  const entry = catalogKey ? catalogItem(catalogKey) : WEAPON_BY_NAME.get(norm(name));
  return entry && WEAPON_RULES[entry.key] ? entry : undefined;
}

/** What a launcher shoots (WW p. 21): the `ammo.name` of its rule. */
export type AmmoKind = "arrow" | "bolt" | "sling stone";

/**
 * The ammunition an item is, if any: price-list arrows, bolts and sling stones
 * by key, other items by name ("Bolts", "Sling bullets" from Jay's class kits).
 */
export function ammoKindOf(catalogKey: string | null, name: string): AmmoKind | null {
  if (catalogKey) {
    if (catalogKey.startsWith("arrow")) return "arrow";
    if (catalogKey.startsWith("bolts")) return "bolt";
    if (catalogKey.startsWith("sling-stones")) return "sling stone";
    return null;
  }
  if (/\barrows?\b/i.test(name)) return "arrow";
  if (/\b(bolts?|quarrels?)\b/i.test(name)) return "bolt";
  if (/\bsling ?(stones?|bullets?)\b/i.test(name)) return "sling stone";
  return null;
}

/** True for ammunition, which shows under the weapon that shoots it. */
export function isAmmunition(catalogKey: string | null, name: string): boolean {
  return ammoKindOf(catalogKey, name) !== null;
}

export type WeaponItem = {
  /** The inventory row, so the gear list can open the same weapon window. */
  id?: string;
  name: string;
  catalogKey: string | null;
  location: ItemLocation;
  isMagic: boolean;
  magicBonus: number | null;
};

/** One thing added to a roll, and the page that says so. `value` is null for a score not assigned yet. */
export type RollPart = { label: string; value: number | null; source: string };

/** A range band of WW p. 21 with the to hit there: short +0, medium -1, long -2. */
export type RangeBand = { name: "Short" | "Medium" | "Long"; feet: string; toHit: number };

export type WeaponRow = {
  /** The item's own name, as the player wrote it. */
  name: string;
  key: string;
  /** "S", "N", "2H"; null for a launcher, which isn't on the damage table. */
  size: string | null;
  use: WeaponUse;
  damage: string;
  /** "arrow" for a bow: the damage is the arrow's. */
  damageFrom: string | null;
  /** Total to-hit adjustment from Strength or Dexterity, race and magic: the sum of `hitParts`. */
  toHit: number;
  /** What makes up `toHit`. */
  hitParts: RollPart[];
  /** What is added to the 1d6 for `damage`, starting with the weapon class. */
  damageParts: RollPart[];
  ranges: Ranges | null;
  /** The to hit at each range, for thrown and missile rows. */
  bands: RangeBand[] | null;
  notes: { text: string; tone: "plain" | "amber" }[];
};

/** One carried weapon with every way it is used: what the weapon window on the sheet shows. */
export type WeaponView = {
  /** The inventory row, when the item came from the database. */
  itemId: string | null;
  name: string;
  /** "Small weapon", "Normal weapon", "Two-handed weapon" (WW p. 21), or "Missile weapon" for a launcher. */
  kind: string;
  rows: WeaponRow[];
  /** Under the rows: the class's own rules for hits, and fighting with two weapons. */
  notes: string[];
};

export type WeaponTable = {
  rows: WeaponRow[];
  /** The same rows, one entry per carried weapon. */
  weapons: WeaponView[];
  /** Carried items that look like weapons but aren't on WW p. 21. */
  unknown: string[];
  notes: string[];
};

const KIND: Record<WeaponClass, string> = { small: "Small weapon", normal: "Normal weapon", "two-handed": "Two-handed weapon" };
const BAND_NAMES = ["Short", "Medium", "Long"] as const;

/** WW p. 21: fighting with two weapons counts as a two-handed weapon. */
const TWO_WEAPONS_NOTE = "Fighting with two weapons does 1d6+1, like a two-handed weapon (WW p. 21).";

/** The class's own rules for a hit, which the to-hit and damage figures leave out. */
function classNotes(wielder: Wielder | null): string[] {
  if (wielder?.cls === "fighting-man") return ["Fighting-man: a hit with a natural, unadjusted 20 does double damage (WW p. 7)."];
  if (wielder?.cls === "thief") return ["Thief: attacking unnoticed from behind gives +4 to hit, and the hit does double damage (WW p. 9)."];
  return [];
}

const sum = (parts: RollPart[]) => parts.reduce((n, p) => n + (p.value ?? 0), 0);

function bonusOf(i: WeaponItem): number {
  if (!i.isMagic) return 0;
  if (i.magicBonus !== null) return i.magicBonus;
  const m = i.name.match(/\+(\d+)/);
  return m ? Number(m[1]) : 0;
}

const LOOKS_LIKE_WEAPON = /sword|axe|bow|dagger|knife|mace|hammer|spear|lance|club|staff|flail|sling|dart|javelin|halberd|pike|scimitar|blade|whip/i;

export function weaponTable(
  items: WeaponItem[],
  opts: { str: number | null; dex: number | null; race: Race | null; wielder: Wielder | null },
): WeaponTable {
  const strMod = opts.str === null ? 0 : abilityModifier(opts.str);
  const dexMod = opts.dex === null ? 0 : abilityModifier(opts.dex);
  const abilityPart = (name: string, score: number | null, mod: number): RollPart => ({
    label: score === null ? `${name}, not assigned yet` : `${name} ${score}`,
    value: score === null ? null : mod,
    source: "WW p. 5",
  });
  const rows: WeaponRow[] = [];
  const weapons: WeaponView[] = [];
  const unknown: string[] = [];
  const perClass = classNotes(opts.wielder);

  for (const item of items.filter((i) => i.location === "carried")) {
    if (isAmmunition(item.catalogKey, item.name)) continue;
    const entry = weaponEntry(item.name, item.catalogKey);
    if (!entry) {
      if (item.catalogKey === null && LOOKS_LIKE_WEAPON.test(item.name)) unknown.push(item.name);
      continue;
    }
    const rule = WEAPON_RULES[entry.key];
    const bonus = bonusOf(item);
    const sword = SWORDS.has(entry.key);
    const bow = BOWS.has(entry.key);
    const shared: WeaponRow["notes"] = [];
    if (opts.wielder) {
      const allowed = classAllows(opts.wielder, entry);
      if (!allowed.ok) shared.push({ text: allowed.why, tone: "amber" });
    }
    if (bonus && sword) {
      shared.push({
        text: `Magic swords add +${bonus} to hit, not damage, except a +2 or +3 against named creatures (Monsters & Treasure p. 30).`,
        tone: "plain",
      });
    }
    if (bonus && bow) {
      shared.push({ text: "A magic bow gives every arrow +1 to hit and no damage bonus (Monsters & Treasure p. 31).", tone: "plain" });
    }
    if (bonus && THROWABLE_WHEN_MAGIC.has(entry.key)) {
      const hammer = entry.key.includes("hammer");
      if (!hammer || bonus <= 2) {
        shared.push({
          text: `A magic ${hammer ? "war hammer" : "axe"} can be thrown 3"; every target counts as medium range (Monsters & Treasure p. 31).`,
          tone: "plain",
        });
      }
    }

    const view: WeaponView = {
      itemId: item.id ?? null,
      name: item.name,
      kind: entry.weaponClass ? KIND[entry.weaponClass] : "Missile weapon",
      rows: [],
      notes: [...perClass, ...(rule.uses.includes("melee") ? [TWO_WEAPONS_NOTE] : [])],
    };
    for (const use of rule.uses) {
      const weaponClass = rule.ammo?.weaponClass ?? entry.weaponClass!;
      const { hit: magicHit, damage: magicDamage } = magicAdds(entry.key, bonus);
      const notes = [...shared];

      // WW p. 5: Strength to melee to hit and damage, Dexterity to missile and hurled to hit.
      const hitParts = [use === "melee" ? abilityPart("Strength", opts.str, strMod) : abilityPart("Dexterity", opts.dex, dexMod)];
      if (use === "hurled" && opts.race === "halfling") hitParts.push({ label: "Halfling, hurled weapon", value: 1, source: "WW p. 10" });
      if (magicHit) {
        hitParts.push(
          bow
            ? { label: "Magic bow", value: magicHit, source: "Monsters & Treasure p. 31" }
            : { label: `Magic +${bonus}`, value: magicHit, source: `Monsters & Treasure p. ${sword ? 30 : 31}` },
        );
      }
      const damageParts: RollPart[] = [
        {
          label: rule.ammo ? `${rule.ammo.name[0].toUpperCase()}${rule.ammo.name.slice(1)}, a ${weaponClass} weapon` : KIND[weaponClass],
          value: CLASS_DAMAGE[weaponClass],
          source: "WW p. 21",
        },
      ];
      if (use === "melee") damageParts.push(abilityPart("Strength", opts.str, strMod));
      if (magicDamage) damageParts.push({ label: `Magic +${bonus}`, value: magicDamage, source: "Monsters & Treasure p. 31" });
      const toHit = sum(hitParts);

      if (entry.key === "bastard-sword") {
        const strDamage = use === "melee" ? strMod : 0;
        notes.push({ text: `Used two-handed: ${dice(CLASS_DAMAGE["two-handed"] + strDamage + magicDamage)} (WW p. 21).`, tone: "plain" });
      }
      if (use !== "melee" && rule.printedLong) {
        notes.push({
          text: `WW p. 21 prints long range as ${rule.printedLong}, which overlaps medium. Jay's ruling: long range is ${rule.ranges![2]}.`,
          tone: "plain",
        });
      }
      const ranges = use === "melee" ? null : (rule.ranges ?? null);
      const row: WeaponRow = {
        name: item.name,
        key: entry.key,
        size: entry.weaponClass ? SIZE_LABEL[entry.weaponClass] : null,
        use,
        damage: dice(sum(damageParts)),
        damageFrom: rule.ammo?.name ?? null,
        toHit,
        hitParts,
        damageParts,
        ranges,
        bands: ranges && ranges.map((feet, i) => ({ name: BAND_NAMES[i], feet, toHit: toHit + RANGE_TO_HIT[i] })),
        notes,
      };
      rows.push(row);
      view.rows.push(row);
    }
    weapons.push(view);
  }

  const notes: string[] = [];
  if (rows.some((r) => r.use === "melee")) {
    notes.push(
      opts.str === null
        ? "Strength isn't assigned yet, so melee rows leave it out."
        : `Melee to hit and damage include Strength ${formatModifier(strMod)} (WW p. 5).`,
    );
  }
  if (rows.some((r) => r.use !== "melee")) {
    notes.push(
      opts.dex === null
        ? "Dexterity isn't assigned yet, so thrown and missile rows leave it out."
        : `Thrown and missile to hit include Dexterity ${formatModifier(dexMod)}, not damage (WW p. 5). Medium range is -1 to hit, long -2 (WW p. 21).`,
    );
  }
  if (opts.race === "halfling") {
    notes.push("Halflings: +1 to hit with any hurled weapon (in the rows above), and a fist-sized rock hurled for 1d3 at +2 (WW p. 10).");
  }
  if (rows.length > 0) notes.push(TWO_WEAPONS_NOTE);
  return { rows, weapons, unknown, notes };
}
