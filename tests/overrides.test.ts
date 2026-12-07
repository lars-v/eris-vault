import { describe, expect, it } from "vitest";
import { can, type Viewer } from "@/lib/roles";
import {
  applyHpChange,
  applyXpChange,
  checkCoins,
  mergeManual,
  overrideOpen,
  planOverride,
  playStateOpen,
  type OverrideCurrent,
  type OverrideInput,
  type OverridePlan,
} from "@/lib/rules/overrides";

const player: Viewer = { userId: "p1", role: "player", status: "active", railwayAdmin: false };
const gm: Viewer = { userId: "jay", role: "gm", status: "active", railwayAdmin: false };
const admin: Viewer = { userId: "lars", role: "admin", status: "active", railwayAdmin: true };
const blockedGm: Viewer = { userId: "jay", role: "gm", status: "blocked", railwayAdmin: false };

describe("who can set stats by hand", () => {
  it("Jay and admins can; players and blocked accounts can't", () => {
    expect(can.overrideStats(gm)).toBe(true);
    expect(can.overrideStats(admin)).toBe(true);
    expect(can.overrideStats(player)).toBe(false);
    expect(can.overrideStats(blockedGm)).toBe(false);
  });
  it("only on submitted or approved characters; drafts use the build wizard", () => {
    expect(overrideOpen("submitted")).toBe(true);
    expect(overrideOpen("approved")).toBe(true);
    expect(overrideOpen("draft")).toBe(false);
  });
});

describe("when hit points and coins can be tracked", () => {
  it("players once Jay approves; staff once submitted; nobody on a draft", () => {
    expect(playStateOpen("approved", false)).toBe(true);
    expect(playStateOpen("submitted", false)).toBe(false);
    expect(playStateOpen("draft", false)).toBe(false);
    expect(playStateOpen("submitted", true)).toBe(true);
    expect(playStateOpen("draft", true)).toBe(false);
  });
});

describe("hit point changes", () => {
  const hp = { current: 6, max: 10 };
  it("damage subtracts and may go below 0", () => {
    expect(applyHpChange(hp, { mode: "damage", amount: 4 }, false)).toBe(2);
    expect(applyHpChange(hp, { mode: "damage", amount: 9 }, false)).toBe(-3);
  });
  it("healing stops at the maximum", () => {
    expect(applyHpChange(hp, { mode: "heal", amount: 2 }, false)).toBe(8);
    expect(applyHpChange(hp, { mode: "heal", amount: 50 }, false)).toBe(10);
  });
  it("healing never lowers hit points that are already above the maximum", () => {
    expect(applyHpChange({ current: 12, max: 10 }, { mode: "heal", amount: 1 }, false)).toBe(12);
  });
  it("players can't set above the maximum; Jay can", () => {
    expect(applyHpChange(hp, { mode: "set", amount: 11 }, false)).toMatch(/maximum of 10/);
    expect(applyHpChange(hp, { mode: "set", amount: 11 }, true)).toBe(11);
    expect(applyHpChange(hp, { mode: "set", amount: 10 }, false)).toBe(10);
  });
  it("refuses amounts that aren't whole, positive numbers, and the input limits", () => {
    expect(applyHpChange(hp, { mode: "damage", amount: 0 }, false)).toMatch(/1 or more/);
    expect(applyHpChange(hp, { mode: "heal", amount: 1.5 }, false)).toMatch(/whole number/);
    expect(applyHpChange(hp, { mode: "damage", amount: NaN }, false)).toMatch(/whole number/);
    expect(applyHpChange(hp, { mode: "set", amount: -100 }, true)).toMatch(/below -99/);
    expect(applyHpChange(hp, { mode: "nope" as "set", amount: 1 }, true)).toMatch(/damage, heal or set/);
  });
});

