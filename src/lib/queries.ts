import "server-only";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import {
  accounts,
  auditLog,
  characterClasses,
  characterPortraits,
  characters,
  hitDice,
  inventory,
  profiles,
  rollGrants,
  rolls,
  rulings,
  sheetChanges,
  sheetUploads,
  storedSpellEvents,
  temporaryChanges,
  users,
  type CharacterClass,
  type CharacterStatus,
  type Race,
} from "@/db/schema";
import { parseAdminIds } from "@/lib/roles";
import { cappedLevelFor, countedHpLevel, levelsToRoll } from "@/lib/rules/advancement";
import { belowHenchmanLevel, initialLoyalty, wouldLoop, type MinionChoice } from "@/lib/rules/minions";
import { HISTORY_SHOWN } from "@/lib/rules/history";
import { amountsFor, scoreNow } from "@/lib/rules/temporary";

/**
 * The changes for a time in force on these characters (src/lib/rules/temporary.ts),
 * for bonusScores. Pass the open transaction to read inside it.
 */
export async function openTempChanges(ids: string[], exec: Pick<typeof db, "select"> = db) {
  if (ids.length === 0) return [];
  return exec
    .select({ characterId: temporaryChanges.characterId, ability: temporaryChanges.ability, amount: temporaryChanges.amount })
    .from(temporaryChanges)
    .where(and(inArray(temporaryChanges.characterId, ids), isNull(temporaryChanges.endedAt)));
}

/** The picture's link, versioned by upload time so browsers can cache it (src/app/api/portraits). */
function portraitUrl(characterId: string, updatedAt: Date | null) {
  return updatedAt ? `/api/portraits/${characterId}?v=${updatedAt.getTime()}` : null;
}

/** The same table again, for the character a minion serves. */
const masters = alias(characters, "master");

/** Jay's account: the GM role stored in profiles, and not an admin listed on Railway (like isGmAccount). */
export async function gmAccountIds(): Promise<Set<string>> {
  const adminIds = [...parseAdminIds(process.env.ADMIN_GITHUB_IDS)];
  const [gms, listed] = await Promise.all([
    db.select({ userId: profiles.userId }).from(profiles).where(eq(profiles.role, "gm")),
    adminIds.length
      ? db
          .select({ userId: accounts.userId })
          .from(accounts)
          .where(and(eq(accounts.provider, "github"), inArray(accounts.providerAccountId, adminIds)))
      : [],
  ]);
  const admins = new Set(listed.map((r) => r.userId));
  return new Set(gms.map((r) => r.userId).filter((id) => !admins.has(id)));
}

