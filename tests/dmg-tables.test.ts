import { describe, expect, it } from "vitest";
import { coverageProblems, JAY_SETS, MISC_MAGIC, rowFor, SCROLLS, VARIANTS, type VariantRoll } from "@/lib/rules/dmg-tables";
import { spellsFor } from "@/lib/rules/spells";
import { rollMiscMagic, rollScroll, type Rng } from "@/lib/rules/starting-rolls";

/** Dice that come up as scripted, checking each face fits the die asked for. */
function script(...faces: number[]): Rng & { left: () => number } {
  const rng = ((sides: number) => {
    const f = faces.shift();
    if (f === undefined) throw new Error(`ran out of scripted dice (asked for d${sides})`);
    if (f < 1 || f > sides) throw new Error(`scripted ${f} doesn't fit d${sides}`);
    return f;
  }) as Rng & { left: () => number };
  rng.left = () => faces.length;
  return rng;
}
const table = (key: string) => MISC_MAGIC.find((t) => t.key === key)!;

describe("DMG tables as printed (pp. 121-124)", () => {
  it("cover 01-00 exactly once", () => {
    expect(coverageProblems(SCROLLS)).toEqual([]);
    for (const t of MISC_MAGIC) expect(coverageProblems(t.rows), t.key).toEqual([]);
  });

  it("match the page on spot checks", () => {
    expect(rowFor(SCROLLS, 17)).toMatchObject({ kind: "spells", count: 1, mu: { sides: 8, plus: 1 }, cleric: { sides: 6, plus: 1 } });
    expect(rowFor(SCROLLS, 60)).toMatchObject({ count: 7, mu: { sides: 6, plus: 3 }, cleric: { sides: 4, plus: 3 } });
    expect(rowFor(SCROLLS, 71)).toMatchObject({ kind: "protection", against: "Lycanthropes" });
    expect(rowFor(SCROLLS, 100)).toMatchObject({ kind: "curse" });
    expect(rowFor(table("E.1").rows, 17).name).toBe("Artifact or Relic");
    expect(rowFor(table("E.1").rows, 70).name).toBe("Bracers of Defense");
    expect(rowFor(table("E.2").rows, 100).name).toBe("Eyes of Petrification");
    expect(rowFor(table("E.3").rows, 72).name).toBe("Ioun Stones");
    expect(rowFor(table("E.4").rows, 90).name).toBe("Quaal's Feather Token");
    expect(rowFor(table("E.5").rows, 48)).toMatchObject({ name: "Sphere of Annihilation", only: ["M"] });
    expect(rowFor(table("Special").rows, 100).name).toBe("Wand of Orcus");
  });
});

describe("rollScroll (DMG p. 121; spells by Monsters & Treasure p. 32 from WW pp. 28-29)", () => {
  it("rolls a cleric scroll: type, druid check, a level per spell, then each spell", () => {
    // 25: 2 spells, 1-8 or 1-6*. 80: clerical. 50: not druidical. Levels 3 and 6.
    const third = spellsFor("cleric", 3);
    const sixth = spellsFor("cleric", 6);
    const rng = script(25, 80, 50, 3, 6, 2, 1);
    const { item, roll } = rollScroll(rng);
    expect(rng.left()).toBe(0);
    expect(item).toMatchObject({ name: "Scroll of 2 cleric spells", kind: "Scroll", isMagic: true });
    expect(item.notes).toContain(`${third[1].name} (3rd), ${sixth[0].name} (6th).`);
    expect(roll.dice).toEqual([[25], [80], [50], [3], [6], [2], [1]]);
    expect(roll.formula).toContain(`d${third.length} 2, ${third[1].name}`);
  });

  it("uses the asterisked cleric range where one is printed", () => {
    // 17: 1 spell, 2-9 (d8 + 1) or 2-7* (d6 + 1). A d6 for a cleric: a 6 is 7th level.
    const seventh = spellsFor("cleric", 7);
    const { item, roll } = rollScroll(script(17, 71, 26, 6, 1));
    expect(roll.totals[3]).toBe(7);
    expect(item.notes).toContain(`${seventh[0].name} (7th)`);
  });

  it("leaves druid and illusionist spells for Jay, with their levels", () => {
    const druid = rollScroll(script(5, 90, 25, 2));
    expect(druid.item.name).toBe("Scroll of 1 druid spell");
    expect(druid.item.notes).toContain("Jay names the druid spells (2nd level)");
    const illusionist = rollScroll(script(20, 70, 10, 4, 1));
    expect(illusionist.item.name).toBe("Scroll of 2 illusionist spells");
    expect(illusionist.item.notes).toContain("(4th, 1st level)");
  });

  it("leaves a level the list doesn't have for Jay: a cleric scroll of 7 spells can roll 8th", () => {
    // 56: 7 spells, 1-8, no cleric range printed.
    const rng = script(56, 75, 80, 8, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1);
    const { item } = rollScroll(rng);
    expect(rng.left()).toBe(0);
    expect(item.notes).toContain("Jay names the 8th-level spell: the cleric list stops at 7th level.");
  });

  it("names protection and cursed scrolls with one die", () => {
    expect(rollScroll(script(71)).item.name).toBe("Scroll of protection from lycanthropes");
    const cursed = rollScroll(script(99));
    expect(cursed.item.name).toBe("Cursed scroll");
    expect(cursed.roll.dice).toEqual([[99]]);
  });

  it("never fails with real dice", () => {
    for (let i = 0; i < 500; i++) expect(rollScroll().item.name).toMatch(/^(Scroll of|Cursed scroll)/);
  });
});