describe("XP changes", () => {
  it("adds the XP earned to the total", () => {
    expect(applyXpChange(1500, { mode: "add", amount: 350 })).toBe(1850);
    expect(applyXpChange(0, { mode: "add", amount: 1 })).toBe(1);
  });
  it("sets a new total, lower too", () => {
    expect(applyXpChange(1500, { mode: "set", amount: 2000 })).toBe(2000);
    expect(applyXpChange(1500, { mode: "set", amount: 0 })).toBe(0);
  });
  it("adding only goes up", () => {
    expect(applyXpChange(1500, { mode: "add", amount: 0 })).toMatch(/1 or more/);
    expect(applyXpChange(1500, { mode: "add", amount: -100 })).toMatch(/1 or more/);
  });
  it("refuses fractions, negatives and the input limit", () => {
    expect(applyXpChange(1500, { mode: "add", amount: 2.5 })).toMatch(/whole number/);
    expect(applyXpChange(1500, { mode: "add", amount: NaN })).toMatch(/whole number/);
    expect(applyXpChange(1500, { mode: "set", amount: -1 })).toMatch(/below 0/);
    expect(applyXpChange(9_999_000, { mode: "add", amount: 1001 })).toMatch(/above 10,000,000/);
    expect(applyXpChange(9_999_000, { mode: "add", amount: 1000 })).toBe(10_000_000);
    expect(applyXpChange(1500, { mode: "nope" as "set", amount: 1 })).toMatch(/add or set/);
  });
});

describe("coins", () => {
  it("gold may be a debt; silver and copper may not go below 0", () => {
    expect(checkCoins({ gp: -15, sp: 0, cp: 3 })).toEqual({ gp: -15, sp: 0, cp: 3 });
    expect(checkCoins({ gp: 0, sp: -1, cp: 0 })).toMatch(/Silver/);
    expect(checkCoins({ gp: 0, sp: 0, cp: -1 })).toMatch(/Copper/);
    expect(checkCoins({ gp: 1.5, sp: 0, cp: 0 })).toMatch(/whole numbers/);
  });
});

