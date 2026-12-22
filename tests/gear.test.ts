import { describe, expect, it } from "vitest";
import { can, type Viewer } from "@/lib/roles";
import { gearGroups } from "@/lib/gear-groups";
import { checkAddCatalog, checkAddCatalogMany, checkCustomItem, checkQuantity, ITEM_MAX_QUANTITY, kindFor } from "@/lib/rules/equipment";

const player: Viewer = { userId: "p1", role: "player", status: "active", railwayAdmin: false };
const other: Viewer = { userId: "p2", role: "player", status: "active", railwayAdmin: false };
const gm: Viewer = { userId: "jay", role: "gm", status: "active", railwayAdmin: false };
const admin: Viewer = { userId: "lars", role: "admin", status: "active", railwayAdmin: true };
const blocked: Viewer = { userId: "p1", role: "player", status: "blocked", railwayAdmin: false };

describe("who can edit gear", () => {
  it("the owner can, at any status; another player can't", () => {
    for (const status of ["draft", "submitted", "approved"] as const) {
      expect(can.editGear(player, { ownerId: "p1", status })).toBe(true);
      expect(can.editGear(other, { ownerId: "p1", status })).toBe(false);
    }
  });
  it("Jay and admins can edit anyone's gear", () => {
    expect(can.editGear(gm, { ownerId: "p1", status: "approved" })).toBe(true);
    expect(can.editGear(admin, { ownerId: "p1", status: "approved" })).toBe(true);
  });
  it("a blocked account can't, even on its own character", () => {
    expect(can.editGear(blocked, { ownerId: "p1", status: "approved" })).toBe(false);
  });
});

describe("who can mark gear magic (magic counts 0 units, campaign ruling)", () => {
  it("Jay and admins can; players can't, even on their own characters", () => {
    expect(can.markMagic(gm)).toBe(true);
    expect(can.markMagic(admin)).toBe(true);
    expect(can.markMagic(player)).toBe(false);
  });
});

describe("adding from the price list (WW p. 17)", () => {
  it("takes an item with its price-list weight", () => {
    const r = checkAddCatalog("long-sword", 1);
    expect(typeof r).toBe("object");
    if (typeof r === "object") expect(r.item.enc).toBe(2);
  });
  it("refuses keys that aren't on the price list", () => {
    expect(checkAddCatalog("laser-sword", 1)).toBe("Choose an item from the price list.");
  });
  it("lets anyone carry anything, whatever the class (Jay's ruling carry-unusable-gear)", () => {
    expect(typeof checkAddCatalog("plate-mail", 1)).toBe("object");
    expect(typeof checkAddCatalog("long-sword", 1)).toBe("object");
  });
  it("needs a quantity from 1 to the input limit", () => {
    expect(checkAddCatalog("dagger", 0)).toMatch(/Quantity/);
    expect(checkAddCatalog("dagger", 1.5)).toMatch(/Quantity/);
    expect(checkAddCatalog("dagger", ITEM_MAX_QUANTITY + 1)).toMatch(/Quantity/);
    expect(typeof checkAddCatalog("dagger", ITEM_MAX_QUANTITY)).toBe("object");
  });
});

describe("adding several price-list items at once", () => {
  it("returns the picks in price-list order with their items", () => {
    const r = checkAddCatalogMany(new Map([["torches", 2], ["dagger", 1]]));
    expect(Array.isArray(r)).toBe(true);
    if (Array.isArray(r)) expect(r.map((p) => [p.item.key, p.quantity])).toEqual([["dagger", 1], ["torches", 2]]);
  });
  it("needs at least one item", () => {
    expect(checkAddCatalogMany(new Map())).toBe("Tick at least one item.");
  });
  it("refuses the whole lot if one key isn't on the price list", () => {
    expect(checkAddCatalogMany(new Map([["dagger", 1], ["laser-sword", 1]]))).toBe("Choose items from the price list.");
  });
  it("names the item whose quantity is wrong", () => {
    expect(checkAddCatalogMany(new Map([["dagger", 1], ["torches", 0]]))).toMatch(/^Torches \(half dozen\): Quantity/);
    expect(checkAddCatalogMany(new Map([["dagger", ITEM_MAX_QUANTITY + 1]]))).toMatch(/^Dagger: Quantity/);
  });
});

