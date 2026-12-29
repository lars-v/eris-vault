import { describe, expect, it } from "vitest";
import {
  canUndo,
  describeChange,
  detailColumn,
  readDetail,
  undoCoins,
  undoDrain,
  undoHp,
  undoScore,
  undoSupply,
  undoXp,
  type ChangeDetail,
} from "@/lib/rules/history";
import { planScoreChange, type OverrideClass } from "@/lib/rules/overrides";
import { SUPPLIES } from "@/lib/rules/supplies";

const hp = (from: number, to: number): Extract<ChangeDetail, { kind: "hp" }> => ({ kind: "hp", classId: "k1", cls: "thief", named: false, from, to });

describe("the change history", () => {
  it("stores a change without its kind and reads it back whole", () => {
    const d = hp(12, 7);
    const col = detailColumn(d);
    expect(col).not.toHaveProperty("kind");
    expect(readDetail("hp", col)).toEqual(d);
  });

  it("says what each change did", () => {
    expect(describeChange(hp(12, 7))).toEqual({ what: "Took 5 damage", values: "Hit points 12 → 7" });
    expect(describeChange({ ...hp(3, 8), named: true, cls: "magic-user" })).toEqual({ what: "Healed 5", values: "Hit points (Magic-User) 3 → 8" });
    expect(describeChange({ kind: "coins", from: { gp: 10, sp: 4, cp: 0 }, to: { gp: 4, sp: 4, cp: 30 } }).values).toBe("Gold 10 → 4, Copper 0 → 30");
    expect(describeChange({ kind: "xp", classId: "k", cls: "cleric", named: false, from: 5000, to: 6200 })).toEqual({
      what: "Added 1,200 XP",
      values: "XP 5,000 → 6,200",
    });
    expect(describeChange({ kind: "drain", ability: "con", from: 0, to: 2 }).what).toBe("Drained 2 Constitution");
    expect(describeChange({ kind: "temp_added", changeId: "t", ability: "str", amount: 4, reason: "Strength spell" })).toEqual({
      what: "+4 Strength for a time",
      values: "Strength spell",
    });
    expect(describeChange({ kind: "temp_ended", changeId: "t", ability: "str", amount: -2, reason: "Curse" }).what).toBe("Ended −2 Strength");
    expect(
      describeChange({
        kind: "score",
        ability: "con",
        from: 14,
        to: 15,
        reason: "Wish",
        hpMax: [{ classId: "k", cls: "fighting-man", from: 20, to: 23 }],
        markAdded: true,
      }),
    ).toEqual({ what: "Constitution 14 → 15 for good", values: "Wish; maximum hit points 20 → 23" });
    const torches = { kind: "supply", itemId: "i", name: "Torches", row: null } as const;
    expect(describeChange({ ...torches, from: { quantity: 1, used: 0, left: 6 }, to: { quantity: 1, used: 2, left: 4 } }).what).toBe("Used 2: Torches");
    expect(describeChange({ ...torches, from: { quantity: 1, used: 5, left: 1 }, to: null }).what).toBe("Used up Torches");
  });

  it("lets whoever made a change, or Jay, undo it once, and never an undo", () => {
    const pat = { userId: "u-pat", staff: false };
    const jay = { userId: "u-jay", staff: true };
    const mine = { userId: "u-pat", undoes: null, undoneBy: null };
    expect(canUndo(mine, pat)).toBe(true);
    expect(canUndo(mine, jay)).toBe(true);
    expect(canUndo({ ...mine, userId: "u-jay" }, pat)).toBe(false);
    expect(canUndo({ ...mine, undoneBy: "x" }, pat)).toBe(false);
    expect(canUndo({ ...mine, undoes: "x" }, jay)).toBe(false);
  });
});

