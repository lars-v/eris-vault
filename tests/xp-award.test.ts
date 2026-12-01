import { describe, expect, it } from "vitest";
import { can, type Viewer } from "@/lib/roles";
import { awardCeiling, awardTooBig } from "@/lib/rules/levelup";
import {
  awardTotal,
  equalShares,
  formatCenti,
  hitDiceLabel,
  monsterLineXp,
  monsterXp,
  NO_TREASURE,
  parseAward,
  sharesTooBig,
  treasureCenti,
} from "@/lib/rules/xp-award";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const K = "00000000-0000-4000-8000-0000000000c1";

describe("monster XP (WW p. 12)", () => {
  it("is 100 per hit die up to 8, and 25 per plus", () => {
    expect(monsterXp(1)).toBe(100);
    expect(monsterXp(4)).toBe(400);
    expect(monsterXp(8)).toBe(800);
    expect(monsterXp(2, 1)).toBe(225);
    expect(monsterXp(4, 1)).toBe(425);
    expect(monsterXp(8, 3)).toBe(875);
  });

  it("is 50 for less than 1 hit die", () => {
    expect(monsterXp(0)).toBe(50);
  });

  it("follows the table above 8 hit dice", () => {
    expect([9, 10, 11, 12, 13, 14, 15].map((hd) => monsterXp(hd))).toEqual([1100, 1400, 1700, 2000, 2300, 2600, 3000]);
  });

  it("adds 1,000 for each hit die beyond 15", () => {
    expect(monsterXp(16)).toBe(4000);
    expect(monsterXp(20)).toBe(8000);
  });

  it("takes plusses only from 1 to 8 hit dice (pending monster-xp-hit-dice)", () => {
    expect(() => monsterXp(9, 2)).toThrow(/8 hit dice/);
    expect(() => monsterXp(0, 1)).toThrow(/8 hit dice/);
  });

  it("refuses hit dice that aren't whole", () => {
    expect(() => monsterXp(-1)).toThrow(RangeError);
    expect(() => monsterXp(2.5)).toThrow(RangeError);
  });

  it("counts a line as base plus Jay's extra, times how many", () => {
    expect(monsterLineXp({ count: 6, hd: 1, plusses: 0, extra: 0 })).toBe(600);
    expect(monsterLineXp({ count: 2, hd: 3, plusses: 0, extra: 150 })).toBe(900);
  });

  it("labels hit dice as the books write them", () => {
    expect(hitDiceLabel(0)).toBe("Less than 1");
    expect(hitDiceLabel(2, 1)).toBe("2+1");
    expect(hitDiceLabel(11)).toBe("11");
  });
});

describe("treasure XP (WW pp. 12, 58)", () => {
  it("is 1 XP per gold piece, with 10 sp or 100 cp to the gold piece", () => {
    expect(treasureCenti({ ...NO_TREASURE, gp: 250 })).toBe(25000);
    expect(treasureCenti({ ...NO_TREASURE, sp: 30 })).toBe(300);
    expect(treasureCenti({ ...NO_TREASURE, cp: 7 })).toBe(7);
  });

  it("adds gems and jewelry at their gold value, and the magic item XP Jay gives", () => {
    expect(treasureCenti({ gp: 100, sp: 0, cp: 0, gems: 500, magic: 1000 })).toBe(160000);
  });
});

describe("an adventure's total", () => {
  it("adds monsters and treasure, keeping fractions of an XP", () => {
    const t = awardTotal({
      monsters: [
        { what: "Orcs", count: 6, hd: 1, plusses: 0, extra: 0 },
        { what: "Ogre", count: 1, hd: 4, plusses: 1, extra: 0 },
      ],
      treasure: { gp: 300, sp: 45, cp: 0, gems: 0, magic: 0 },
    });
    expect(t).toEqual({ monsters: 102500, treasure: 30450, total: 132950 });
    expect(formatCenti(t.total)).toBe("1,329.5");
  });

  it("formats hundredths of an XP", () => {
    expect(formatCenti(0)).toBe("0");
    expect(formatCenti(123400)).toBe("1,234");
    expect(formatCenti(123407)).toBe("1,234.07");
    expect(formatCenti(123450)).toBe("1,234.5");
  });
});

