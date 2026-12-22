import { describe, expect, it } from "vitest";
import { carriedUnits } from "@/lib/rules/encumbrance";
import { CATALOG } from "@/lib/rules/equipment";
import {
  afterUse,
  ammoFor,
  countFor,
  foodDays,
  maxPieces,
  pieces,
  piecesLeft,
  rowLabel,
  SUPPLIES,
  supplyOf,
  supplySummary,
  type SupplyItem,
} from "@/lib/rules/supplies";
import { ammoKindOf, isAmmunition } from "@/lib/rules/weapons";

const item = (catalogKey: string | null, over: Partial<SupplyItem> = {}): SupplyItem => ({
  id: catalogKey ?? over.name ?? "x",
  name: CATALOG.find((c) => c.key === catalogKey)?.name ?? "Thing",
  catalogKey,
  consumable: false,
  quantity: 1,
  used: 0,
  location: "carried",
  ...over,
});

describe("supplies (WW p. 17 packs)", () => {
  it("counts only price-list items, with the pack size the price list names", () => {
    for (const key of Object.keys(SUPPLIES)) expect(CATALOG.some((c) => c.key === key)).toBe(true);
    expect(SUPPLIES["rations-standard"].size).toBe(7);
    expect(SUPPLIES["rations-iron"].size).toBe(7);
    expect(SUPPLIES.torches.size).toBe(6);
    expect(SUPPLIES.candles.size).toBe(12);
    expect(SUPPLIES["arrows-score"].size).toBe(20);
    expect(SUPPLIES["sling-stones-silver"].size).toBe(12);
    expect(SUPPLIES["darts-3"].size).toBe(3);
    expect(SUPPLIES.oil.size).toBe(1);
    expect(supplyOf(item("rope-hemp"))).toBeNull();
    expect(supplyOf(item("bedrolls-3"))).toBeNull();
  });

  it("counts an item off the price list only when the player marked it used up, one piece per item", () => {
    expect(supplyOf(item(null, { name: "Incense" }))).toBeNull();
    expect(supplyOf(item(null, { name: "Incense", consumable: true }))).toMatchObject({ size: 1, unit: null, group: "other" });
    expect(supplyOf(item(null, { name: "Sling bullets", consumable: true }))?.group).toBe("ammo");
    // A price-list item follows SUPPLIES, whatever the column says.
    expect(supplyOf(item("rope-hemp", { consumable: true }))).toBeNull();
  });

  it("uses a pack down a piece at a time and removes the item with the last one", () => {
    const s = SUPPLIES["rations-standard"];
    let row = { quantity: 1, used: 0 };
    for (let left = 6; left >= 1; left--) {
      const next = afterUse(row, s, 1);
      expect(next).toEqual({ quantity: 1, used: 7 - left });
      row = next as typeof row;
      expect(piecesLeft(row, s)).toBe(left);
    }
    expect(afterUse(row, s, 1)).toEqual({ remove: true });
  });

  it("opens the next pack when the opened one runs out", () => {
    const s = SUPPLIES.torches;
    expect(afterUse({ quantity: 3, used: 5 }, s, 1)).toEqual({ quantity: 2, used: 0 });
    expect(afterUse({ quantity: 3, used: 5 }, s, 2)).toEqual({ quantity: 2, used: 1 });
  });

  it("refuses to use more than is left, or a number that isn't whole", () => {
    const s = SUPPLIES.torches;
    expect(afterUse({ quantity: 1, used: 2 }, s, 5)).toBe("Only 4 left.");
    expect(typeof afterUse({ quantity: 1, used: 0 }, s, 0)).toBe("string");
    expect(typeof afterUse({ quantity: 1, used: 0 }, s, 1.5)).toBe("string");
  });

  it("puts pieces back, opening a new pack past a full stack", () => {
    const s = SUPPLIES["arrows-score"];
    expect(afterUse({ quantity: 2, used: 3 }, s, -2)).toEqual({ quantity: 2, used: 1 });
    expect(afterUse({ quantity: 2, used: 0 }, s, -1)).toEqual({ quantity: 3, used: 19 });
  });

  it("sets what's left, 0 removing the item, within what one row can hold", () => {
    const s = SUPPLIES["rations-iron"];
    expect(countFor(s, 18)).toEqual({ quantity: 3, used: 3 });
    expect(countFor(s, 14)).toEqual({ quantity: 2, used: 0 });
    expect(countFor(s, 0)).toEqual({ remove: true });
    expect(typeof countFor(s, -1)).toBe("string");
    expect(typeof countFor(s, maxPieces(s) + 1)).toBe("string");
  });

  it("weighs a part-used pack as a full one until it is empty (pending ruling part-used-pack-weight)", () => {
    // 18 days of standard rations: 3 packs of 3 units (WW p. 18).
    const s = SUPPLIES["rations-standard"];
    const row = countFor(s, 18) as { quantity: number; used: number };
    expect(carriedUnits([{ encUnits: 3, quantity: row.quantity, isMagic: false, location: "carried" }])).toBe(9);
  });

  it("names the count for the gear list and the buttons", () => {
    expect(rowLabel({ quantity: 3, used: 3 }, SUPPLIES["rations-standard"])).toBe("18 days left · 3 packs, one opened");
    expect(rowLabel({ quantity: 1, used: 2 }, SUPPLIES.torches)).toBe("4 torches left · 1 half dozen, opened");
    expect(rowLabel({ quantity: 2, used: 0 }, SUPPLIES["arrows-score"])).toBe("40 arrows left · 2 scores");
    expect(rowLabel({ quantity: 1, used: 0 }, SUPPLIES.oil)).toBe("1 flask of oil left");
    expect(pieces(SUPPLIES["arrows-score"], 1)).toBe("1 arrow");
    expect(pieces(supplyOf(item(null, { name: "Incense", consumable: true }))!, 3)).toBe("3");
  });

  it("sums the days of rations carried, standard and iron, and leaves out what is set down", () => {
    const items = [
      item("rations-standard", { quantity: 2, used: 0 }),
      item("rations-iron", { quantity: 1, used: 3 }),
      item("rations-iron", { id: "stash", location: "stashed" }),
      item("torches"),
    ];
    expect(foodDays(items)).toBe(18);
    expect(foodDays([])).toBe(0);
  });

  it("groups the Supplies card into food, light, ammo and other, food always shown", () => {
    expect(supplySummary([])).toEqual([{ key: "food", title: "Food", total: "none", lines: [] }]);
    const groups = supplySummary([
      item("rations-standard", { quantity: 2, used: 0 }),
      item("rations-iron", { quantity: 1, used: 3 }),
      item("torches", { used: 2 }),
      item("oil", { quantity: 2 }),
      item("arrows-score", { quantity: 2, used: 3 }),
      item(null, { name: "Bolts", consumable: true, quantity: 24 }),
      item("iron-spikes"),
      item("rope-hemp"),
    ]);
    expect(groups.map((g) => [g.title, g.total, g.lines.map((l) => l.text)])).toEqual([
      ["Food", "18 days", ["standard 14", "iron 4"]],
      ["Light", null, ["4 torches", "2 flasks of oil"]],
      ["Ammo", null, ["37 arrows", "24 × Bolts"]],
      ["Other", null, ["12 iron spikes"]],
    ]);
  });
});

