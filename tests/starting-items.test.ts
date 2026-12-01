import { describe, expect, it } from "vitest";
import { armorClass } from "@/lib/rules/armor";
import {
  changeProblem,
  isRolledChoice,
  planStartingItem,
  ROLLED_CHOICE_SHUT,
  ROLLED_CHOICES_OPEN,
  shieldProblem,
  STARTING_CHOICES,
  startingArmor,
  startingWeapons,
  wieldersFor,
  type StartingItemRow,
} from "@/lib/rules/starting-items";

const human = (int = 10) => ({ race: "human" as const, int });
const keys = (xs: { key: string }[]) => xs.map((x) => x.key);
const row = (r: StartingItemRow | null | string) => {
  if (r === null || typeof r === "string") throw new Error(`expected an item, got ${String(r)}`);
  return r;
};

describe("the six picks and the opt-out (Jay's ruling starting-magic-item-list; table decision starting-magic-item-opt-out)", () => {
  it("lists Jay's six picks in his order, then no magic item", () => {
    expect(keys(STARTING_CHOICES)).toEqual(["weapon", "armor", "shield", "scroll", "map", "misc-magic", "none"]);
  });

  it("rolls only the scroll and the miscellaneous magic", () => {
    expect(STARTING_CHOICES.filter((c) => isRolledChoice(c.key)).map((c) => c.key)).toEqual(["scroll", "misc-magic"]);
  });
});

describe("which weapon or armor a class may take (WW p. 9; Men & Magic pp. 6-8; Jay's ruling cleric-edged-weapons)", () => {
  it("gives a fighting-man every weapon on the WW p. 21 table, and no ammunition", () => {
    const w = keys(startingWeapons(wieldersFor(human(), ["fighting-man"])));
    expect(w).toContain("long-sword");
    expect(w).toContain("two-handed-sword");
    expect(w).toContain("long-bow");
    expect(w).not.toContain("arrows-score");
    expect(w).not.toContain("bolts-score");
    expect(w).not.toContain("sling-stones-iron");
  });

  it("gives a magic-user a dagger only, and a staff with Intelligence 15+ (WW p. 7)", () => {
    expect(keys(startingWeapons(wieldersFor(human(10), ["magic-user"])))).toEqual(["dagger"]);
    expect(keys(startingWeapons(wieldersFor(human(15), ["magic-user"])))).toEqual(["dagger", "staff"]);
  });

  it("gives a cleric non-edged weapons and the sling", () => {
    expect(keys(startingWeapons(wieldersFor(human(), ["cleric"])))).toEqual([
      "club",
      "flail",
      "heavy-war-hammer",
      "mace",
      "morning-star",
      "sling",
      "staff",
      "war-hammer",
    ]);
  });

  it("keeps a thief to small or normal weapons, leather armor and no shield", () => {
    const thief = wieldersFor(human(), ["thief"]);
    expect(keys(startingWeapons(thief))).not.toContain("two-handed-sword");
    expect(keys(startingWeapons(thief))).toContain("short-sword");
    expect(keys(startingArmor(thief))).toEqual(["leather-armor"]);
    expect(shieldProblem(thief)).toMatch(/WW p\. 9/);
  });

  it("lets an elf take what either of its classes may use (WW p. 10)", () => {
    const elf = wieldersFor({ race: "elf", int: 9 }, ["fighting-man", "magic-user"]);
    expect(keys(startingWeapons(elf))).toContain("two-handed-sword");
    expect(keys(startingArmor(elf))).toEqual(["leather-armor", "ring-mail", "chain-mail", "plate-mail"]);
    expect(shieldProblem(elf)).toBeNull();
  });
});

describe("planStartingItem", () => {
  const fighter = wieldersFor(human(), ["fighting-man"]);

  it("makes a +1 weapon from the price list", () => {
    expect(row(planStartingItem("weapon", "long-sword", fighter))).toEqual({
      name: "Long Sword +1",
      kind: "Weapon",
      catalogKey: "long-sword",
      isMagic: true,
      magicBonus: 1,
      encUnits: 2,
      notes: null,
    });
  });

  it("makes +1 armor and a +1 shield", () => {
    expect(row(planStartingItem("armor", "chain-mail", fighter))).toMatchObject({ name: "Chain Mail +1", catalogKey: "chain-mail", magicBonus: 1 });
    expect(row(planStartingItem("shield", "", fighter))).toMatchObject({ name: "Shield +1", catalogKey: "shield", magicBonus: 1 });
  });

  it("refuses a weapon or armor the class can't use, and ammunition", () => {
    expect(planStartingItem("weapon", "long-sword", wieldersFor(human(), ["magic-user"]))).toMatch(/can't use that weapon/);
    expect(planStartingItem("weapon", "arrows-score", fighter)).toMatch(/can't use that weapon/);
    expect(planStartingItem("weapon", "", fighter)).toBe("Pick the weapon.");
    expect(planStartingItem("armor", "plate-mail", wieldersFor(human(), ["thief"]))).toMatch(/can't wear that armor/);
    expect(planStartingItem("armor", "shield", fighter)).toBe("Pick the armor.");
    expect(planStartingItem("shield", "", wieldersFor(human(), ["thief"]))).toMatch(/WW p\. 9/);
  });

  it("gives a treasure map that isn't magic and whose weight stays unknown", () => {
    expect(row(planStartingItem("map", "", fighter))).toMatchObject({ name: "Treasure map", isMagic: false, encUnits: null, catalogKey: null });
  });

  it("gives nothing for the opt-out, even before a class is chosen", () => {
    expect(planStartingItem("none", "", fighter)).toBeNull();
    expect(planStartingItem("none", "", [])).toBeNull();
  });

  it("opens the rolled picks now the DMG tables are in, and never plans them from the form", () => {
    expect(ROLLED_CHOICES_OPEN).toEqual({ scroll: true, "misc-magic": true });
    expect(ROLLED_CHOICE_SHUT).toMatch(/DMG/);
    expect(planStartingItem("scroll", "", fighter)).toBe("That pick is rolled.");
    expect(planStartingItem("misc-magic", "", fighter)).toBe("That pick is rolled.");
  });

  it("needs a class and a known pick", () => {
    expect(planStartingItem("weapon", "dagger", [])).toMatch(/Choose a class first/);
    expect(planStartingItem("wish", "", fighter)).toMatch(/Pick one of the starting items/);
  });
});

describe("changing a pick", () => {
  it("is open until the pick is rolled; a roll is final", () => {
    expect(changeProblem({ choice: null, rollId: null })).toBeNull();
    expect(changeProblem({ choice: "weapon", rollId: null })).toBeNull();
    expect(changeProblem({ choice: "scroll", rollId: "6d3c5e8e-0000-4000-8000-000000000000" })).toMatch(/final/);
  });
});

describe("the item on the sheet", () => {
  it("lowers armor class by the +1 (Jay's ruling magic-armor-ac)", () => {
    const fighter = { cls: "fighting-man" as const, race: "human" as const, int: 10 };
    const chain = row(planStartingItem("armor", "chain-mail", wieldersFor(human(), ["fighting-man"])));
    const ac = armorClass([{ ...chain, location: "carried" }], 10, fighter);
    expect(ac.table).toBe(5);
    expect(ac.armorBonus).toBe(1);
    expect(ac.ac).toBe(4);
  });
});