export async function listCharacters() {
  const rows = await db
    .select({
      id: characters.id,
      name: characters.name,
      race: characters.race,
      alignment: characters.alignment,
      status: characters.status,
      hpCurrent: characters.hpCurrent,
      hpMax: characters.hpMax,
      dex: characters.dex,
      int: characters.int,
      deity: characters.deity,
      ownerId: characters.ownerId,
      ownerName: users.name,
      importFlagCount: characters.importFlags,
      cls: characterClasses.class,
      xp: characterClasses.xp,
      portraitAt: characterPortraits.updatedAt,
      // The character this one serves as a minion (WW pp. 12-15).
      masterId: masters.id,
      masterName: masters.name,
    })
    .from(characters)
    .innerJoin(users, eq(users.id, characters.ownerId))
    .leftJoin(characterPortraits, eq(characterPortraits.characterId, characters.id))
    .leftJoin(masters, and(eq(masters.id, characters.masterId), isNull(masters.deletedAt)))
    .leftJoin(
      characterClasses,
      and(eq(characterClasses.characterId, characters.id), eq(characterClasses.active, true)),
    )
    .where(isNull(characters.deletedAt))
    .orderBy(asc(characters.name));
  // What armor class (WW pp. 17, 19) and the food carried (src/lib/rules/supplies.ts) need from each character's gear.
  const gear = rows.length
    ? await db
        .select({
          characterId: inventory.characterId,
          name: inventory.name,
          catalogKey: inventory.catalogKey,
          location: inventory.location,
          isMagic: inventory.isMagic,
          magicBonus: inventory.magicBonus,
          isSpellFocus: inventory.isSpellFocus,
          quantity: inventory.quantity,
          used: inventory.used,
          consumable: inventory.consumable,
        })
        .from(inventory)
        .where(inArray(inventory.characterId, rows.map((r) => r.id)))
    : [];
  // The latest stored-spell event per character and slot, for the staff badge (WW p. 7).
  const staffEvents = rows.length
    ? await db
        .selectDistinctOn([storedSpellEvents.characterId, storedSpellEvents.slot], {
          characterId: storedSpellEvents.characterId,
          slot: storedSpellEvents.slot,
          spell: storedSpellEvents.spell,
          action: storedSpellEvents.action,
          inventoryId: storedSpellEvents.inventoryId,
          createdAt: storedSpellEvents.createdAt,
        })
        .from(storedSpellEvents)
        .where(inArray(storedSpellEvents.characterId, rows.map((r) => r.id)))
        .orderBy(storedSpellEvents.characterId, storedSpellEvents.slot, desc(storedSpellEvents.createdAt))
    : [];
  const changes = await openTempChanges(rows.map((r) => r.id));
  const gmIds = await gmAccountIds();
  return rows.map((r) => {
    const mine = changes.filter((ch) => ch.characterId === r.id);
    return {
      ...r,
      importFlagCount: r.importFlagCount.length,
      // On Jay's account, so free for a player to take (characters/owner-actions.ts).
      ownerIsGm: gmIds.has(r.ownerId),
      portrait: portraitUrl(r.id, r.portraitAt),
      items: gear.filter((g) => g.characterId === r.id),
      staffEvents: staffEvents.filter((e) => e.characterId === r.id),
      // Dexterity and Intelligence with their changes for a time, for armor class (table decision temporary-scores).
      bonusDex: r.dex === null ? null : scoreNow(r.dex, amountsFor(mine, "dex")).changed,
      bonusInt: r.int === null ? null : scoreNow(r.int, amountsFor(mine, "int")).changed,
    };
  });
}

export async function getCharacter(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [c] = await db
    .select()
    .from(characters)
    .where(and(eq(characters.id, id), isNull(characters.deletedAt)))
    .limit(1);
  if (!c) return null;
  const [owner] = await db.select({ name: users.name }).from(users).where(eq(users.id, c.ownerId));
  const [pic] = await db
    .select({ updatedAt: characterPortraits.updatedAt })
    .from(characterPortraits)
    .where(eq(characterPortraits.characterId, id));
  // The class being played first, then the elf's other (WW p. 10).
  const classes = (await db.select().from(characterClasses).where(eq(characterClasses.characterId, id))).sort(
    (a, b) => Number(b.active) - Number(a.active) || a.class.localeCompare(b.class),
  );
  const items = await db
    .select()
    .from(inventory)
    .where(eq(inventory.characterId, id))
    .orderBy(asc(inventory.name));
  const [characterRolls, grants, levelDice, staffEvents, tempChanges] = await Promise.all([
    listRolls({ characterId: id }),
    openGrants(id),
    db
      .select({ id: hitDice.id, class: hitDice.class, level: hitDice.level, gain: hitDice.gain, lostAt: hitDice.lostAt, dice: rolls.dice, total: rolls.totals, formula: rolls.formula })
      .from(hitDice)
      // From 10th level hit points are a fixed amount with no roll (WW pp. 7-9).
      .leftJoin(rolls, eq(rolls.id, hitDice.rollId))
      .where(eq(hitDice.characterId, id))
      .orderBy(asc(hitDice.level), asc(hitDice.createdAt)),
    db
      .select({
        slot: storedSpellEvents.slot,
        spell: storedSpellEvents.spell,
        action: storedSpellEvents.action,
        inventoryId: storedSpellEvents.inventoryId,
        note: storedSpellEvents.note,
        createdAt: storedSpellEvents.createdAt,
        actorName: users.name,
      })
      .from(storedSpellEvents)
      .leftJoin(users, eq(users.id, storedSpellEvents.actorId))
      .where(eq(storedSpellEvents.characterId, id))
      .orderBy(desc(storedSpellEvents.createdAt)),
    // Scores changed for a time, while in force (src/lib/rules/temporary.ts).
    db
      .select({
        id: temporaryChanges.id,
        ability: temporaryChanges.ability,
        amount: temporaryChanges.amount,
        reason: temporaryChanges.reason,
        createdAt: temporaryChanges.createdAt,
        addedByName: users.name,
      })
      .from(temporaryChanges)
      .leftJoin(users, eq(users.id, temporaryChanges.addedBy))
      .where(and(eq(temporaryChanges.characterId, id), isNull(temporaryChanges.endedAt)))
      .orderBy(asc(temporaryChanges.createdAt)),
  ]);
  const abilityRoll = c.abilityRollId ? characterRolls.find((r) => r.id === c.abilityRollId) ?? null : null;
  const { master, minions } = await minionLinks(c);
  return { ...c, ownerName: owner?.name ?? null, portrait: portraitUrl(id, pic?.updatedAt ?? null), classes, items, rolls: characterRolls, grants, abilityRoll, levelDice, staffEvents, tempChanges, master, minions };
}