describe("adding an item that isn't on the price list", () => {
  it("tidies the name and keeps an unknown weight unknown", () => {
    expect(checkCustomItem({ name: "  Jade   idol ", quantity: 1, units: null, isMagic: false }, false)).toEqual({
      name: "Jade idol",
      quantity: 1,
      units: null,
      isMagic: false,
    });
  });
  it("needs a name", () => {
    expect(checkCustomItem({ name: "  ", quantity: 1, units: null, isMagic: false }, false)).toMatch(/name/);
  });
  it("needs a whole, non-negative weight when one is given", () => {
    expect(checkCustomItem({ name: "Idol", quantity: 1, units: -1, isMagic: false }, false)).toMatch(/Weight/);
    expect(checkCustomItem({ name: "Idol", quantity: 1, units: 1.5, isMagic: false }, false)).toMatch(/Weight/);
    expect(typeof checkCustomItem({ name: "Idol", quantity: 1, units: 0, isMagic: false }, false)).toBe("object");
  });
  it("only Jay marks an item magic, since magic gear counts 0 units", () => {
    expect(checkCustomItem({ name: "Sword +1", quantity: 1, units: 2, isMagic: true }, false)).toMatch(/Jay/);
    expect(typeof checkCustomItem({ name: "Sword +1", quantity: 1, units: 2, isMagic: true }, true)).toBe("object");
  });
});

describe("changing a quantity", () => {
  it("accepts 1 up to the input limit", () => {
    expect(checkQuantity(3)).toBe(3);
    expect(checkQuantity(0)).toMatch(/Quantity/);
  });
  it("labels kinds by price-list category", () => {
    expect(kindFor("weapon")).toBe("Weapon");
    expect(kindFor("armor")).toBe("Armor");
    expect(kindFor("gear")).toBe("Gear");
  });
});

describe("grouping the gear list", () => {
  const item = (
    name: string,
    kind: string,
    over: Partial<{ quantity: number; encUnits: number | null; isMagic: boolean; location: string; weapon: object | null; supply: object | null }> = {},
  ) => ({
    name,
    kind,
    quantity: 1,
    encUnits: 1 as number | null,
    isMagic: false,
    location: "carried",
    weapon: null as object | null,
    supply: null as object | null,
    ...over,
  });

  it("sorts items into weapons, armor and gear, keeping their order, with each group's carried units (WW p. 18)", () => {
    const groups = gearGroups([
      item("Backpack", "Gear"),
      item("Dagger", "Weapon"),
      item("Plate Mail", "Armor", { encUnits: 8 }),
      item("Torches", "Gear", { quantity: 3 }),
    ]);
    expect(groups.map((g) => [g.title, g.items.map((i) => i.name), g.units, g.floor])).toEqual([
      ["Weapons", ["Dagger"], 1, false],
      ["Armor", ["Plate Mail"], 8, false],
      ["Gear", ["Backpack", "Torches"], 4, false],
    ]);
  });
  it("puts supplies apart, between armor and gear, but keeps ammunition with the weapons", () => {
    const groups = gearGroups([
      item("Rope", "Gear"),
      item("Torches (half dozen)", "Gear", { supply: {} }),
      item("Arrows (1 score)", "Weapon", { supply: {} }),
      item("Leather Armor", "Armor"),
      item("Oil", "Gear", { supply: {}, location: "stashed" }),
    ]);
    expect(groups.map((g) => [g.key, g.items.map((i) => i.name)])).toEqual([
      ["weapons", ["Arrows (1 score)"]],
      ["armor", ["Leather Armor"]],
      ["supplies", ["Torches (half dozen)"]],
      ["gear", ["Rope"]],
      ["elsewhere", ["Oil"]],
    ]);
  });
  it("leaves out empty groups", () => {
    expect(gearGroups([item("Rope", "Gear")]).map((g) => g.key)).toEqual(["gear"]);
    expect(gearGroups([])).toEqual([]);
  });
  it("puts a weapon the weapon table knows under weapons, even when it was added as other gear", () => {
    const groups = gearGroups([item("Sword +1", "Gear", { weapon: {}, isMagic: true })]);
    expect(groups.map((g) => g.key)).toEqual(["weapons"]);
  });
  it("counts magic gear 0 (campaign ruling) and marks a group with an unknown weight as a floor", () => {
    const [g] = gearGroups([item("Idol", "Gear", { encUnits: null }), item("Bag of holding", "Gear", { encUnits: 5, isMagic: true }), item("Rope", "Gear")]);
    expect(g.units).toBe(1);
    expect(g.floor).toBe(true);
  });
  it("lists stashed items and items on the mount apart, since only carried gear counts", () => {
    const groups = gearGroups([item("Tent", "Gear", { location: "mount" }), item("Rope", "Gear"), item("Chest", "Gear", { location: "stashed" })]);
    expect(groups.map((g) => [g.key, g.items.map((i) => i.name), g.units])).toEqual([
      ["gear", ["Rope"], 1],
      ["elsewhere", ["Tent", "Chest"], 0],
    ]);
  });
});