describe("overrides", () => {
  // 1st level: a 5, -1 for a thief = 4. 2nd level: a 3, -1 = 2.
  const thief = {
    id: "k1",
    class: "thief" as const,
    xp: 1300,
    highestHitDie: 2,
    hpMax: 6,
    hpDice: [
      { id: null, cls: "thief" as const, level: 1, face: 5, gain: 4 },
      { id: "d2", cls: "thief" as const, level: 2, face: 3, gain: 2 },
    ],
  };
  const cur: OverrideCurrent = {
    str: 9, int: 12, wis: 8, dex: 14, con: 10, cha: 7,
    name: "Liz",
    alignment: "neutral",
    deity: null,
    classes: [thief],
  };
  const same = (): OverrideInput => ({
    str: 9, int: 12, wis: 8, dex: 14, con: 10, cha: 7,
    name: "Liz",
    alignment: "neutral",
    deity: "",
    hpMax: { k1: 6 },
    xp: { k1: 1300 },
    hpRecounted: false,
  });
  const plan = (input: OverrideInput) => planOverride(cur, input, "thief");

  it("refuses a save that changes nothing", () => {
    expect(plan(same())).toBe("Nothing changed.");
  });
  it("lists each change and marks abilities and maximum hit points as hand-set", () => {
    const p = plan({ ...same(), str: 13, hpMax: { k1: 9 }, deity: "Ashan", xp: { k1: 2600 } }) as OverridePlan;
    expect(p.changes.map((c) => c.field)).toEqual(["deity", "str", "hpMax", "xp:thief"]);
    expect(p.set).toEqual({ deity: "Ashan", str: 13 });
    expect(p.hpMax).toEqual({ k1: 9 });
    expect(p.xp).toEqual({ k1: 2600 });
    expect(p.manual).toEqual(["str", "hpMax"]);
  });
  it("keeps abilities within 3d6 (WW p. 5; Jay's ruling ability-range)", () => {
    expect(plan({ ...same(), str: 19 })).toMatch(/3 to 18/);
    expect(plan({ ...same(), con: 2 })).toMatch(/3 to 18/);
    expect(plan({ ...same(), dex: 12.5 })).toMatch(/whole number/);
  });
  it("keeps thieves neutral or chaotic (WW p. 9)", () => {
    expect(plan({ ...same(), alignment: "lawful" })).toMatch(/WW p. 9/);
    expect(planOverride(cur, { ...same(), alignment: "lawful" }, "fighting-man")).not.toBeTypeOf("string");
  });
  it("won't drop XP below a level whose hit die is already rolled", () => {
    // Thief level 2 starts at 1,250 XP (WW p. 9).
    expect(plan({ ...same(), xp: { k1: 1249 } })).toMatch(/level 2/);
    expect(plan({ ...same(), xp: { k1: 1250 } })).not.toBeTypeOf("string");
  });
  it("needs a name, maximum hit points of 1 or more, and XP for every class", () => {
    expect(plan({ ...same(), name: "  " })).toMatch(/name/);
    expect(plan({ ...same(), hpMax: { k1: 0 } })).toMatch(/Maximum hit points/);
    expect(plan({ ...same(), hpMax: {} })).toMatch(/Maximum hit points/);
    expect(plan({ ...same(), hpMax: { k1: 6, other: 5 } })).toBe("Unknown class");
    expect(plan({ ...same(), xp: {} })).toMatch(/Enter XP/);
    expect(plan({ ...same(), xp: { k1: 1300, other: 5 } })).toBe("Unknown class");
  });
  it("recounts maximum hit points when Constitution changes its modifier (Jay's ruling con-change-hp)", () => {
    // Con 15 gives +1: 5-1+1 = 5 (at least 3), 3-1+1 = 3.
    const up = plan({ ...same(), con: 15 }) as OverridePlan;
    expect(up.set).toEqual({ con: 15 });
    expect(up.hpMax).toEqual({ k1: 8 });
    expect(up.dieGains).toEqual([{ id: "d2", gain: 3 }]);
    expect(up.manual).toEqual(["con"]);
    // Con 3 gives -2: 5-1-2 = 2, but at least 3 at 1st level; 3-1-2 = 0, but at least 1.
    const down = plan({ ...same(), con: 3 }) as OverridePlan;
    expect(down.hpMax).toEqual({ k1: 4 });
    expect(down.dieGains).toEqual([{ id: "d2", gain: 1 }]);
    // Same modifier: nothing to recount.
    const flat = plan({ ...same(), con: 12 }) as OverridePlan;
    expect(flat.set).toEqual({ con: 12 });
    expect(flat.hpMax).toEqual({});
  });
  it("keeps a maximum Jay types over the recount", () => {
    const p = plan({ ...same(), con: 15, hpMax: { k1: 20 } }) as OverridePlan;
    expect(p.set).toEqual({ con: 15 });
    expect(p.hpMax).toEqual({ k1: 20 });
    expect(p.dieGains).toEqual([]);
  });
  it("asks Jay for the maximum when the rolls can't be recounted", () => {
    const imported = { ...cur, classes: [{ ...thief, hpDice: null }] };
    expect(planOverride(imported, { ...same(), con: 15 }, "thief")).toMatch(/can't be recounted/);
    expect((planOverride(imported, { ...same(), con: 15, hpRecounted: true }, "thief") as OverridePlan).set).toEqual({ con: 15 });
    const typed = planOverride(imported, { ...same(), con: 15, hpMax: { k1: 9 } }, "thief") as OverridePlan;
    expect(typed.set).toEqual({ con: 15 });
    expect(typed.hpMax).toEqual({ k1: 9 });
  });
  it("an empty patron clears it", () => {
    const p = planOverride({ ...cur, deity: "Ashan" }, same(), "thief") as OverridePlan;
    expect(p.set).toEqual({ deity: null });
  });

  describe("an elf, with hit points for each class (WW p. 10)", () => {
    // Fighting-man: 1st level a 4, +1 = 5. Magic-user: 1st level a 4, -1 = 3.
    const elf: OverrideCurrent = {
      ...cur,
      alignment: "lawful",
      classes: [
        { id: "fm", class: "fighting-man", xp: 2500, highestHitDie: 0, hpMax: 5, hpDice: [{ id: null, cls: "fighting-man", level: 1, face: 4, gain: 5 }] },
        { id: "mu", class: "magic-user", xp: 2500, highestHitDie: 0, hpMax: 3, hpDice: [{ id: null, cls: "magic-user", level: 1, face: 4, gain: 3 }] },
      ],
    };
    const elfInput = (): OverrideInput => ({ ...same(), alignment: "lawful", hpMax: { fm: 5, mu: 3 }, xp: { fm: 2500, mu: 2500 } });

    it("sets one class's maximum and names the class", () => {
      const p = planOverride(elf, { ...elfInput(), hpMax: { fm: 5, mu: 4 } }, "fighting-man") as OverridePlan;
      expect(p.changes.map((c) => [c.field, c.label])).toEqual([["hpMax:magic-user", "Maximum hit points (Magic-User)"]]);
      expect(p.hpMax).toEqual({ mu: 4 });
      expect(p.manual).toEqual(["hpMax"]);
    });
    it("recounts both classes for a new Constitution modifier", () => {
      // Con 15, +1: fighting-man 4+1+1 = 6; magic-user 4-1+1 = 4.
      const p = planOverride(elf, { ...elfInput(), con: 15 }, "fighting-man") as OverridePlan;
      expect(p.hpMax).toEqual({ fm: 6, mu: 4 });
    });
    it("lets a class with no hit points yet stay empty", () => {
      const unrolled = { ...elf, classes: [elf.classes[0], { ...elf.classes[1], hpMax: null, hpDice: null }] };
      const p = planOverride(unrolled, { ...elfInput(), str: 10, hpMax: { fm: 5, mu: NaN } }, "fighting-man") as OverridePlan;
      expect(p.hpMax).toEqual({});
      expect(p.set).toEqual({ str: 10 });
    });
  });
});

describe("hand-set markers", () => {
  it("merge without repeats, in a fixed order", () => {
    expect(mergeManual(["hpMax"], ["con", "str"])).toEqual(["str", "con", "hpMax"]);
    expect(mergeManual(["str"], ["str"])).toEqual(["str"]);
  });
});

describe("0 hit points and below (WW p. 6; Jay's ruling hp-below-zero)", () => {
  it("is unconscious down to minus the level, dead below it", async () => {
    const { hpCondition } = await import("@/lib/rules/overrides");
    expect(hpCondition(1, 3)).toBe("up");
    expect(hpCondition(0, 3)).toBe("unconscious");
    expect(hpCondition(-3, 3)).toBe("unconscious");
    expect(hpCondition(-4, 3)).toBe("dead");
    expect(hpCondition(-9, null)).toBe("unconscious");
  });
});

describe("abilities (WW pp. 5, 11; M&M p. 11)", () => {
  it("Int 6 or below can't read or write (Jay's ruling low-int-literacy)", async () => {
    const { canReadAndWrite } = await import("@/lib/rules/abilities");
    expect([3, 4, 6, 7, 18].map(canReadAndWrite)).toEqual([false, false, false, true, true]);
    expect(canReadAndWrite(null)).toBeNull();
  });
  it("survive adversity by Constitution (table ruling survive-adversity, 25 Nov 2026)", async () => {
    const { surviveAdversity } = await import("@/lib/rules/abilities");
    const cons = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 18];
    expect(cons.map(surviveAdversity)).toEqual([0, 0, 0, 0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 100, 100]);
    expect(surviveAdversity(null)).toBeNull();
  });
});
