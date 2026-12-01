import type { CharacterClass, Race } from "@/db/schema";
import { CATALOG, catalogItem, classAllows, kindFor, type CatalogItem, type Wielder } from "./equipment";
import { WEAPON_RULES } from "./weapons";

/**
 * A new character's one magic item.
 * - Jay's ruling starting-magic-items (17 Nov 2026): each new character starts
 *   with one magic item.
 * - Jay's ruling starting-magic-item-list (30 Nov 2026, passed on by Lars): the
 *   player picks one of six: a +1 weapon, +1 armor, a +1 shield, a random scroll
 *   (a roll on the DMG scrolls table), a treasure map, or one random roll on the
 *   DMG miscellaneous magic table. New characters start at 5,000 XP (ruling
 *   starting-xp), 3rd level for all but thieves, so they should have one.
 * - Table decision starting-magic-item-opt-out (Lars, 30 Nov 2026): a player
 *   may take no magic item instead, mostly for minions.
 *
 * Which weapon or armor is the player's choice, among what the class may use
 * (classAllows: WW p. 9, Men & Magic pp. 6-8, Jay's ruling cleric-edged-weapons).
 * An elf may use what either of its classes may. Ammunition isn't offered: it
 * has no row of its own on the WW p. 21 damage table, so it isn't "a weapon".
 *
 * A rolled pick is final, like every roll in the vault: the dice are logged
 * before the item touches the character, and only a pick that wasn't rolled
 * can be changed while the character is still in the wizard.
 *
 * Magic gear counts 0 units (campaign ruling magic-gear-encumbrance). The
 * treasure map isn't magic, and its weight isn't printed, so it stays unknown.
 */
export const STARTING_ITEM_SOURCE = "Jay's rulings starting-magic-items and starting-magic-item-list";

export type StartingChoice = "weapon" | "armor" | "shield" | "scroll" | "map" | "misc-magic" | "none";

export const STARTING_CHOICES: { key: StartingChoice; label: string; rolled: boolean }[] = [
  { key: "weapon", label: "A +1 weapon", rolled: false },
  { key: "armor", label: "+1 armor", rolled: false },
  { key: "shield", label: "A +1 shield", rolled: false },
  { key: "scroll", label: "A random scroll", rolled: true },
  { key: "map", label: "A treasure map", rolled: false },
  { key: "misc-magic", label: "A roll on the miscellaneous magic table", rolled: true },
  { key: "none", label: "No magic item", rolled: false },
];

export const isStartingChoice = (s: string): s is StartingChoice => STARTING_CHOICES.some((c) => c.key === s);
export const isRolledChoice = (c: StartingChoice) => STARTING_CHOICES.find((x) => x.key === c)!.rolled;

/**
 * The rolled picks use the DMG's tables (pp. 121-124, named in WW p. 57),
 * transcribed in dmg-tables.ts and rolled by starting-rolls.ts. A table is
 * never typed from memory: set one false again if its transcription is in doubt.
 */
export const ROLLED_CHOICES_OPEN: Record<"scroll" | "misc-magic", boolean> = { scroll: true, "misc-magic": true };
export const ROLLED_CHOICE_SHUT = "This roll opens once the DMG tables are in the vault. You can wait for it, or pick another item.";

/** Each class the character has a record for, as a wielder (an elf has two, WW p. 10). */
export function wieldersFor(c: { race: Race | null; int: number | null }, classes: CharacterClass[]): Wielder[] {
  return classes.map((cls) => ({ cls, race: c.race, int: c.int }));
}

const usable = (wielders: Wielder[], item: CatalogItem) => wielders.some((w) => classAllows(w, item).ok);

/** Weapons with a row on the WW p. 21 damage table that one of the character's classes may use, in price-list order. */
export function startingWeapons(wielders: Wielder[]): CatalogItem[] {
  return CATALOG.filter((i) => i.category === "weapon" && WEAPON_RULES[i.key] && usable(wielders, i));
}

const BODY_ARMOR = new Set(["leather-armor", "ring-mail", "chain-mail", "plate-mail"]);

/** Body armor (WW p. 17) one of the character's classes may wear. */
export function startingArmor(wielders: Wielder[]): CatalogItem[] {
  return CATALOG.filter((i) => BODY_ARMOR.has(i.key) && usable(wielders, i));
}

/** Why the character can't use a shield, or null when one of its classes may (thieves may not, WW p. 9). */
export function shieldProblem(wielders: Wielder[]): string | null {
  const shield = catalogItem("shield")!;
  if (usable(wielders, shield)) return null;
  const why = wielders.map((w) => classAllows(w, shield)).find((r) => !r.ok);
  return why && !why.ok ? why.why : "This class may not use a shield.";
}

export const TREASURE_MAP_NOTE = "Jay draws the map and decides where it leads.";

/** What goes on the gear list for a pick (an `inventory` row without the character). */
export type StartingItemRow = {
  name: string;
  kind: string;
  catalogKey: string | null;
  isMagic: boolean;
  magicBonus: number | null;
  encUnits: number | null;
  notes: string | null;
};

const plusOne = (item: CatalogItem): StartingItemRow => ({
  name: `${item.name} +1`,
  kind: kindFor(item.category),
  catalogKey: item.key,
  isMagic: true,
  magicBonus: 1,
  encUnits: item.enc,
  notes: null,
});

/**
 * Checks a pick that isn't rolled and returns the item it gives, or null for
 * no item (the opt-out). `key` is the price-list weapon or armor for those
 * picks. Returns a message on a problem.
 */
export function planStartingItem(choice: string, key: string, wielders: Wielder[]): StartingItemRow | null | string {
  if (!isStartingChoice(choice)) return "Pick one of the starting items, or no magic item.";
  if (choice === "none") return null;
  if (wielders.length === 0) return "Choose a class first, so the item fits it.";
  switch (choice) {
    case "weapon": {
      const item = startingWeapons(wielders).find((i) => i.key === key);
      if (item) return plusOne(item);
      return catalogItem(key)?.category === "weapon" ? "Your class can't use that weapon. Pick one it can." : "Pick the weapon.";
    }
    case "armor": {
      const item = startingArmor(wielders).find((i) => i.key === key);
      if (item) return plusOne(item);
      return BODY_ARMOR.has(key) ? "Your class can't wear that armor. Pick one it can." : "Pick the armor.";
    }
    case "shield":
      return shieldProblem(wielders) ?? plusOne(catalogItem("shield")!);
    case "map":
      return { name: "Treasure map", kind: "Gear", catalogKey: null, isMagic: false, magicBonus: null, encUnits: null, notes: TREASURE_MAP_NOTE };
    case "scroll":
    case "misc-magic":
      // Rolled in the server action (starting-rolls.ts), never planned from the form.
      return ROLLED_CHOICES_OPEN[choice] ? "That pick is rolled." : ROLLED_CHOICE_SHUT;
  }
}

/** Why the pick can't change now, or null. A rolled pick is final; Jay can still change the gear by hand. */
export function changeProblem(current: { choice: string | null; rollId: string | null }): string | null {
  if (current.rollId) return "This character's magic item was rolled, and a roll is final. Jay can change the gear on the sheet.";
  return null;
}
