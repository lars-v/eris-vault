import { describe, expect, it } from "vitest";
import type { Wielder } from "@/lib/rules/equipment";
import { dice, weaponEntry, weaponTable, type WeaponItem } from "@/lib/rules/weapons";

const item = (name: string, over: Partial<WeaponItem> = {}): WeaponItem => ({
  name,
  catalogKey: null,
  location: "carried",
  isMagic: /\+\d/.test(name),
  magicBonus: null,
  ...over,
});
const opts = { str: 10, dex: 10, race: "human" as const, wielder: null };
const row = (t: ReturnType<typeof weaponTable>, name: string, use = "melee") => t.rows.find((r) => r.name === name && r.use === use)!;

describe("Weapon Damage by Weapon Class (WW p. 21)", () => {
  it("gives small 1d6-1, normal 1d6, two-handed 1d6+1", () => {
    const t = weaponTable([item("Short Sword"), item("Long Sword"), item("Battle Axe")], opts);
    expect(t.rows.map((r) => [r.name, r.size, r.damage])).toEqual([
      ["Short Sword", "S", "1d6-1"],
      ["Long Sword", "N", "1d6"],
      ["Battle Axe", "2H", "1d6+1"],
    ]);
  });

  it("matches what Raz wrote: dagger melee and thrown at 1-10 / 11-20 / 21-30", () => {
    const t = weaponTable([item("dagger"), item("short sword")], { ...opts, str: 10, dex: 13, race: "halfling" });
    expect(row(t, "dagger").damage).toBe("1d6-1");
    expect(row(t, "dagger", "hurled")).toMatchObject({ damage: "1d6-1", ranges: ["1-10", "11-20", "21-30"], toHit: 1 });
    expect(row(t, "short sword").ranges).toBeNull();
  });

  it("adds Strength to melee damage only (WW p. 5)", () => {
    const t = weaponTable([item("Spear")], { ...opts, str: 18, dex: 3 });
    expect(row(t, "Spear")).toMatchObject({ damage: "1d6+2", toHit: 2 });
    expect(row(t, "Spear", "hurled")).toMatchObject({ damage: "1d6", toHit: -2 });
  });

  it("gives launchers their ammunition's damage", () => {
    const t = weaponTable([item("Long Bow"), item("Sling"), item("Arrows (1 score)", { catalogKey: "arrows-score" })], opts);
    expect(t.rows.map((r) => [r.name, r.size, r.damage, r.damageFrom, r.use])).toEqual([
      ["Long Bow", null, "1d6", "arrow", "missile"],
      ["Sling", null, "1d6-1", "sling stone", "missile"],
    ]);
    expect(row(t, "Sling", "missile").ranges).toEqual(["1-40", "41-80", "81-160"]);
    expect(row(t, "Sling", "missile").notes.some((n) => n.text.includes("Jay's ruling: long range is 81-160"))).toBe(true);
  });

  it("shows the bastard sword used two-handed", () => {
    const t = weaponTable([item("Bastard Sword")], { ...opts, str: 16 });
    expect(row(t, "Bastard Sword").damage).toBe("1d6+1");
    expect(row(t, "Bastard Sword").notes[0].text).toBe("Used two-handed: 1d6+2 (WW p. 21).");
  });

  it("follows Monsters & Treasure pp. 30-31 on magic weapons", () => {
    const t = weaponTable([item("Mace +2"), item("Long Sword +1"), item("Short Bow +2")], opts);
    expect(row(t, "Mace +2")).toMatchObject({ damage: "1d6+2", toHit: 2 });
    expect(row(t, "Long Sword +1")).toMatchObject({ damage: "1d6", toHit: 1 });
    expect(row(t, "Short Bow +2", "missile")).toMatchObject({ damage: "1d6", toHit: 1 });
  });

  it("names carried things that look like weapons but aren't on the table, and skips stashed gear", () => {
    const t = weaponTable([item("Sword +1"), item("Torches"), item("Mace", { location: "stashed" })], opts);
    expect(t.rows).toEqual([]);
    expect(t.unknown).toEqual(["Sword +1"]);
  });

  it("warns when the class can't use the weapon", () => {
    const thief: Wielder = { cls: "thief", race: "human", int: 10 };
    const t = weaponTable([item("Two-handed Sword")], { ...opts, wielder: thief });
    expect(t.rows[0].notes.some((n) => n.tone === "amber")).toBe(true);
  });

  it("builds every total from its parts", () => {
    const t = weaponTable(
      [item("Dagger +1"), item("Long Sword +2"), item("Short Bow +1"), item("Sling"), item("Battle Axe"), item("Spear")],
      { ...opts, str: 5, dex: 16, race: "halfling" },
    );
    expect(t.rows.length).toBe(8);
    for (const r of t.rows) {
      expect(r.hitParts.reduce((n, p) => n + (p.value ?? 0), 0)).toBe(r.toHit);
      expect(dice(r.damageParts.reduce((n, p) => n + (p.value ?? 0), 0))).toBe(r.damage);
    }
  });

  it("names each part of to hit and damage with its page", () => {
    const t = weaponTable([item("Dagger +1")], { ...opts, str: 18, dex: 16, race: "halfling" });
    expect(row(t, "Dagger +1")).toMatchObject({
      toHit: 3,
      damage: "1d6+2",
      hitParts: [
        { label: "Strength 18", value: 2, source: "WW p. 5" },
        { label: "Magic +1", value: 1, source: "Monsters & Treasure p. 31" },
      ],
      damageParts: [
        { label: "Small weapon", value: -1, source: "WW p. 21" },
        { label: "Strength 18", value: 2, source: "WW p. 5" },
        { label: "Magic +1", value: 1, source: "Monsters & Treasure p. 31" },
      ],
    });
    expect(row(t, "Dagger +1", "hurled")).toMatchObject({
      toHit: 3,
      damage: "1d6",
      hitParts: [
        { label: "Dexterity 16", value: 1, source: "WW p. 5" },
        { label: "Halfling, hurled weapon", value: 1, source: "WW p. 10" },
        { label: "Magic +1", value: 1, source: "Monsters & Treasure p. 31" },
      ],
      damageParts: [
        { label: "Small weapon", value: -1, source: "WW p. 21" },
        { label: "Magic +1", value: 1, source: "Monsters & Treasure p. 31" },
      ],
    });
  });

  it("gives the to hit at short, medium and long range (WW p. 21)", () => {
    const t = weaponTable([item("Dagger")], { ...opts, dex: 18 });
    expect(row(t, "Dagger").bands).toBeNull();
    expect(row(t, "Dagger", "hurled").bands).toEqual([
      { name: "Short", feet: "1-10", toHit: 2 },
      { name: "Medium", feet: "11-20", toHit: 1 },
      { name: "Long", feet: "21-30", toHit: 0 },
    ]);
  });

  it("leaves a score not assigned yet out of the total, and says so", () => {
    const t = weaponTable([item("Mace")], { ...opts, str: null });
    expect(row(t, "Mace").hitParts).toEqual([{ label: "Strength, not assigned yet", value: null, source: "WW p. 5" }]);
    expect(row(t, "Mace").toHit).toBe(0);
  });

  it("cites p. 30 for a magic sword's to hit and gives a magic bow +1 (M&T pp. 30-31)", () => {
    const t = weaponTable([item("Long Sword +2"), item("Long Bow +3")], opts);
    expect(row(t, "Long Sword +2").hitParts[1]).toEqual({ label: "Magic +2", value: 2, source: "Monsters & Treasure p. 30" });
    expect(row(t, "Long Sword +2").damageParts.map((p) => p.label)).toEqual(["Normal weapon", "Strength 10"]);
    expect(row(t, "Long Bow +3", "missile").hitParts[1]).toEqual({ label: "Magic bow", value: 1, source: "Monsters & Treasure p. 31" });
    expect(row(t, "Long Bow +3", "missile").damageParts).toEqual([{ label: "Arrow, a normal weapon", value: 0, source: "WW p. 21" }]);
  });

  it("groups each weapon's rows for its window, with the class's notes", () => {
    const fighter: Wielder = { cls: "fighting-man", race: "human", int: 10 };
    const t = weaponTable([item("Dagger", { id: "i1" }), item("Short Bow", { id: "i2" }), item("Torch", { id: "i3" })], {
      ...opts,
      wielder: fighter,
    });
    expect(t.weapons.map((w) => [w.itemId, w.name, w.kind, w.rows.map((r) => r.use)])).toEqual([
      ["i1", "Dagger", "Small weapon", ["melee", "hurled"]],
      ["i2", "Short Bow", "Missile weapon", ["missile"]],
    ]);
    expect(t.weapons[0].notes).toEqual([
      "Fighting-man: a hit with a natural, unadjusted 20 does double damage (WW p. 7).",
      "Fighting with two weapons does 1d6+1, like a two-handed weapon (WW p. 21).",
    ]);
    expect(t.weapons[1].notes).toEqual(["Fighting-man: a hit with a natural, unadjusted 20 does double damage (WW p. 7)."]);

    const thief: Wielder = { cls: "thief", race: "human", int: 10 };
    expect(weaponTable([item("Dagger")], { ...opts, wielder: thief }).weapons[0].notes[0]).toBe(
      "Thief: attacking unnoticed from behind gives +4 to hit, and the hit does double damage (WW p. 9).",
    );
    const mage: Wielder = { cls: "magic-user", race: "human", int: 10 };
    expect(weaponTable([item("Dagger")], { ...opts, wielder: mage }).weapons[0].notes).toEqual([
      "Fighting with two weapons does 1d6+1, like a two-handed weapon (WW p. 21).",
    ]);
  });

  it("finds weapons by everyday names", () => {
    expect(weaponEntry("darts")?.key).toBe("darts-3");
    expect(weaponEntry("Cudgel")?.key).toBe("club");
    expect(weaponEntry("Longbow")?.key).toBe("long-bow");
    expect(weaponEntry("Plate Mail")).toBeUndefined();
    expect(dice(-1)).toBe("1d6-1");
  });
});
