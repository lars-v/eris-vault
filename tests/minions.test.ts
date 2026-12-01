import { describe, expect, it } from "vitest";
import { can, type Viewer } from "@/lib/roles";
import {
  assignmentProblem,
  bandRange,
  belowHenchmanLevel,
  checkLoyalty,
  formatLoyalty,
  initialLoyalty,
  LOYALTY_TABLE,
  loyaltyBand,
  wouldLoop,
} from "@/lib/rules/minions";

describe("a new minion's loyalty (WW pp. 6, 14, 15)", () => {
  it("is the master's Charisma bonus or penalty from the WW p. 5 table", () => {
    expect(initialLoyalty(3)).toBe(-2);
    expect(initialLoyalty(6)).toBe(-1);
    expect(initialLoyalty(7)).toBe(0);
    expect(initialLoyalty(14)).toBe(0);
    expect(initialLoyalty(15)).toBe(1);
    expect(initialLoyalty(18)).toBe(2);
  });
});

describe("the Retainer Loyalty Table (WW p. 15)", () => {
  it("names each band as printed", () => {
    expect(loyaltyBand(-20).fidelity).toBe("Hostile");
    expect(loyaltyBand(-7).fidelity).toBe("Hostile");
    expect(loyaltyBand(-6).fidelity).toBe("Disloyal");
    expect(loyaltyBand(-4).fidelity).toBe("Disloyal");
    expect(loyaltyBand(-3).fidelity).toBe("Minimal loyalty");
    expect(loyaltyBand(-1).fidelity).toBe("Minimal loyalty");
    expect(loyaltyBand(0).fidelity).toBe("Loyal");
    expect(loyaltyBand(3).fidelity).toBe("Loyal");
    expect(loyaltyBand(4).fidelity).toBe("Great loyalty");
    expect(loyaltyBand(6).fidelity).toBe("Great loyalty");
    expect(loyaltyBand(7).fidelity).toBe("Fanatic loyalty");
    expect(loyaltyBand(20).fidelity).toBe("Fanatic loyalty");
  });

  it("gives each band's range as printed", () => {
    expect(LOYALTY_TABLE.map(bandRange)).toEqual(["+7 or more", "+4 to +6", "0 to +3", "−1 to −3", "−4 to −6", "−7 or less"]);
  });

  it("reads scores like modifiers", () => {
    expect(formatLoyalty(1)).toBe("+1");
    expect(formatLoyalty(0)).toBe("0");
    expect(formatLoyalty(-2)).toBe("−2");
  });

  it("Jay's score is a whole number within the vault's limit", () => {
    expect(checkLoyalty(-7)).toBe(-7);
    expect(checkLoyalty(1.5)).toMatch(/whole number/);
    expect(checkLoyalty(NaN)).toMatch(/whole number/);
    expect(checkLoyalty(21)).toMatch(/between/);
  });
});

describe("henchmen rarely serve below 4th level (WW p. 13; pending minion-master-level)", () => {
  it("notes a master below 4th in every class", () => {
    expect(belowHenchmanLevel([3])).toBe(true);
    expect(belowHenchmanLevel([4])).toBe(false);
    // An elf counts its higher class (WW p. 10).
    expect(belowHenchmanLevel([2, 4])).toBe(false);
    // No class yet: nothing to note.
    expect(belowHenchmanLevel([])).toBe(false);
  });
});

describe("pairing two characters", () => {
  // grub serves liz; liz serves no one.
  const masterOf = new Map<string, string | null>([
    ["liz", null],
    ["grub", "liz"],
    ["pip", "grub"],
    ["raz", null],
  ]);
  const ch = (id: string, cha: number | null = 12) => ({ id, name: id, cha, masterId: masterOf.get(id) ?? null });

  it("finds loops through any number of minions", () => {
    expect(wouldLoop("liz", "grub", masterOf)).toBe(true);
    expect(wouldLoop("liz", "pip", masterOf)).toBe(true);
    expect(wouldLoop("raz", "pip", masterOf)).toBe(false);
    expect(wouldLoop("pip", "raz", masterOf)).toBe(false);
  });

  it("allows a free character to serve anyone with Charisma", () => {
    expect(assignmentProblem(ch("raz"), ch("liz"), masterOf)).toBeNull();
    // A minion's minion: the books don't forbid it.
    expect(assignmentProblem(ch("raz"), ch("pip"), masterOf)).toBeNull();
  });

  it("refuses itself, a repeat, a loop, and a master with no Charisma", () => {
    expect(assignmentProblem(ch("liz"), ch("liz"), masterOf)).toMatch(/its own minion/);
    expect(assignmentProblem(ch("grub"), ch("liz"), masterOf)).toMatch(/already serves liz/);
    expect(assignmentProblem(ch("liz"), ch("pip"), masterOf)).toMatch(/pip already serves liz/);
    expect(assignmentProblem(ch("raz"), ch("liz", null), masterOf)).toMatch(/no Charisma yet/);
  });
});

describe("who can pair characters", () => {
  const player: Viewer = { userId: "p1", role: "player", status: "active", railwayAdmin: false };
  const gm: Viewer = { userId: "jay", role: "gm", status: "active", railwayAdmin: false };
  const admin: Viewer = { userId: "lars", role: "admin", status: "active", railwayAdmin: true };
  const blocked: Viewer = { ...player, status: "blocked" };
  const mine = { ownerId: "p1", status: "approved" as const };
  const mineDraft = { ownerId: "p1", status: "draft" as const };
  const theirs = { ownerId: "p2", status: "approved" as const };

  it("a player pairs only their own characters, at any status", () => {
    expect(can.assignMinion(player, mineDraft, mine)).toBe(true);
    expect(can.assignMinion(player, mine, theirs)).toBe(false);
    expect(can.assignMinion(player, theirs, mine)).toBe(false);
    expect(can.assignMinion(blocked, mine, mine)).toBe(false);
  });

  it("Jay and admins pair any two", () => {
    expect(can.assignMinion(gm, theirs, mine)).toBe(true);
    expect(can.assignMinion(admin, theirs, mine)).toBe(true);
  });

  it("the player who owns either side may end the service", () => {
    expect(can.releaseMinion(player, mine, theirs)).toBe(true);
    expect(can.releaseMinion(player, theirs, mine)).toBe(true);
    expect(can.releaseMinion(player, theirs, theirs)).toBe(false);
    // A deleted master leaves only the minion's side.
    expect(can.releaseMinion(player, theirs, null)).toBe(false);
    expect(can.releaseMinion(gm, theirs, theirs)).toBe(true);
  });

  it("only Jay and admins change loyalty (WW p. 15)", () => {
    expect(can.setLoyalty(player)).toBe(false);
    expect(can.setLoyalty(gm)).toBe(true);
    expect(can.setLoyalty(admin)).toBe(true);
  });
});
