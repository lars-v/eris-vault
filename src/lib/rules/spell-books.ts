import type { CharacterClass, Race } from "@/db/schema";
import { castsSpells, spellSlots, type SpellClass } from "./spells";

/**
 * Spellbooks and prayer scrolls bought for each new level of spells.
 *
 * - WW p. 25 ("Spellbooks for Magic-users and Clerics"): "First level
 *   magic-users are assumed to have a spellbook which contains all available
 *   1st level spells." A 1st-level cleric with Wis 15+ gains "a limited prayer
 *   scroll". "Upon attaining the second level of experience, a cleric will
 *   receive from his church a complete prayer scroll containing all 1st level
 *   cleric spells in exchange for an appropriate offering of money or
 *   treasure." "As higher levels of spell-use become available to magic-users
 *   and clerics they may obtain the necessary books or scrolls by purchasing
 *   them according to the table below. Magic-users can usually purchase tomes
 *   from a higher level magic-user, while clerics may acquire the necessary
 *   scrolls in exchange for an offering of the listed amount to their church
 *   or temple."
 * - WW p. 25, Cost of Spellbooks & Prayer Scrolls: SPELL_BOOK_COST_GP.
 * - Jay's ruling spell-book-costs (28 Dec 2026): the vault reminds the player
 *   what a new level of spells costs. Each spellbook weighs one unit; prayer
 *   scrolls weigh nothing.
 *
 * Open (pending rulings, the vault reminds but decides nothing):
 * - spell-book-before-casting: whether spells of a level wait for its book.
 *   Until then preparing spells doesn't depend on books, as the table
 *   decisions cleric-all-spells and magic-user-spellbook have it.
 * - elf-spell-books: an elf "need not carry a tome" (WW p. 10), so the vault
 *   asks nothing of elves for now.
 * - starting-spell-books: levels reached with the 5,000 starting XP (ruling
 *   starting-xp) or before the ruling are listed as owed like any other.
 */
export const SPELL_BOOK_SOURCE = "Woundwort's Warren p. 25";
export const SPELL_BOOK_RULING = "spell-book-costs";

/** Cost in gold pieces of the book or scroll for 1st to 6th level spells (WW p. 25). */
export const SPELL_BOOK_COST_GP = [2_000, 4_000, 8_000, 16_000, 32_000, 64_000] as const;

/** The cost of a spell level's book or scroll, or null past 6th, where WW p. 25 prints none. */
export function spellBookCost(spellLevel: number): number | null {
  return SPELL_BOOK_COST_GP[spellLevel - 1] ?? null;
}

/** Jay's ruling spell-book-costs: a spellbook weighs one unit, a prayer scroll nothing. */
export const SPELL_BOOK_UNITS: Record<SpellClass, number> = { "magic-user": 1, cleric: 0 };

/** "Spellbook" for a magic-user, "Prayer scroll" for a cleric (WW p. 25). */
export function bookWord(cls: SpellClass): string {
  return cls === "magic-user" ? "Spellbook" : "Prayer scroll";
}

const ORD = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th"];

/** The name the book or scroll takes in the gear list. */
export function spellBookName(cls: SpellClass, spellLevel: number): string {
  return `${bookWord(cls)} (${ORD[spellLevel - 1]} level spells)`;
}

/** Who sells it, as WW p. 25 puts it. */
export function spellBookSeller(cls: SpellClass): string {
  return cls === "magic-user"
    ? "Magic-users can usually buy tomes from a higher level magic-user (WW p. 25)."
    : "Clerics get prayer scrolls for an offering of the listed amount to their church or temple (WW p. 25).";
}

/**
 * The spell levels whose book or scroll the character has to buy at this
 * level (WW p. 25): every level the class has spells of, less what the book
 * gives for nothing. A magic-user has the 1st-level book from the start. A
 * cleric's limited 1st-level scroll (Wis 15+) is given; the complete 1st-level
 * scroll is bought on reaching 2nd level. Empty for an elf (pending
 * elf-spell-books) and for classes without spells.
 */