/** Each class's level, the one being played first (WW pp. 7-10). */
async function classLevels(ids: string[], race: (id: string) => Parameters<typeof cappedLevelFor>[0]) {
  if (ids.length === 0) return new Map<string, { cls: CharacterClass; level: number; active: boolean }[]>();
  const rows = await db
    .select({ characterId: characterClasses.characterId, cls: characterClasses.class, xp: characterClasses.xp, active: characterClasses.active })
    .from(characterClasses)
    .where(inArray(characterClasses.characterId, ids));
  const out = new Map<string, { cls: CharacterClass; level: number; active: boolean }[]>();
  for (const r of rows.sort((a, b) => Number(b.active) - Number(a.active))) {
    const list = out.get(r.characterId) ?? [];
    list.push({ cls: r.cls, level: cappedLevelFor(race(r.characterId), r.cls, r.xp).level, active: r.active });
    out.set(r.characterId, list);
  }
  return out;
}

/**
 * Who a character serves and who serves it (minions, WW pp. 12-15). A deleted
 * character is neither.
 */
async function minionLinks(c: { id: string; masterId: string | null }) {
  const [masterRows, minionRows] = await Promise.all([
    c.masterId
      ? db
          .select({ id: characters.id, name: characters.name, ownerId: characters.ownerId, ownerName: users.name, status: characters.status })
          .from(characters)
          .innerJoin(users, eq(users.id, characters.ownerId))
          .where(and(eq(characters.id, c.masterId), isNull(characters.deletedAt)))
      : [],
    db
      .select({
        id: characters.id,
        name: characters.name,
        race: characters.race,
        status: characters.status,
        ownerId: characters.ownerId,
        ownerName: users.name,
        hpCurrent: characters.hpCurrent,
        hpMax: characters.hpMax,
        loyalty: characters.loyalty,
      })
      .from(characters)
      .innerJoin(users, eq(users.id, characters.ownerId))
      .where(and(eq(characters.masterId, c.id), isNull(characters.deletedAt)))
      .orderBy(asc(characters.name)),
  ]);
  const levels = await classLevels(
    minionRows.map((m) => m.id),
    (id) => minionRows.find((m) => m.id === id)?.race ?? null,
  );
  return {
    master: masterRows[0] ?? null,
    minions: minionRows.map((m) => ({ ...m, loyalty: m.loyalty ?? 0, classes: levels.get(m.id) ?? [] })),
  };
}

/**
 * The characters that could pair with this one, both ways: masters it could
 * serve, and characters that could become its minions. Players see only their
 * own characters (can.assignMinion); Jay and admins see everyone's. A master
 * needs Charisma, since the minion's loyalty starts from it (WW p. 15), and no
 * pairing may close a loop. A character already serving someone isn't offered
 * as a minion: it is let go first.
 */