describe("undoing a change", () => {
  it("takes back hit points from where they stand now", () => {
    // 12 → 7, then 3 more damage to 4: undoing the first heals 5, to 9.
    expect(undoHp(hp(12, 7), { current: 4, max: 12 }, false)).toBe(9);
    // Healed 12 → 7 is damage taken back.
    expect(undoHp(hp(3, 8), { current: 8, max: 12 }, false)).toBe(3);
    // Already healed since: undoing the damage would pass the maximum.
    expect(undoHp(hp(12, 7), { current: 12, max: 12 }, false)).toMatch(/maximum of 12.*changed since/);
    expect(undoHp(hp(12, 7), { current: 12, max: 12 }, true)).toBe(17);
  });

  it("takes back coins, and refuses when they're spent", () => {
    const d = { kind: "coins", from: { gp: 10, sp: 5, cp: 0 }, to: { gp: 4, sp: 5, cp: 0 } } as const;
    expect(undoCoins(d, { gp: 4, sp: 5, cp: 0 })).toEqual({ gp: 10, sp: 5, cp: 0 });
    const gained = { kind: "coins", from: { gp: 0, sp: 0, cp: 0 }, to: { gp: 0, sp: 20, cp: 0 } } as const;
    expect(undoCoins(gained, { gp: 0, sp: 5, cp: 0 })).toMatch(/Silver.*changed since/);
  });

  it("takes back XP, never below 0", () => {
    const d = { kind: "xp", classId: "k", cls: "cleric", named: false, from: 5000, to: 6200 } as const;
    expect(undoXp(d, 6200)).toBe(5000);
    expect(undoXp(d, 7000)).toBe(5800);
    expect(undoXp(d, 1000)).toMatch(/changed since/);
  });

  it("takes back energy drain within the score (WW p. 56)", () => {
    expect(undoDrain({ kind: "drain", ability: "str", from: 0, to: 3 }, 12, 3)).toBe(0);
    expect(undoDrain({ kind: "drain", ability: "str", from: 3, to: 1 }, 12, 1)).toBe(3);
    expect(undoDrain({ kind: "drain", ability: "str", from: 0, to: 3 }, 12, 1)).toMatch(/Only 1 Strength is drained/);
  });

  it("puts a score back within 3 to 18 (Jay's ruling ability-range)", () => {
    const d: ChangeDetail & { kind: "score" } = { kind: "score", ability: "str", from: 12, to: 14, reason: "x", hpMax: [], markAdded: true };
    expect(undoScore(d, 14)).toBe(12);
    expect(undoScore(d, 4)).toMatch(/Strength has changed since/);
    expect(undoScore(d, null)).toMatch(/isn't assigned/);
  });

  it("puts supplies back, and brings back an item that was used up", () => {
    const torches = SUPPLIES.torches;
    expect(torches).toBeDefined();
    const used = { kind: "supply", itemId: "i", name: "Torches", from: { quantity: 1, used: 0, left: 6 }, to: { quantity: 1, used: 2, left: 4 }, row: null } as const;
    expect(undoSupply(used, 4, torches)).toEqual({ quantity: 1, used: 0 });
    expect(undoSupply(used, null, null)).toMatch(/isn't on the gear list/);
    const gone = { ...used, from: { quantity: 1, used: 5, left: 1 }, to: null, row: { id: "i", name: "Torches" } } as const;
    expect(undoSupply(gone, null, null)).toBe("restore");
    expect(undoSupply(gone, 3, torches)).toMatch(/back on the gear list/);
  });
});

describe("a score changed for good", () => {
  // 1st level: a 5, +1 for a fighting-man = 6. 2nd level: a 2, +1 = 3.
  const fighter: OverrideClass = {
    id: "k1",
    class: "fighting-man",
    xp: 2500,
    highestHitDie: 2,
    hpMax: 9,
    hpDice: [
      { id: null, cls: "fighting-man", level: 1, face: 5, gain: 6 },
      { id: "d2", cls: "fighting-man", level: 2, face: 2, gain: 3 },
    ],
  };

  it("stays within 3 to 18 and must change", () => {
    expect(planScoreChange("str", 12, 19, [fighter])).toMatch(/between 3 and 18/);
    expect(planScoreChange("str", 12, 2, [fighter])).toMatch(/between 3 and 18/);
    expect(planScoreChange("str", 12, 12, [fighter])).toBe("Nothing changed.");
    expect(planScoreChange("str", null, 12, [fighter])).toMatch(/isn't assigned/);
    expect(planScoreChange("str", 12, 15, [fighter])).toEqual({ hpMax: [], dieGains: [] });
  });

  it("recounts maximum hit points for a new Constitution modifier (Jay's ruling con-change-hp)", () => {
    // Con 14 → 15 is +1 on every die: 7 + 4 = 11.
    expect(planScoreChange("con", 14, 15, [fighter])).toEqual({
      hpMax: [{ classId: "k1", cls: "fighting-man", from: 9, to: 11 }],
      dieGains: [{ id: "d2", gain: 4 }],
    });
    // Within the same modifier nothing is recounted.
    expect(planScoreChange("con", 14, 9, [fighter])).toEqual({ hpMax: [], dieGains: [] });
  });

  it("leaves Constitution to Jay when hit points can't be recounted", () => {
    expect(planScoreChange("con", 14, 15, [{ ...fighter, hpDice: null }])).toMatch(/Ask Jay/);
    expect(planScoreChange("con", 14, 15, [{ ...fighter, hpMax: null, hpDice: null }])).toEqual({ hpMax: [], dieGains: [] });
  });
});
