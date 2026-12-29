import { describe, expect, it } from "vitest";
import { parseTab, phoneBar, sheetTabs, type SheetTabFacts } from "@/lib/sheet-tabs";

const facts = (extra: Partial<SheetTabFacts> = {}): SheetTabFacts => ({
  spells: false,
  levels: true,
  levelUp: false,
  booksOwed: 0,
  scrolls: false,
  notes: true,
  minions: false,
  gm: false,
  items: 13,
  flags: 0,
  ...extra,
});

const ids = (f: SheetTabFacts) => sheetTabs(f).map((t) => t.id);

describe("sheet tabs", () => {
  it("a player's thief has play, gear, levels, notes and rolls", () => {
    expect(ids(facts())).toEqual(["play", "gear", "levels", "notes", "rolls"]);
  });

  it("spells come second for a caster, and the GM tab last for Jay", () => {
    expect(ids(facts({ spells: true, gm: true }))).toEqual(["play", "spells", "gear", "levels", "notes", "rolls", "gm"]);
  });

  it("a draft with nothing to note keeps only play, gear and rolls", () => {
    expect(ids(facts({ levels: false, notes: false }))).toEqual(["play", "gear", "rolls"]);
  });

  it("counts gear, and flags for Jay", () => {
    const tabs = sheetTabs(facts({ gm: true, flags: 2 }));
    expect(tabs.find((t) => t.id === "gear")?.note).toBe("13");
    expect(tabs.find((t) => t.id === "rolls")).toMatchObject({ label: "History" });
    expect(tabs.find((t) => t.id === "rolls")?.note).toBeUndefined();
    expect(tabs.find((t) => t.id === "gm")).toMatchObject({ note: "2 flags", tone: "amber" });
    expect(sheetTabs(facts({ gm: true, flags: 1 })).find((t) => t.id === "gm")?.note).toBe("1 flag");
    expect(sheetTabs(facts({ gm: true })).find((t) => t.id === "gm")?.note).toBeUndefined();
  });

  it("marks a level waiting to be rolled", () => {
    expect(sheetTabs(facts({ levelUp: true })).find((t) => t.id === "levels")).toMatchObject({ note: "Level up", tone: "amber" });
    expect(sheetTabs(facts()).find((t) => t.id === "levels")?.note).toBeUndefined();
  });

  it("names books or prayer scrolls still to buy on the spells tab (WW p. 25)", () => {
    const spells = (f: Partial<SheetTabFacts>) => sheetTabs(facts({ spells: true, ...f })).find((t) => t.id === "spells");
    expect(spells({ booksOwed: 1 })).toMatchObject({ note: "book to buy", tone: "amber" });
    expect(spells({ booksOwed: 2, scrolls: true })).toMatchObject({ note: "2 scrolls to buy", tone: "amber" });
    expect(spells({})?.note).toBeUndefined();
  });

  it("names minions on the notes tab when the panel shows", () => {
    expect(sheetTabs(facts({ minions: true })).find((t) => t.id === "notes")?.label).toBe("Notes and minions");
    expect(sheetTabs(facts()).find((t) => t.id === "notes")?.label).toBe("Notes");
  });

  it("reads ?tab=, falling back to the first tab", () => {
    const tabs = sheetTabs(facts());
    expect(parseTab("gear", tabs)).toBe("gear");
    expect(parseTab(undefined, tabs)).toBe("play");
    expect(parseTab("nonsense", tabs)).toBe("play");
    // A tab this sheet doesn't have: a player asking for Jay's.
    expect(parseTab("gm", tabs)).toBe("play");
  });

  it("a phone shows five tabs, or four and More", () => {
    const five = phoneBar(sheetTabs(facts()));
    expect(five.bar.map((t) => t.id)).toEqual(["play", "gear", "levels", "notes", "rolls"]);
    expect(five.more).toEqual([]);

    const jay = phoneBar(sheetTabs(facts({ gm: true })));
    expect(jay.bar.map((t) => t.id)).toEqual(["play", "gear", "levels", "notes"]);
    expect(jay.more.map((t) => t.id)).toEqual(["rolls", "gm"]);

    const caster = phoneBar(sheetTabs(facts({ spells: true, gm: true })));
    expect(caster.bar.map((t) => t.id)).toEqual(["play", "spells", "gear", "levels"]);
    expect(caster.more.map((t) => t.id)).toEqual(["notes", "rolls", "gm"]);
  });
});