describe("equal shares (only a shortcut; pending xp-shares)", () => {
  it("gives whole shares and shows what is left over", () => {
    expect(equalShares(100000, 4)).toEqual({ each: 250, leftOver: 0 });
    expect(equalShares(100000, 3)).toEqual({ each: 333, leftOver: 100 });
    expect(equalShares(132950, 3)).toEqual({ each: 443, leftOver: 50 });
  });

  it("gives nothing to nobody", () => {
    expect(equalShares(5000, 0)).toEqual({ each: 0, leftOver: 5000 });
  });
});

describe("shares against the total", () => {
  it("may come to the total or less, never more", () => {
    expect(sharesTooBig(100000, [{ amount: 500 }, { amount: 500 }])).toBeNull();
    expect(sharesTooBig(100050, [{ amount: 1000 }])).toBeNull();
    expect(sharesTooBig(100050, [{ amount: 1001 }])).toMatch(/1,001 XP, more than the 1,000.5 XP/);
  });
});

describe("one award, one level (Jay's ruling one-level-per-adventure; M&M p. 18)", () => {
  it("stops one short of the level after next", () => {
    // M&M p. 18: "say 3,999 if the character began with 0".
    expect(awardCeiling("human", "fighting-man", 0)).toBe(3999);
    expect(awardCeiling("human", "fighting-man", 2500)).toBe(7999);
    expect(awardCeiling("elf", "magic-user", 5000)).toBe(19999);
  });

  it("has no ceiling where two levels can't be gained", () => {
    // Halfling fighting-men stop at 5th (WW p. 10); 4th level is 8,000 XP.
    expect(awardCeiling("halfling", "fighting-man", 8000)).toBeNull();
    expect(awardCeiling("human", "cleric", 200000)).toBeNull();
  });

  it("agrees with awardTooBig", () => {
    for (const xp of [0, 1999, 2000, 3999, 6000, 50000]) {
      const most = awardCeiling("human", "thief", xp);
      if (most === null) continue;
      expect(awardTooBig("human", "thief", xp, most)).toBeNull();
      expect(awardTooBig("human", "thief", xp, most + 1)).not.toBeNull();
    }
  });
});

describe("reading the award page", () => {
  const good = {
    note: "  Session 14,  the sunken temple ",
    monsters: [{ what: "Orcs", count: 6, hd: 1, plusses: 0, extra: 0 }],
    treasure: { gp: 300, sp: 0, cp: 0, gems: 0, magic: 0 },
    shares: [
      { characterId: A, classId: K, amount: 300 },
      { characterId: B, classId: K, amount: 300 },
    ],
  };

  it("keeps a good award, tidying the note", () => {
    const a = parseAward(good);
    expect(a.note).toBe("Session 14, the sunken temple");
    expect(a.shares).toHaveLength(2);
  });

  it("needs a note and at least one character", () => {
    expect(() => parseAward({ ...good, note: " " })).toThrow(/what the award is for/);
    expect(() => parseAward({ ...good, shares: [] })).toThrow(/at least one character/);
  });

  it("gives each character one share at most", () => {
    expect(() => parseAward({ ...good, shares: [good.shares[0], good.shares[0]] })).toThrow(/one share/);
  });

  it("refuses shares under 1 XP, fractions and plusses above 8 hit dice", () => {
    expect(() => parseAward({ ...good, shares: [{ characterId: A, classId: K, amount: 0 }] })).toThrow(/Each share/);
    expect(() => parseAward({ ...good, treasure: { ...good.treasure, gp: 1.5 } })).toThrow(/Gold pieces/);
    expect(() => parseAward({ ...good, monsters: [{ what: "", count: 1, hd: 9, plusses: 2, extra: 0 }] })).toThrow(/plusses count only/);
  });

  it("refuses ids that aren't ids", () => {
    expect(() => parseAward({ ...good, shares: [{ characterId: "x", classId: K, amount: 1 }] })).toThrow(/Unknown character/);
  });
});

describe("who can award XP", () => {
  const base = { status: "active" as const, railwayAdmin: false };
  it("Jay and admins only", () => {
    expect(can.awardXp({ ...base, userId: "p", role: "player" } as Viewer)).toBe(false);
    expect(can.awardXp({ ...base, userId: "j", role: "gm" } as Viewer)).toBe(true);
    expect(can.awardXp({ ...base, userId: "l", role: "admin" } as Viewer)).toBe(true);
    expect(can.awardXp({ ...base, status: "blocked", userId: "j", role: "gm" } as Viewer)).toBe(false);
  });
});