export async function minionChoices(c: { id: string; masterId: string | null }, viewer: { userId: string; staff: boolean }) {
  const all = await db
    .select({
      id: characters.id,
      name: characters.name,
      ownerId: characters.ownerId,
      ownerName: users.name,
      race: characters.race,
      cha: characters.cha,
      masterId: characters.masterId,
    })
    .from(characters)
    .innerJoin(users, eq(users.id, characters.ownerId))
    .where(isNull(characters.deletedAt))
    .orderBy(asc(users.name), asc(characters.name));
  const masterOf = new Map(all.map((r) => [r.id, r.masterId]));
  const self = all.find((r) => r.id === c.id);
  const levels = await classLevels(
    all.map((r) => r.id),
    (id) => all.find((r) => r.id === id)?.race ?? null,
  );
  const below = (id: string) => belowHenchmanLevel((levels.get(id) ?? []).map((k) => k.level));
  // A master's Charisma with its changes for a time, as pairing uses it (table decision temporary-scores).
  const changes = await openTempChanges(all.map((r) => r.id));
  const chaOf = (r: { id: string; cha: number | null }) =>
    r.cha === null ? null : scoreNow(r.cha, amountsFor(changes.filter((ch) => ch.characterId === r.id), "cha")).changed;
  // A master whose master was deleted serves no one.
  const serving = (r: { masterId: string | null }) => r.masterId !== null && masterOf.has(r.masterId);
  const others = all.filter((r) => r.id !== c.id && (viewer.staff || r.ownerId === viewer.userId));

  const toServe: MinionChoice[] = others
    .filter((r) => r.cha !== null && !wouldLoop(c.id, r.id, masterOf))
    .map((r) => ({ id: r.id, name: r.name, ownerName: r.ownerName, loyalty: initialLoyalty(chaOf(r)!), belowLevel: below(r.id) }));
  const toTake: MinionChoice[] =
    self && self.cha !== null
      ? others
          .filter((r) => !serving(r) && !wouldLoop(r.id, c.id, masterOf))
          .map((r) => ({ id: r.id, name: r.name, ownerName: r.ownerName, loyalty: initialLoyalty(chaOf(self)!), belowLevel: below(c.id) }))
      : [];
  return { masters: toServe, minions: toTake };
}

/** Every roll, newest first. Rolls are insert-only, so this is the full record. */
export async function listRolls(opts: { characterId?: string; limit?: number } = {}) {
  const q = db
    .select({
      id: rolls.id,
      purpose: rolls.purpose,
      formula: rolls.formula,
      dice: rolls.dice,
      totals: rolls.totals,
      createdAt: rolls.createdAt,
      rollerName: users.name,
      characterId: rolls.characterId,
      characterName: characters.name,
      characterDeleted: characters.deletedAt,
    })
    .from(rolls)
    .innerJoin(users, eq(users.id, rolls.userId))
    .leftJoin(characters, eq(characters.id, rolls.characterId))
    .where(opts.characterId ? eq(rolls.characterId, opts.characterId) : undefined)
    .orderBy(desc(rolls.createdAt))
    .limit(opts.limit ?? 200);
  return q;
}

export async function openGrants(characterId: string) {
  return db
    .select({ id: rollGrants.id, purpose: rollGrants.purpose, reason: rollGrants.reason, grantedByName: users.name })
    .from(rollGrants)
    .innerJoin(users, eq(users.id, rollGrants.grantedBy))
    .where(and(eq(rollGrants.characterId, characterId), isNull(rollGrants.usedAt)));
}

export async function listPeople() {
  const adminIds = parseAdminIds(process.env.ADMIN_GITHUB_IDS);
  const people = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      role: profiles.role,
      status: profiles.status,
      joined: profiles.createdAt,
    })
    .from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .orderBy(asc(users.name));
  const links = await db
    .select({ userId: accounts.userId, provider: accounts.provider, providerAccountId: accounts.providerAccountId })
    .from(accounts);
  const chars = await db
    .select({ ownerId: characters.ownerId, name: characters.name })
    .from(characters)
    .where(isNull(characters.deletedAt));
  return people.filter((p) => p.status !== "merged").map((p) => {
    const mine = links.filter((l) => l.userId === p.userId);
    const railwayAdmin = mine.some((l) => l.provider === "github" && adminIds.has(l.providerAccountId));
    return {
      ...p,
      role: railwayAdmin ? ("admin" as const) : (p.role ?? "player"),
      status: p.status ?? "active",
      railwayAdmin,
      providers: mine.map((l) => l.provider),
      characters: chars.filter((c) => c.ownerId === p.userId).map((c) => c.name),
    };
  });
}

/** A few rulings by key, for screens that point at them. */
export async function rulingsByKey(keys: string[]) {
  if (keys.length === 0) return [];
  return db
    .select({ key: rulings.key, question: rulings.question, answer: rulings.answer, status: rulings.status })
    .from(rulings)
    .where(inArray(rulings.key, keys));
}

export async function listRulings() {
  return db.select().from(rulings).orderBy(desc(rulings.status), asc(rulings.key));
}