describe("ammunition for a launcher (WW p. 21)", () => {
  it("knows arrows, bolts and sling stones by key, and by name off the price list", () => {
    expect(ammoKindOf("arrows-score", "")).toBe("arrow");
    expect(ammoKindOf("arrow-silver", "")).toBe("arrow");
    expect(ammoKindOf("bolts-score", "")).toBe("bolt");
    expect(ammoKindOf("sling-stones-silver", "")).toBe("sling stone");
    expect(ammoKindOf("dagger", "")).toBeNull();
    expect(ammoKindOf(null, "Bolts")).toBe("bolt");
    expect(ammoKindOf(null, "Sling bullets")).toBe("sling stone");
    expect(ammoKindOf(null, "Arrows +1")).toBe("arrow");
    expect(isAmmunition(null, "Sling bullets")).toBe(true);
    expect(isAmmunition(null, "Rope")).toBe(false);
  });

  it("gives a bow its carried arrows, a crossbow its bolts and a sling its stones", () => {
    const items = [
      item("arrows-score", { id: "a" }),
      item("arrow-silver", { id: "s" }),
      item("arrows-score", { id: "stashed", location: "stashed" }),
      item("bolts-score", { id: "b" }),
      item(null, { id: "kit", name: "Sling bullets", consumable: true }),
      item(null, { id: "plain", name: "Sling bullets" }),
    ];
    expect(ammoFor("short-bow", items).map((i) => i.id)).toEqual(["a", "s"]);
    expect(ammoFor("crossbow", items).map((i) => i.id)).toEqual(["b"]);
    expect(ammoFor("sling", items).map((i) => i.id)).toEqual(["kit"]);
    expect(ammoFor("long-sword", items)).toEqual([]);
  });
});