describe("rollMiscMagic (DMG pp. 121-124)", () => {
  it("picks one of the five tables, then rolls on it", () => {
    const { item, roll } = rollMiscMagic(script(4, 18));
    expect(item).toMatchObject({ name: "Mirror of Life Trapping", kind: "Magic item", isMagic: true });
    expect(item.notes).toBe("DMG p. 123, table III.E.4. Usable by magic-users only. Jay sets its compartments (DMG p. 150).");
    expect(roll.dice).toEqual([[4], [18]]);
  });

  it("names every class an item is marked for, in the campaign's words", () => {
    expect(rollMiscMagic(script(3, 21)).item.notes).toContain("Usable by clerics, fighting-men and thieves only.");
  });

  it("sends E.1's 17 on to the Special table", () => {
    const { item, roll } = rollMiscMagic(script(1, 17, 100));
    expect(item).toMatchObject({ name: "Wand of Orcus", kind: "Artifact" });
    expect(roll.dice).toEqual([[1], [17], [100]]);
  });

  it("never fails with real dice", () => {
    for (let i = 0; i < 500; i++) expect(rollMiscMagic().item.name.length).toBeGreaterThan(0);
  });
});

describe("item variants from the descriptions (DMG pp. 137-155)", () => {
  const names = new Set(MISC_MAGIC.flatMap((t) => t.rows.map((r) => r.name)));
  const each = (vr: VariantRoll, at: string, out: [string, VariantRoll][]) => {
    out.push([at, vr]);
    for (const [k, next] of Object.entries(vr.then ?? {})) each(next, `${at} > ${k}`, out);
    return out;
  };

  it("name only items on the tables, and none twice", () => {
    for (const k of [...Object.keys(VARIANTS), ...Object.keys(JAY_SETS)]) expect(names.has(k), k).toBe(true);
    for (const k of Object.keys(VARIANTS)) expect(JAY_SETS[k], k).toBeUndefined();
  });

  it("cover every face of their die exactly once, and lead on only from a result they have", () => {
    for (const [item, variant] of Object.entries(VARIANTS)) {
      for (const top of variant.rolls) {
        for (const [at, vr] of each(top, item, [])) {
          const plus = vr.plus ?? 0;
          const shifted = vr.rows.map((r) => ({ lo: r.lo - plus, hi: r.hi - plus }));
          // Scale to 1-100 only to reuse the check: a d20 table must end at 20, not 100.
          expect(shifted[0].lo, at).toBe(1);
          expect(shifted.at(-1)!.hi, at).toBe(vr.sides);
          expect(coverageProblems([...shifted, { lo: vr.sides + 1, hi: 100 }].filter((r) => r.lo <= 100)), at).toEqual([]);
          for (const k of Object.keys(vr.then ?? {})) expect(vr.rows.some((r) => r.tag === k), `${at} > ${k}`).toBe(true);
        }
      }
    }
  });

  it("rolls Bracers of Defense's armor class into the name", () => {
    const { item, roll } = rollMiscMagic(script(1, 60, 51));
    expect(item.name).toBe("Bracers of Defense (AC 4)");
    expect(roll.dice).toEqual([[1], [60], [51]]);
  });

  it("follows a result on to its own table: the marble elephant", () => {
    const { item, roll } = rollMiscMagic(script(3, 1, 45, 92));
    expect(item.name).toBe("Figurine of Wondrous Power (marble elephant, Prehistoric (Mammoth))");
    expect(roll.formula).toContain("elephant (p. 145): Prehistoric (Mammoth)");
  });

  it("rolls a Pearl of Power's 00 as two spells of 1st to 6th, then the 1 in 20 curse", () => {
    const { item } = rollMiscMagic(script(4, 45, 100, 3, 5, 1));
    expect(item.name).toBe("Pearl of Power (2 spells, 3rd, 5th, cursed)");
    expect(item.notes).toContain("Recalls 2 spells of 1st to 6th level; of opposite effect");
  });

  it("adds a d4 + 1 roll's plus: the Beaker of Plentiful Potions, with Jay naming the potions", () => {
    const { item, roll } = rollMiscMagic(script(1, 30, 4));
    expect(item.name).toBe("Beaker of Plentiful Potions (5 potions)");
    expect(roll.totals.at(-1)).toBe(5);
    expect(item.notes).toContain("Jay sets what each potion is");
  });

  it("names the page for Jay where the book gives no die", () => {
    expect(rollMiscMagic(script(3, 72)).item.notes).toBe(
      "DMG p. 123, table III.E.3. Jay sets how many stones there are and what each does (DMG p. 147).",
    );
  });
});
