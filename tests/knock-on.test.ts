import { describe, expect, it } from "vitest";
import { knockOn } from "@/lib/rules/knock-on";

describe("what a new score changes", () => {
  it("names the bonus and what follows it", () => {
    expect(knockOn({ ability: "str", from: 14, to: 16, classes: ["fighting-man"], lasting: "time" })).toEqual([
      "Strength bonus 0 → +1 (WW p. 5).",
      "Melee to hit and damage on the weapon table follow it (WW p. 5).",
    ]);
    expect(knockOn({ ability: "str", from: 9, to: 12, classes: ["fighting-man"], lasting: "time" })).toEqual(["Strength bonus stays 0 (WW p. 5)."]);
    expect(knockOn({ ability: "dex", from: 6, to: 8, classes: ["thief"], lasting: "good" })[1]).toMatch(/Armor class/);
  });

  it("recounts hit points only for a change for good", () => {
    const good = knockOn({ ability: "con", from: 14, to: 15, classes: ["cleric"], lasting: "good" });
    expect(good).toContain("Maximum hit points are recounted for every level with the new bonus (Jay's ruling con-change-hp).");
    const time = knockOn({ ability: "con", from: 14, to: 15, classes: ["cleric"], lasting: "time" });
    expect(time.join(" ")).toMatch(/Maximum hit points already rolled stay as they are/);
    const numbers = knockOn({ ability: "con", from: 14, to: 15, classes: ["cleric"], lasting: "good", hpMax: [{ classId: "k", cls: "cleric", from: 8, to: 11 }] });
    expect(numbers).toContain("Maximum hit points 8 → 11, recounted for every level (Jay's ruling con-change-hp).");
    expect(knockOn({ ability: "con", from: 14, to: 15, classes: ["cleric"], lasting: "good", hpMax: null }).join(" ")).toMatch(/only Jay/);
  });

  it("follows survive adversity, reading and writing, the staff and the cleric's spells", () => {
    expect(knockOn({ ability: "con", from: 9, to: 10, classes: ["thief"], lasting: "time" })).toContain("Survive adversity 60% → 70% (table ruling, 25 Nov 2026).");
    expect(knockOn({ ability: "int", from: 7, to: 6, classes: ["thief"], lasting: "time" }).join(" ")).toMatch(/Can't read or write/);
    expect(knockOn({ ability: "int", from: 14, to: 15, classes: ["magic-user"], lasting: "time" }).join(" ")).toMatch(/holds 1 1st-level spell, not 0/);
    expect(knockOn({ ability: "wis", from: 14, to: 15, classes: ["cleric"], lasting: "time" }).join(" ")).toMatch(/cleric's 1st-level spells/);
    expect(knockOn({ ability: "wis", from: 5, to: 8, classes: ["cleric"], lasting: "time" }).join(" ")).not.toMatch(/cleric/);
    expect(knockOn({ ability: "cha", from: 14, to: 15, classes: ["thief"], lasting: "good" })).toContain("A new minion's loyalty would start at +1 (WW p. 15).");
  });
});