export async function listAudit(limit = 50) {
  return db
    .select({
      id: auditLog.id,
      action: auditLog.action,
      actorRole: auditLog.actorRole,
      actorName: users.name,
      before: auditLog.before,
      after: auditLog.after,
      createdAt: auditLog.createdAt,
    })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorId))
    .orderBy(desc(auditLog.createdAt))
    .limit(limit);
}

export async function reviewQueue() {
  return db
    .select({ id: characters.id, name: characters.name, ownerName: users.name, flags: characters.importFlags })
    .from(characters)
    .innerJoin(users, eq(users.id, characters.ownerId))
    .where(and(eq(characters.status, "submitted"), isNull(characters.deletedAt)));
}

export type WaitingLevelUp = {
  characterId: string;
  name: string;
  ownerName: string | null;
  cls: CharacterClass;
  /** Levels whose hit die still has to be rolled (WW p. 6), lowest first. */
  levels: number[];
};

/**
 * Submitted or approved characters whose XP reached a level that has no hit
 * die rolled yet, worked out the same way the sheet's level panel does.
 */
export async function levelUpsWaiting(): Promise<WaitingLevelUp[]> {
  const [classRows, dice] = await Promise.all([
    db
      .select({
        characterId: characters.id,
        name: characters.name,
        ownerName: users.name,
        race: characters.race,
        cls: characterClasses.class,
        xp: characterClasses.xp,
        baseHpLevel: characterClasses.baseHpLevel,
        hpMax: characterClasses.hpMax,
      })
      .from(characterClasses)
      .innerJoin(characters, eq(characters.id, characterClasses.characterId))
      .innerJoin(users, eq(users.id, characters.ownerId))
      .where(and(inArray(characters.status, ["submitted", "approved"]), isNull(characters.deletedAt)))
      .orderBy(asc(characters.name)),
    db.select({ characterId: hitDice.characterId, cls: hitDice.class, level: hitDice.level }).from(hitDice).where(isNull(hitDice.lostAt)),
  ]);
  const out: WaitingLevelUp[] = [];
  for (const k of classRows) {
    const rolled = dice.filter((d) => d.characterId === k.characterId && d.cls === k.cls).map((d) => d.level);
    // Each class counts from its own 1st-level hit points (an elf has two, WW p. 10).
    const counted = countedHpLevel(k.hpMax !== null, k.baseHpLevel, rolled);
    const levels = levelsToRoll(k.race, k.cls, k.xp, counted);
    if (levels.length > 0) out.push({ characterId: k.characterId, name: k.name, ownerName: k.ownerName, cls: k.cls, levels });
  }
  return out;
}

export type RosterClass = { id: string; cls: CharacterClass; xp: number; active: boolean };
export type RosterCharacter = {
  id: string;
  name: string;
  race: Race | null;
  status: CharacterStatus;
  ownerName: string | null;
  /** The active class first; an elf has two (WW p. 10). */
  classes: RosterClass[];
};

/**
 * Characters Jay can award XP to on /gm/xp: submitted or approved, the same
 * characters whose XP Jay can change on the sheet (can.editXp).
 */
export async function xpRoster(): Promise<RosterCharacter[]> {
  const rows = await db
    .select({
      id: characters.id,
      name: characters.name,
      race: characters.race,
      status: characters.status,
      ownerName: users.name,
      classId: characterClasses.id,
      cls: characterClasses.class,
      xp: characterClasses.xp,
      active: characterClasses.active,
    })
    .from(characterClasses)
    .innerJoin(characters, eq(characters.id, characterClasses.characterId))
    .innerJoin(users, eq(users.id, characters.ownerId))
    .where(and(inArray(characters.status, ["submitted", "approved"]), isNull(characters.deletedAt)))
    .orderBy(asc(characters.name), asc(characters.id), desc(characterClasses.active), asc(characterClasses.class));
  const out: RosterCharacter[] = [];
  for (const r of rows) {
    let c = out.at(-1);
    if (c?.id !== r.id) {
      c = { id: r.id, name: r.name, race: r.race, status: r.status, ownerName: r.ownerName, classes: [] };
      out.push(c);
    }
    c.classes.push({ id: r.classId, cls: r.cls, xp: r.xp, active: r.active });
  }
  return out;
}

