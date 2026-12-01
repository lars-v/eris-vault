import { describe, expect, it } from "vitest";
import { amountsFor, bonusScores, checkTempChange, isAbility, scoreNow, TEMP_AMOUNT_MAX, TEMP_OPEN_MAX, TEMP_REASON_MAX } from "@/lib/rules/temporary";

const raise = (amount: number, ability = "str", reason = "Strength spell") => ({ ability, mode: "raise", amount, reason });

describe("scores changed for a time", () => {
  it("records a raise as a positive change and a lower as a negative one", () => {
    expect(checkTempChange(12, raise(5), 0)).toEqual({ ability: "str", amount: 5, reason: "Strength spell" });
    expect(checkTempChange(12, { ability: "con", mode: "lower", amount: 2, reason: "  Methuselah's Curse  " }, 0)).toEqual({
      ability: "con",
      amount: -2,
      reason: "Methuselah's Curse",
    });
  });

  it("takes any of the six scores", () => {
    for (const a of ["str", "int", "wis", "dex", "con", "cha"]) expect(isAbility(a)).toBe(true);
    expect(isAbility("hp")).toBe(false);
    expect(checkTempChange(12, raise(1, "hp"), 0)).toBe("Choose an ability.");
  });

  it("needs an assigned score, a mode, a whole amount and a cause", () => {
    expect(checkTempChange(null, raise(2), 0)).toBe("Strength isn't assigned yet.");
    expect(checkTempChange(12, { ...raise(2), mode: "set" }, 0)).toBe("Choose raise or lower.");
    expect(checkTempChange(12, raise(0), 0)).toMatch(/1 or more/);
    expect(checkTempChange(12, raise(1.5), 0)).toMatch(/1 or more/);
    expect(checkTempChange(12, raise(Number.NaN), 0)).toMatch(/1 or more/);
    expect(checkTempChange(12, raise(TEMP_AMOUNT_MAX + 1), 0)).toBe(`Enter ${TEMP_AMOUNT_MAX} points or less.`);
    expect(checkTempChange(12, raise(2, "str", "   "), 0)).toMatch(/what causes it/);
    expect(checkTempChange(12, raise(2, "str", "x".repeat(TEMP_REASON_MAX + 1)), 0)).toMatch(/80 characters/);
  });

  it("limits how many changes are in force at once", () => {
    expect(typeof checkTempChange(12, raise(2), TEMP_OPEN_MAX - 1)).toBe("object");
    expect(checkTempChange(12, raise(2), TEMP_OPEN_MAX)).toMatch(/End one first/);
  });

  it("adds the changes to the full score", () => {
    expect(scoreNow(12, [])).toEqual({ full: 12, change: 0, changed: 12, limited: false, drained: 0, now: 12 });
    expect(scoreNow(12, [5])).toMatchObject({ change: 5, changed: 17, limited: false, now: 17 });
    expect(scoreNow(12, [5, -2])).toMatchObject({ change: 3, changed: 15, now: 15 });
  });

  it("keeps the changed score within 3 to 18 (Jay's ruling ability-range)", () => {
    // A Strength spell of 8 on Strength 15 (WW p. 45) stops at 18.
    expect(scoreNow(15, [8])).toMatchObject({ change: 8, changed: 18, limited: true, now: 18 });
    expect(scoreNow(5, [-4])).toMatchObject({ changed: 3, limited: true, now: 3 });
    // The limit applies to the total, so the order of the changes doesn't matter.
    expect(scoreNow(15, [8, -2]).now).toBe(scoreNow(15, [-2, 8]).now);
    expect(scoreNow(15, [8, -2])).toMatchObject({ changed: 18, limited: true });
  });

  it("takes energy drain off after the limit, and never goes below 0 (WW p. 56)", () => {
    expect(scoreNow(13, [3], 4)).toMatchObject({ changed: 16, drained: 4, now: 12 });
    expect(scoreNow(15, [8], 4)).toMatchObject({ changed: 18, now: 14 });
    expect(scoreNow(13, [], 4).now).toBe(9);
    expect(scoreNow(10, [-5], 9).now).toBe(0);
  });

  it("picks out the changes on one score", () => {
    const open = [
      { ability: "str", amount: 4 },
      { ability: "con", amount: -1 },
      { ability: "str", amount: -2 },
    ];
    expect(amountsFor(open, "str")).toEqual([4, -2]);
    expect(amountsFor(open, "wis")).toEqual([]);
  });

  it("gives the scores bonuses come from: changed, within 3 to 18, not drained (table decision temporary-scores)", () => {
    const scores = { str: 10, int: 16, wis: 9, dex: 13, con: 12, cha: null };
    const open = [
      { ability: "str", amount: 5 },
      { ability: "dex", amount: 8 },
      { ability: "con", amount: -2 },
      { ability: "cha", amount: 3 },
    ];
    // Strength 10 + 5 is 15, a +1 bonus; Dexterity 13 + 8 stops at 18; an unassigned score stays unassigned.
    expect(bonusScores(scores, open)).toEqual({ str: 15, int: 16, wis: 9, dex: 18, con: 10, cha: null });
    expect(bonusScores(scores, [])).toEqual(scores);
  });
});