export function spellBookLevels(race: Race | null, cls: CharacterClass, level: number, wis: number | null): number[] {
  if (!castsSpells(cls) || race === "elf") return [];
  const free = cls === "magic-user" || level === 1 ? 1 : 0;
  return spellSlots(cls, level, wis)
    .map((n, i) => (n > 0 ? i + 1 : 0))
    .filter((l) => l > free);
}

export type SpellBookLine = {
  spellLevel: number;
  name: string;
  /** Null past 6th level, where WW p. 25 prints no cost. */
  costGp: number | null;
  owned: boolean;
};

export type SpellBookState = {
  lines: SpellBookLine[];
  /** The lines not yet in the gear. */
  owed: SpellBookLine[];
  /** Gold owed for them; the books past 6th level have no price to add. */
  owedGp: number;
};

/** Which books or scrolls the character has and which are owed, from the spell levels in the gear list. */
export function spellBookState(
  race: Race | null,
  cls: CharacterClass,
  level: number,
  wis: number | null,
  ownedLevels: Iterable<number | null>,
): SpellBookState {
  if (!castsSpells(cls)) return { lines: [], owed: [], owedGp: 0 };
  const owned = new Set(ownedLevels);
  const lines = spellBookLevels(race, cls, level, wis).map((spellLevel) => ({
    spellLevel,
    name: spellBookName(cls, spellLevel),
    costGp: spellBookCost(spellLevel),
    owned: owned.has(spellLevel),
  }));
  const owed = lines.filter((l) => !l.owned);
  return { lines, owed, owedGp: owed.reduce((sum, l) => sum + (l.costGp ?? 0), 0) };
}

/** The spell levels a character newly needs a book for between two levels, for the level-up box. */
export function newSpellBookLevels(race: Race | null, cls: CharacterClass, from: number, to: number, wis: number | null): number[] {
  const had = new Set(spellBookLevels(race, cls, from, wis));
  return spellBookLevels(race, cls, to, wis).filter((l) => !had.has(l));
}

/**
 * The next book or scroll the class will need, and at which character level,
 * looking no further than `top` (the vault stops at 10th, pending
 * past-tenth-level). Null when there is none to come.
 */
export function nextSpellBook(
  race: Race | null,
  cls: CharacterClass,
  level: number,
  wis: number | null,
  top: number,
): { atLevel: number; spellLevel: number; costGp: number | null } | null {
  for (let at = level + 1; at <= top; at++) {
    const [spellLevel] = newSpellBookLevels(race, cls, at - 1, at, wis);
    if (spellLevel) return { atLevel: at, spellLevel, costGp: spellBookCost(spellLevel) };
  }
  return null;
}

/**
 * Checks buying a book or scroll: the level must be one the character has
 * spells of and no book for yet, and the gold must cover it unless Jay gives
 * it (a book found, or a cleric's offering made in treasure). Returns the cost
 * taken from the gold, or the problem.
 */
export function checkBuySpellBook(
  state: SpellBookState,
  spellLevel: number,
  gp: number,
  free: boolean,
): { line: SpellBookLine; costGp: number } | string {
  const line = state.lines.find((l) => l.spellLevel === spellLevel);
  if (!line) return "This character has no spells of that level to need a book for.";
  if (line.owned) return `${line.name} is already in the gear.`;
  if (free) return { line, costGp: 0 };
  if (line.costGp === null) return "WW p. 25 prints no cost past 6th level spells. Ask Jay.";
  if (gp < line.costGp) {
    return `${line.name} costs ${line.costGp.toLocaleString("en-US")} gp and the character has ${gp.toLocaleString("en-US")} gp. Change coins first, or ask Jay if it was paid in treasure.`;
  }
  return { line, costGp: line.costGp };
}
