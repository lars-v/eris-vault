import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SPELL_GENERAL, SPELL_TEXT_KEYS, spellText, type Passage } from "@/lib/rules/spell-text";
import { SPELLS } from "@/lib/rules/spells";

const seed = readFileSync(new URL("../scripts/migrate.mjs", import.meta.url), "utf8");
const pending = new Set([...seed.matchAll(/^\s*\["([a-z0-9-]+)",.*"pending"\],?$/gm)].map((m) => m[1]));

const all = SPELLS.map((s) => spellText(s.key)!);
const passages = (): Passage[] => [SPELL_GENERAL, ...all.flatMap((t) => [t.text, ...t.notes, ...t.refs])];
const words = (p: Passage) => p.blocks.flatMap((b) => (typeof b === "string" ? [b] : [...b.head, ...b.rows.flat()]));
const first = (key: string) => spellText(key)!.text.blocks[0] as string;

describe("spell text (Woundwort's Warren pp. 25, 28-54)", () => {
  it("covers every spell on the house lists, and nothing else", () => {
    expect(all.every(Boolean)).toBe(true);
    expect(SPELL_TEXT_KEYS).toHaveLength(171);
    expect(new Set(SPELL_TEXT_KEYS)).toEqual(new Set(SPELLS.map((s) => s.key)));
    expect(spellText("mu:no-such-spell")).toBeNull();
  });

  it("each spell's text is on the pages WW gives its class and source", () => {
    for (const t of all) {
      const page = Number(t.text.page);
      const [lo, hi] =
        t.spell.cls === "magic-user" ? (t.spell.greyhawk ? [45, 51] : [30, 39]) : t.spell.greyhawk ? [52, 54] : [40, 44];
      expect(page, t.spell.key).toBeGreaterThanOrEqual(lo);
      expect(page, t.spell.key).toBeLessThanOrEqual(hi);
    }
  });

  it("each heading is the spell's name, but for the list's shorter or corrected names", () => {
    const differs = all.filter((t) => t.text.title.toLowerCase() !== t.spell.name.toLowerCase()).map((t) => `${t.spell.name} = ${t.text.title}`);
    expect(differs.sort()).toEqual(
      [
        "Darkness, 5' r. = Darkness, 5' Radius",
        "Delayed Blast Fireball = Delayed Blast Fire Ball",
        "Power Word Blind = Power Word-Blind",
        "Power Word Kill = Power Word-Kill",
        "Power Word Stun = Power Word-Stun",
        "Protection/Chaos 10' r. = Protection from Chaos, 10' radius",
        "Protection/Chaos, 10' r. = Protection from Chaos, 10' radius",
        "Protection/Normal Missiles = Protection from Normal Missiles",
        "Ventriloquism = Ventriliquism",
      ].sort(),
    );
  });

  it("no passage is empty or uses curly quotes, em dashes or en dashes", () => {
    for (const p of passages()) {
      expect(p.blocks.length).toBeGreaterThan(0);
      for (const w of words(p)) {
        if (w === "") continue; // an empty cell in Monster Summoning VII's grid
        expect(w).not.toMatch(/[–—‘’“”„‰]/);
      }
      for (const b of p.blocks) if (typeof b === "string") expect(b.trim()).not.toBe("");
    }
  });

  it("keeps the book's slips as printed", () => {
    expect(first("mu:light")).toContain("6 + the number of levels o the user");
    expect(first("cl:astral-spell")).toContain("There is a 30% 15%chance that the spell will fail");
    expect(first("mu:dispel-magic")).toContain("The success of a Dispell Magic spell");
  });

  it("gives every spell the earlier edition left to other books its own text", () => {
    expect(first("mu:floating-disc")).toMatch(/^This spell creates an invisible magical platform/);
    expect(first("mu:magic-missile")).toContain("does 2-7 (1d6+1) points of damage");
    expect(first("mu:mirror-image")).toContain("2-5 (1d4+1) additional images");
    expect(first("cl:silence-15-radius")).toMatch(/^This spell will make a 30' diameter area totally silent/);
    expect(first("cl:speak-with-the-dead")).toMatch(/^A spell which allows the user to converse with a dead body/);
    expect(first("cl:create-food-and-drink")).toBe(
      "A spell with which the Cleric creates sustenance and drinkable water sufficient for a party of a dozen men and horses for one game day. The quantity doubles for every level above the 8th the Cleric has attained.",
    );
  });

  it("is the house text where it differs from Men & Magic", () => {
    expect(first("mu:hold-portal")).toContain("Roll two dice to determine the duration of the spell in rounds.");
    expect(first("mu:sleep")).toContain("The caster may specify the target(s) of this spell");
    expect(first("cl:light")).toContain("12 + the number of levels o the user");
  });

  it("the extended casting time (WW p. 25) shows on the five spells WW names", () => {
    const extended = all.filter((t) => t.notes.some((p) => p.title === "Casting Times")).map((t) => t.spell.key);
    expect(extended.sort()).toEqual(["cl:bless", "cl:commune", "cl:cure-light-wounds", "cl:cure-serious-wounds", "mu:contact-higher-plane"]);
  });

  it("the 7th-level note (WW p. 47) shows on the magic-user's 7th-level spells", () => {
    const seventh = all.filter((t) => t.notes.some((p) => p.page === "47")).map((t) => t.spell.key);
    expect(seventh).toHaveLength(9);
    expect(seventh.every((k) => k.startsWith("mu:") && spellText(k)!.spell.level === 7)).toBe(true);
    expect(seventh).not.toContain("mu:extension-iii");
  });

  it("Greyhawk spells carry the list's footnote and wait on Jay's ruling", () => {
    for (const t of all) {
      const marked = t.notes.some((p) => (p.blocks[0] as string).startsWith("*: Spells optionally available"));
      expect(marked, t.spell.key).toBe(t.spell.greyhawk);
      expect(t.rulings.includes("greyhawk-spells"), t.spell.key).toBe(t.spell.greyhawk);
    }
    expect(spellText("mu:shield")!.notes.map((p) => p.page)).toEqual(["28"]);
    expect(spellText("cl:prayer")!.notes.map((p) => p.page)).toEqual(["29"]);
  });

  it("underlined cleric spells carry the chaotic-cleric footnote (WW p. 29)", () => {
    const underlined = all.filter((t) => t.notes.some((p) => (p.blocks[0] as string).startsWith("Underlined:"))).map((t) => t.spell.key);
    expect(underlined.sort()).toEqual(
      [
        "cl:bless",
        "cl:continual-light",
        "cl:cure-disease",
        "cl:cure-light-wounds",
        "cl:cure-serious-wounds",
        "cl:dispel-chaos",
        "cl:light",
        "cl:purify-food-and-drink",
        "cl:raise-dead",
        "cl:raise-dead-fully",
        "cl:restoration",
      ].sort(),
    );
  });

  it("Extension III also waits on the ruling about its level", () => {
    expect(spellText("mu:extension-iii")!.rulings).toEqual(["greyhawk-spells", "extension-iii-level"]);
  });

  it("every ruling it points to is pending in the seed", () => {
    const keys = new Set(all.flatMap((t) => t.rulings));
    expect([...keys].sort()).toEqual(["extension-iii-level", "greyhawk-spells"]);
    for (const k of keys) expect(pending.has(k)).toBe(true);
  });

  it("text a spell is built on comes along, named for its class when that differs", () => {
    expect(spellText("mu:lightning-bolt")!.refs.map((p) => p.title)).toEqual(["Fireball"]);
    expect(spellText("mu:clairaudience")!.refs.map((p) => p.title)).toEqual(["Clairvoyance", "ESP"]);
    expect(spellText("mu:monster-summoning-vii")!.refs.map((p) => p.title)).toEqual(["Monster Summoning VI"]);
    expect(spellText("cl:quest")!.refs.map((p) => p.title)).toEqual(["Geas (magic-user spell)"]);
    expect(spellText("cl:raise-dead-fully")!.refs.map((p) => p.title)).toEqual(["Raise Dead"]);
  });

  it("keeps the tables as printed", () => {
    const chp = spellText("mu:contact-higher-plane")!.text.blocks[1];
    if (typeof chp === "string") throw new Error("expected a table");
    expect(chp.head).toEqual(["Plane", "# of Questions", "Chance of Knowing", "Veracity", "Insanity"]);
    expect(chp.rows).toHaveLength(10);
    expect(chp.rows[0]).toEqual(["3rd", "3", "25%", "30%", "Nil"]);
    expect(chp.rows[9]).toEqual(["12th", "12", "95%", "100%", "90%"]);

    const wall = spellText("mu:prismatic-wall")!.text.blocks[1];
    if (typeof wall === "string") throw new Error("expected a table");
    expect(wall.rows.map((r) => r[0])).toEqual(["Red 1", "Orange 2", "Yellow 3", "Green 4", "Blue 5", "Indigo 6", "Violet 7"]);

    const symbol = spellText("cl:symbol")!.text.blocks[1];
    if (typeof symbol === "string") throw new Error("expected a table");
    expect(symbol.head).toEqual(["Symbol of", "Affect"]);
    expect(symbol.rows.map((r) => r[0]).slice(-2)).toEqual(["Insanity (CHAOTIC)", "Death (CHAOTIC)"]);
  });
});
