import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CharacterClass } from "@/db/schema";
import { CLASS_KITS, isKitClass, kitRows, openLines } from "@/lib/rules/class-kits";
import { catalogItem, classAllows } from "@/lib/rules/equipment";
import { weaponTable } from "@/lib/rules/weapons";

const CLASSES: CharacterClass[] = ["fighting-man", "cleric", "thief", "magic-user"];
const seed = readFileSync(new URL("../scripts/migrate.mjs", import.meta.url), "utf8");

describe("Jay's class kits (10 Dec 2026)", () => {
  it("has every line of the sheet, which counts 12, 12, 13 and 14", () => {
    expect(CLASSES.map((k) => CLASS_KITS[k].length)).toEqual([12, 12, 13, 14]);
  });

  it("names only price-list items (WW p. 17), each at its WW p. 18 weight", () => {
    for (const k of CLASSES) {
      for (const row of kitRows(k).filter((r) => r.catalogKey)) {
        const item = catalogItem(row.catalogKey!);
        expect(item, row.catalogKey!).toBeDefined();
        expect(row.encUnits).toBe(item!.enc);
        expect(row.name).toBe(item!.name);
      }
    }
  });

  it("counts a line's items, and splits a line that names two", () => {
    const cleric = kitRows("cleric");
    expect(cleric.find((r) => r.catalogKey === "sack-small")?.quantity).toBe(2);
    expect(cleric.filter((r) => r.catalogKey === "garlic" || r.catalogKey === "wolfsbane")).toHaveLength(2);
    expect(kitRows("magic-user").find((r) => r.catalogKey === "staff")).toMatchObject({ kind: "Weapon", quantity: 1, encUnits: 3 });
  });

  it("marks every row with its kit, so taking a kit again replaces it", () => {
    for (const k of CLASSES) expect(kitRows(k).every((r) => r.classKit === k)).toBe(true);
  });

  it("keeps the open lines as written, weight unknown except the rope (pending class-kit-lines)", () => {
    expect(openLines("fighting-man")).toEqual(["24 bolts", "50' rope"]);
    expect(openLines("cleric")).toEqual(["Holy symbol", "Incense"]);
    expect(openLines("thief")).toEqual(["Sword", "24 sling bullets"]);
    expect(openLines("magic-user")).toEqual(["Glue", "Paper, reeds & ink", "Surgical tools"]);
    const off = CLASSES.flatMap((k) => kitRows(k).filter((r) => !r.catalogKey));
    expect(off.filter((r) => r.encUnits !== null).map((r) => [r.name, r.encUnits])).toEqual([["50' rope", 1]]);
    expect(off.find((r) => r.name === "Bolts")).toMatchObject({ quantity: 24, kind: "Weapon" });
  });

  it("asks Jay about every open line", () => {
    const ruling = seed.split("\n").find((l) => l.includes('["class-kit-lines"'));
    expect(ruling).toMatch(/"pending"\],$/);
    for (const k of CLASSES) for (const line of openLines(k)) expect(ruling).toContain(`'${line}'`);
  });

  it("gives each class weapons and armor it may use", () => {
    const wielder = (cls: CharacterClass) => ({ cls, race: "human" as const, int: 15 });
    for (const k of CLASSES) {
      for (const row of kitRows(k).filter((r) => r.catalogKey)) {
        expect(classAllows(wielder(k), catalogItem(row.catalogKey!)!), `${k}: ${row.catalogKey}`).toEqual({ ok: true });
      }
    }
  });

  it("leaves the thief's sword off the weapon table until Jay says which it is", () => {
    const items = kitRows("thief").map((r) => ({ name: r.name, catalogKey: r.catalogKey, location: "carried" as const, isMagic: false, magicBonus: null }));
    const table = weaponTable(items, { str: 10, dex: 10, race: "human", wielder: { cls: "thief", race: "human", int: 10 } });
    expect(table.unknown).toContain("Sword");
    expect(table.rows.map((r) => r.key)).toEqual(expect.arrayContaining(["dagger", "sling"]));
  });

  it("knows only the four classes", () => {
    for (const k of CLASSES) expect(isKitClass(k)).toBe(true);
    for (const s of ["elf", "", "toString", "__proto__"]) expect(isKitClass(s)).toBe(false);
  });
});
