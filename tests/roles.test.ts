import { describe, expect, it } from "vitest";
import { can, canChangeAccount, effectiveRole, parseAdminIds, type Viewer } from "@/lib/roles";
import { claimExpiry, hashClaimCode, hashesMatch, isClaimUsable, newClaimCode } from "@/lib/claim";

const player: Viewer = { userId: "p1", role: "player", status: "active", railwayAdmin: false };
const other: Viewer = { userId: "p2", role: "player", status: "active", railwayAdmin: false };
const gm: Viewer = { userId: "jay", role: "gm", status: "active", railwayAdmin: false };
const admin: Viewer = { userId: "lars", role: "admin", status: "active", railwayAdmin: true };
const blocked: Viewer = { userId: "x", role: "player", status: "blocked", railwayAdmin: false };

const own = { ownerId: "p1", status: "approved" as const };
const ownDraft = { ownerId: "p1", status: "draft" as const };
const ownSubmitted = { ownerId: "p1", status: "submitted" as const };

describe("ADMIN_GITHUB_IDS", () => {
  it("keeps only numeric ids", () => {
    expect([...parseAdminIds("50210434, abc, 12")]).toEqual(["50210434", "12"]);
    expect(parseAdminIds(undefined).size).toBe(0);
  });
  it("a Railway-listed admin is admin whatever the stored role", () => {
    expect(effectiveRole("player", true)).toBe("admin");
    expect(effectiveRole("gm", false)).toBe("gm");
  });
});

describe("who can do what (plan: Who can do what)", () => {
  it("everyone active can read every sheet; blocked accounts can't", () => {
    expect(can.viewSheet(other)).toBe(true);
    expect(can.viewSheet(blocked)).toBe(false);
  });
  it("players take a character on Jay's account; not an admin's or a player's, and Jay and admins use Give", () => {
    const jays = { ownerId: "jay", ownerIsGm: true };
    const others = { ownerId: "p2", ownerIsGm: false };
    const lars = { ownerId: "lars", ownerIsGm: false };
    expect(can.takeCharacter(player, jays)).toBe(true);
    expect(can.takeCharacter(player, others)).toBe(false);
    expect(can.takeCharacter(player, lars)).toBe(false);
    expect(can.takeCharacter(blocked, jays)).toBe(false);
    expect(can.takeCharacter(gm, jays)).toBe(false);
    expect(can.takeCharacter(admin, { ownerId: "jay", ownerIsGm: true })).toBe(false);
  });
  it("only Jay and admins give a character to someone else", () => {
    expect(can.giveCharacter(gm)).toBe(true);
    expect(can.giveCharacter(admin)).toBe(true);
    expect(can.giveCharacter(player)).toBe(false);
    expect(can.giveCharacter({ ...gm, status: "blocked" })).toBe(false);
  });
  it("owners edit play state; others can't", () => {
    expect(can.editPlayState(player, own)).toBe(true);
    expect(can.editPlayState(other, own)).toBe(false);
    expect(can.editPlayState(gm, own)).toBe(true);
    expect(can.editPlayState(admin, own)).toBe(true);
  });
  it("owners, Jay and admins change a character's picture at any status; others can't", () => {
    expect(can.editPortrait(player, ownDraft)).toBe(true);
    expect(can.editPortrait(player, own)).toBe(true);
    expect(can.editPortrait(other, own)).toBe(false);
    expect(can.editPortrait(gm, ownSubmitted)).toBe(true);
    expect(can.editPortrait(admin, own)).toBe(true);
    expect(can.editPortrait(blocked, own)).toBe(false);
  });
  it("owners, Jay and admins edit spells; other players and blocked accounts can't", () => {
    expect(can.editSpells(player, own)).toBe(true);
    expect(can.editSpells(other, own)).toBe(false);
    expect(can.editSpells(gm, own)).toBe(true);
    expect(can.editSpells(admin, own)).toBe(true);
    expect(can.editSpells(blocked, own)).toBe(false);
  });
  it("players delete their own characters until Jay approves; GM and admin delete any", () => {
    expect(can.deleteCharacter(player, ownDraft)).toBe(true);
    expect(can.deleteCharacter(player, ownSubmitted)).toBe(true);
    expect(can.deleteCharacter(player, own)).toBe(false);
    expect(can.deleteCharacter(other, ownSubmitted)).toBe(false);
    expect(can.deleteCharacter(gm, own)).toBe(true);
    expect(can.deleteCharacter(admin, own)).toBe(true);
  });
  it("players build their own characters until Jay approves; GM and admin build any", () => {
    expect(can.editCoreStats(player, ownDraft)).toBe(true);
    expect(can.editCoreStats(player, ownSubmitted)).toBe(true);
    expect(can.editCoreStats(player, own)).toBe(false);
    expect(can.editCoreStats(other, ownSubmitted)).toBe(false);
    expect(can.editCoreStats(blocked, ownSubmitted)).toBe(false);
    expect(can.editCoreStats(gm, own)).toBe(true);
    expect(can.editCoreStats(admin, own)).toBe(true);
  });
  it("owners change XP on an approved character; Jay and admins on submitted ones too", () => {
    expect(can.editXp(player, own)).toBe(true);
    expect(can.editXp(player, ownSubmitted)).toBe(false);
    expect(can.editXp(player, ownDraft)).toBe(false);
    expect(can.editXp(other, own)).toBe(false);
    expect(can.editXp(gm, ownSubmitted)).toBe(true);
    expect(can.editXp(admin, own)).toBe(true);
    expect(can.editXp(blocked, { ownerId: "x", status: "approved" })).toBe(false);
  });
  it("level drain, approvals, rulings and blocking are GM or admin only", () => {
    for (const fn of [can.drainLevels, can.approve, can.editRulings, can.blockAccounts, can.readAuditLog]) {
      expect(fn(player)).toBe(false);
      expect(fn(gm)).toBe(true);
      expect(fn(admin)).toBe(true);
    }
  });
  it("roles and settings are admin only", () => {
    for (const fn of [can.manageGms, can.manageAdmins, can.settings]) {
      expect(fn(gm)).toBe(false);
      expect(fn(admin)).toBe(true);
    }
  });
  it("nobody can change the Railway-listed admin from inside the app", () => {
    expect(canChangeAccount(admin, { userId: "lars", railwayAdmin: true })).toBe(false);
    expect(canChangeAccount(admin, { userId: "jay", railwayAdmin: false })).toBe(true);
    expect(canChangeAccount(gm, { userId: "p1", railwayAdmin: false })).toBe(false);
  });
});

describe("GM claim codes", () => {
  it("only the hash is compared, and it matches its own code", () => {
    const code = newClaimCode();
    expect(code.length).toBeGreaterThanOrEqual(32);
    expect(hashesMatch(hashClaimCode(code), hashClaimCode(code))).toBe(true);
    expect(hashesMatch(hashClaimCode(code), hashClaimCode(code + "x"))).toBe(false);
  });
  it("expires after 48 hours and works once", () => {
    const now = new Date("2026-11-01T12:00:00Z");
    const exp = claimExpiry(now);
    expect(exp.toISOString()).toBe("2026-11-03T12:00:00.000Z");
    expect(isClaimUsable({ expiresAt: exp, usedAt: null }, now)).toBe(true);
    expect(isClaimUsable({ expiresAt: exp, usedAt: now }, now)).toBe(false);
    expect(isClaimUsable({ expiresAt: exp, usedAt: null }, new Date("2026-11-03T12:00:01Z"))).toBe(false);
  });
});
