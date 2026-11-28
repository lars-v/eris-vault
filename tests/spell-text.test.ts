import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SPELL_GENERAL, SPELL_TEXT_KEYS, spellText, type Passage } from "@/lib/rules/spell-text";
import { SPELLS } from "@/lib/rules/spells";

const seed = readFileSync(new URL("../scripts/migrate.mjs", import.meta.url), "utf8");
const pending = new Set([...seed.matchAll(/^\s*\["([a-z0-9-]+)",.*"pending"\],?$/gm)].map((m) => m[1]));

const all = SPELLS.map((s) => spellText(s.key)!);
const passages = (): Passage[] => [SPELL_GENERAL, ...all.flatMap((t) => [...t.own, ...t.refs])];
const words = (p: Passage) => p.blocks.flatMap((b) => (typeof b === "string" ? [b] : [...b.head, ...b.rows.flat()]));

describe("spell text (Men & Magic pp. 23-34, WW pp. 23-31)", () => {
  it("covers every spell on the house lists, and nothing else", () => {
    expect(all.every(Boolean)).toBe(true);
    expect(new Set(SPELL_TEXT_KEYS)).toEqual(new Set(SPELLS.map((s) => s.key)));
    expect(spellText("mu:no-such-spell")).toBeNull();
  });

  it("every spell shows some text or waits on a ruling", () => {
    for (const t of all) expect(t.own.length > 0 || t.ruling !== null).toBe(true);
  });

  it("a spell WW sends to a book the vault lacks names it and waits on Jay", () => {
    const sent = all.filter((t) => t.missing.length > 0).map((t) => t.spell.key);
    expect(sent.sort()).toEqual(["cl:silence-15-radius", "mu:floating-disc", "mu:magic-missile", "mu:mirror-image"]);
    for (const t of all.filter((x) => x.missing.length > 0)) expect(t.ruling).toBe("spell-text-missing");
  });

  it("every ruling it points to is pending in the seed", () => {
    const keys = new Set(all.map((t) => t.ruling).filter((k): k is string => k !== null));
    expect([...keys].sort()).toEqual(["create-food-and-drink", "spell-text-missing"]);
    for (const k of keys) expect(pending.has(k)).toBe(true);
  });

  it("no passage is empty or uses curly quotes, em dashes or en dashes", () => {
    for (const p of passages()) {
      expect(p.blocks.length).toBeGreaterThan(0);
      for (const w of words(p)) {
        expect(w.trim()).not.toBe("");
        expect(w).not.toMatch(/[–—‘’“”]/);
      }
    }
  });

  it("pages are where the books print them", () => {
    for (const p of passages()) {
      const [from, to = from] = p.page.split("-").map(Number);
      const range = { "Men & Magic": [23, 34], "Woundwort's Warren": [23, 31], "Monsters & Treasure": [35, 35] }[p.book];
      expect(from).toBeGreaterThanOrEqual(range[0]);
      expect(to).toBeLessThanOrEqual(range[1]);
      expect(to).toBeGreaterThanOrEqual(from);
    }
  });

  it("shows Men & Magic first, then the WW note (WW p. 23: WW wins where they differ)", () => {
    const sleep = spellText("mu:sleep")!;
    expect(sleep.own.map((p) => [p.book, p.page])).toEqual([
      ["Men & Magic", "23"],
      ["Woundwort's Warren", "25"],
    ]);
    expect(sleep.own[0].blocks[0]).toMatch(/^A Sleep spell affects from 2-16 1st-level types/);
    expect(sleep.own[1].blocks[0]).toMatch(/^The caster may specify the target\(s\)/);
  });

  it("a house name shows the Men & Magic entry it stands for, under that entry's printed name", () => {
    expect(spellText("mu:protection-from-chaos")!.own[0].title).toBe("Protection from Evil");
    expect(spellText("mu:fireball")!.own[0].title).toBe("Fire Ball");
    expect(spellText("mu:plant-growth")!.own[0].title).toBe("Growth of Plants");
    expect(spellText("mu:reincarnate")!.own[0].title).toBe("Reincarnation");
    expect(spellText("cl:sticks-to-snakes")!.own[0].title).toBe("Turn Sticks to Snakes");
  });

  it("a cleric spell 'the same as that for Magic-Users' also shows the magic-user text", () => {
    const light = spellText("cl:light")!;
    expect(light.own.map((p) => `${p.book} ${p.page} ${p.title}`)).toEqual([
      "Men & Magic 31 Light",
      "Men & Magic 23 Light",
      "Woundwort's Warren 30 Light",
    ]);
    expect(light.own[0].blocks[0]).toBe("This spell is the same as that for Magic-Users, except that it has a basic duration of 12 turns.");
  });

  it("text a spell points to comes along as a reference", () => {
    expect(spellText("mu:lightning-bolt")!.refs.map((p) => p.title)).toEqual(["Fire Ball"]);
    expect(spellText("mu:clairaudience")!.refs.map((p) => p.title)).toEqual(["Clairvoyance", "ESP"]);
    expect(spellText("mu:web")!.refs.map((p) => `${p.book} ${p.page}`)).toEqual(["Monsters & Treasure 35"]);
  });

  it("the extended casting time (WW p. 23) shows on the five spells WW names", () => {
    const extended = all.filter((t) => t.own.some((p) => p.title === "Casting Times")).map((t) => t.spell.key);
    expect(extended.sort()).toEqual(["cl:bless", "cl:commune", "cl:cure-light-wounds", "cl:cure-serious-wounds", "mu:contact-higher-plane"]);
  });

  it("keeps Contact Higher Plane's table as printed (Men & Magic p. 29)", () => {
    const table = spellText("mu:contact-higher-plane")!.own[0].blocks[1];
    expect(table).toEqual(expect.objectContaining({ head: ["Plane", "# of Questions", "Chance of Knowing", "Veracity", "Insanity"] }));
    if (typeof table === "string") throw new Error("expected a table");
    expect(table.rows).toHaveLength(10);
    expect(table.rows[0]).toEqual(["3rd", "3", "25%", "30%", "nil"]);
    expect(table.rows[9]).toEqual(["12th", "12", "95%", "100%", "90%"]);
  });

  it("Speak with the Dead has no text in any campaign book the vault has", () => {
    const t = spellText("cl:speak-with-the-dead")!;
    expect(t.own).toEqual([]);
    expect(t.ruling).toBe("spell-text-missing");
  });

  it("Create Food and Drink shows both Men & Magic entries until Jay rules", () => {
    const t = spellText("cl:create-food-and-drink")!;
    expect(t.own.map((p) => p.title)).toEqual(["Create Food", "Create Water"]);
    expect(t.ruling).toBe("create-food-and-drink");
  });
});