/** One character's part of an XP award, as written to the `xp.award` audit entry. */
export type AwardedShare = { characterId: string; name: string; class: CharacterClass; amount: number; xpBefore: number; xpAfter: number };
export type PastAward = { id: string; at: Date; byName: string | null; note: string; total: number; shares: AwardedShare[] };

/** The latest XP awards from /gm/xp, read back from their `xp.award` audit entries. */
export async function listXpAwards(limit = 10): Promise<PastAward[]> {
  const rows = await db
    .select({ id: auditLog.id, at: auditLog.createdAt, byName: users.name, after: auditLog.after })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorId))
    .where(eq(auditLog.action, "xp.award"))
    .orderBy(desc(auditLog.createdAt))
    .limit(limit);
  return rows.map((r) => {
    const a = (r.after ?? {}) as Partial<{ note: string; total: number; shares: AwardedShare[] }>;
    return {
      id: r.id,
      at: r.at,
      byName: r.byName,
      note: typeof a.note === "string" ? a.note : "",
      total: typeof a.total === "number" ? a.total : 0,
      shares: Array.isArray(a.shares) ? a.shares : [],
    };
  });
}

/** Upload details without the file itself; the file is served by /api/sheets/[id]. */
const sheetMeta = {
  id: sheetUploads.id,
  ownerId: sheetUploads.ownerId,
  characterId: sheetUploads.characterId,
  filename: sheetUploads.filename,
  contentType: sheetUploads.contentType,
  size: sheetUploads.size,
  fields: sheetUploads.fields,
  createdAt: sheetUploads.createdAt,
};

export async function getSheetUpload(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db.select(sheetMeta).from(sheetUploads).where(eq(sheetUploads.id, id)).limit(1);
  return row ?? null;
}

/** Sheets this player uploaded but hasn't sent to Jay yet, newest first. */
export async function openSheetUploads(ownerId: string) {
  return db
    .select(sheetMeta)
    .from(sheetUploads)
    .where(and(eq(sheetUploads.ownerId, ownerId), isNull(sheetUploads.characterId)))
    .orderBy(desc(sheetUploads.createdAt))
    .limit(10);
}

export async function sheetsForCharacter(characterId: string) {
  return db
    .select(sheetMeta)
    .from(sheetUploads)
    .where(eq(sheetUploads.characterId, characterId))
    .orderBy(asc(sheetUploads.createdAt));
}

/**
 * Stats Jay or an admin set by hand on one character, newest first: who, when,
 * which fields and the reason they gave (from the insert-only audit log).
 */
export async function statOverrides(characterId: string) {
  const rows = await db
    .select({ actorName: users.name, after: auditLog.after, createdAt: auditLog.createdAt })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorId))
    .where(and(eq(auditLog.characterId, characterId), eq(auditLog.action, "character.override")))
    .orderBy(desc(auditLog.createdAt))
    .limit(50);
  return rows.map((r) => {
    const after = (r.after ?? {}) as Record<string, unknown>;
    const { reason, ...fields } = after;
    return {
      actorName: r.actorName,
      createdAt: r.createdAt,
      reason: typeof reason === "string" ? reason : null,
      fields: Object.keys(fields),
    };
  });
}

/**
 * The sheet's recent changes, newest first (src/lib/rules/history.ts): who
 * made each, the change an undo takes back, and the undo that took one back.
 */
export async function sheetHistory(characterId: string) {
  const undo = alias(sheetChanges, "undo");
  const undoer = alias(users, "undoer");
  const original = alias(sheetChanges, "original");
  return db
    .select({
      id: sheetChanges.id,
      kind: sheetChanges.kind,
      detail: sheetChanges.detail,
      userId: sheetChanges.userId,
      userName: users.name,
      createdAt: sheetChanges.createdAt,
      undoes: sheetChanges.undoes,
      originalKind: original.kind,
      originalDetail: original.detail,
      undoneBy: undo.id,
      undoneByName: undoer.name,
    })
    .from(sheetChanges)
    .leftJoin(users, eq(users.id, sheetChanges.userId))
    .leftJoin(undo, eq(undo.undoes, sheetChanges.id))
    .leftJoin(undoer, eq(undoer.id, undo.userId))
    .leftJoin(original, eq(original.id, sheetChanges.undoes))
    .where(eq(sheetChanges.characterId, characterId))
    .orderBy(desc(sheetChanges.createdAt))
    .limit(HISTORY_SHOWN);
}
