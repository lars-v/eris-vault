import { describe, expect, it } from "vitest";
import { applyDrain, currentScore, DRAINABLE, DRAINERS, drainedOut, isDrainable, RECOVERY_PER_DAY } from "@/lib/rules/energy-drain";

describe("energy drain (WW p. 56)", () => {
  it("drains only Strength and Constitution, as WW p. 56 lists", () => {
    expect(DRAINABLE).toEqual(["str", "con"]);
    expect(DRAINERS.map((d) => `${d.dice} ${d.ability}`)).toEqual(["1d6 con", "2d4 con", "1d6 str"]);
    expect(isDrainable("con")).toBe(true);
    expect(isDrainable("wis")).toBe(false);
    expect(RECOVERY_PER_DAY).toBe(1);
  });

  it("adds drained points and takes recovered ones away", () => {
    expect(applyDrain(14, 0, { ability: "con", mode: "drain", amount: 4 })).toBe(4);
    expect(applyDrain(14, 4, { ability: "con", mode: "drain", amount: 6 })).toBe(10);
    expect(applyDrain(14, 4, { ability: "con", mode: "recover", amount: 1 })).toBe(3);
    expect(applyDrain(9, 3, { ability: "str", mode: "recover", amount: 3 })).toBe(0);
  });

  it("a drain stops at 0 left in the score", () => {
    expect(applyDrain(10, 4, { ability: "con", mode: "drain", amount: 6 })).toBe(10);
    expect(applyDrain(10, 4, { ability: "con", mode: "drain", amount: 7 })).toBe("Constitution has 6 left to drain.");
    expect(applyDrain(10, 10, { ability: "con", mode: "drain", amount: 1 })).toBe("Constitution is already drained to 0.");
  });

  it("recovery stops when nothing is drained", () => {
    expect(applyDrain(10, 0, { ability: "str", mode: "recover", amount: 1 })).toBe("No Strength is drained.");
    expect(applyDrain(10, 2, { ability: "str", mode: "recover", amount: 3 })).toBe("Only 2 Strength is drained.");
  });

  it("refuses amounts that aren't whole and positive, and scores not yet assigned", () => {
    expect(applyDrain(10, 0, { ability: "con", mode: "drain", amount: 0 })).toMatch(/1 or more/);
    expect(applyDrain(10, 0, { ability: "con", mode: "drain", amount: 1.5 })).toMatch(/1 or more/);
    expect(applyDrain(10, 0, { ability: "con", mode: "drain", amount: Number.NaN })).toMatch(/1 or more/);
    expect(applyDrain(null, 0, { ability: "con", mode: "drain", amount: 1 })).toBe("Constitution isn't assigned yet.");
    // @ts-expect-error a score WW p. 56 doesn't drain
    expect(applyDrain(10, 0, { ability: "wis", mode: "drain", amount: 1 })).toMatch(/Only Strength and Constitution/);
    // @ts-expect-error a mode that doesn't exist
    expect(applyDrain(10, 0, { ability: "con", mode: "set", amount: 1 })).toBe("Choose drain or recover.");
  });

  it("the score while drained, and drained to 0 means lost", () => {
    expect(currentScore(14, 4)).toBe(10);
    expect(currentScore(14, 0)).toBe(14);
    expect(currentScore(5, 9)).toBe(0);
    expect(drainedOut(10, 10)).toBe(true);
    expect(drainedOut(10, 9)).toBe(false);
    expect(drainedOut(10, 0)).toBe(false);
    expect(drainedOut(null, 3)).toBe(false);
  });
});
