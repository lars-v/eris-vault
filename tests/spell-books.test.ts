import { describe, expect, it } from "vitest";
import {
  checkBuySpellBook,
  nextSpellBook,
  SPELL_BOOK_COST_GP,
  SPELL_BOOK_UNITS,
  spellBookCost,
  spellBookLevels,
  spellBookState,
} from "@/lib/rules/spell-books";

describe("Cost of Spellbooks & Prayer Scrolls (WW p. 25)", () => {
  it("doubles from 2,000 gp for 1st level spells to 64,000 for 6th", () => {
    expect(SPELL_BOOK_COST_GP).toEqual([2000, 4000, 8000, 16000, 32000, 64000]);
    expect(spellBookCost(3)).toBe(8000);
    // Nothing printed past 6th.
    expect(spellBookCost(7)).toBeNull();
  });
  it("a spellbook weighs one unit, a prayer scroll nothing (Jay's ruling spell-book-costs)", () => {
    expect(SPELL_BOOK_UNITS).toEqual({ "magic-user": 1, cleric: 0 });
  });
});

describe("which books a caster buys", () => {
  it("a magic-user has the 1st-level book and buys the rest as they come", () => {
    expect(spellBookLevels("human", "magic-user", 1, 10)).toEqual([]);
    expect(spellBookLevels("human", "magic-user", 2, 10)).toEqual([]);
    expect(spellBookLevels("human", "magic-user", 3, 10)).toEqual([2]);
    expect(spellBookLevels("human", "magic-user", 5, 10)).toEqual([2, 3]);
    expect(spellBookLevels("human", "magic-user", 10, 10)).toEqual([2, 3, 4, 5]);
  });
  it("a cleric buys the complete 1st-level scroll at 2nd level; the limited one at 1st is given", () => {
    expect(spellBookLevels("human", "cleric", 1, 16)).toEqual([]);
    expect(spellBookLevels("human", "cleric", 2, 10)).toEqual([1]);
    expect(spellBookLevels("human", "cleric", 4, 10)).toEqual([1, 2]);
    expect(spellBookLevels("dwarf", "cleric", 7, 10)).toEqual([1, 2, 3, 4, 5]);
  });
  it("asks nothing of elves (pending elf-spell-books) or of classes without spells", () => {
    expect(spellBookLevels("elf", "magic-user", 5, 10)).toEqual([]);
    expect(spellBookLevels("human", "thief", 5, 10)).toEqual([]);
  });
  it("counts books in the gear as owned", () => {
    const s = spellBookState("human", "magic-user", 5, 10, [null, 2, null]);
    expect(s.lines.map((l) => [l.spellLevel, l.owned])).toEqual([[2, true], [3, false]]);
    expect(s.owed.map((l) => l.name)).toEqual(["Spellbook (3rd level spells)"]);
    expect(s.owedGp).toBe(8000);
    expect(spellBookState("human", "cleric", 4, 10, []).owedGp).toBe(6000);
  });
  it("names the next book and the level it comes at", () => {
    expect(nextSpellBook("human", "magic-user", 1, 10, 10)).toEqual({ atLevel: 3, spellLevel: 2, costGp: 4000 });
    expect(nextSpellBook("human", "cleric", 1, 10, 10)).toEqual({ atLevel: 2, spellLevel: 1, costGp: 2000 });
    expect(nextSpellBook("human", "magic-user", 8, 10, 10)).toEqual({ atLevel: 9, spellLevel: 5, costGp: 32000 });
    expect(nextSpellBook("human", "magic-user", 9, 10, 10)).toBeNull();
  });
});

describe("buying one", () => {
  const state = spellBookState("human", "magic-user", 5, 10, [2]);
  it("takes the cost from the gold", () => {
    expect(checkBuySpellBook(state, 3, 9000, false)).toMatchObject({ costGp: 8000, line: { name: "Spellbook (3rd level spells)" } });
  });
  it("refuses without the gold, a book already owned, or a level not reached", () => {
    expect(checkBuySpellBook(state, 3, 7999, false)).toMatch(/costs 8,000 gp and the character has 7,999 gp/);
    expect(checkBuySpellBook(state, 2, 9000, false)).toMatch(/already in the gear/);
    expect(checkBuySpellBook(state, 4, 99999, false)).toMatch(/no spells of that level/);
    expect(checkBuySpellBook(state, 1, 99999, false)).toMatch(/no spells of that level/);
  });
  it("costs nothing when Jay adds it without payment", () => {
    expect(checkBuySpellBook(state, 3, 0, true)).toMatchObject({ costGp: 0 });
  });
});
