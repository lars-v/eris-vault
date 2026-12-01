/**
 * Working out what an adventure is worth in XP, for Jay's award page (/gm/xp).
 *
 * - WW p. 11: no bonus or penalty to earned XP for high or low prime requisites.
 * - WW p. 12: treasure gives 1 XP per gold piece. Magic items "may be valued" as in
 *   the AD&D DMG or The Strategic Review vol. 1 no. 2; neither is in the vault, so
 *   Jay types the value. Monsters give 100 XP per hit die up to 8, plus 25 per plus,
 *   and the Monster Experience Point Values Table above 8. Extra XP for special
 *   abilities is at the referee's discretion (a guide: 25% to 75% of base value per
 *   ability), so Jay types it.
 * - WW p. 58: 1 gp = 10 sp = 100 cp. Other metals are the referee's to value.
 *
 * A copper piece is worth 1/100 XP, so totals are kept in hundredths of an XP
 * (`Centi`) and nothing is rounded. Characters get whole XP: Jay types each share.
 *
 * Open (pending rulings in scripts/migrate.mjs): how the party splits the XP
 * (xp-shares), whether M&M p. 18's relative XP applies (xp-relative-level), and
 * plusses above 8 hit dice or a minus such as 1-1 (monster-xp-hit-dice). Until
 * then the page gives the full WW value and Jay types every share.
 */
export const XP_AWARD_SOURCE = "WW pp. 11-12";

/** Hundredths of an XP. */
export type Centi = number;

/** The "Less than 1" row of the Monster Experience Point Values Table (WW p. 12). */
export const LESS_THAN_ONE_HD = 0;
export const MAX_MONSTER_HD = 50;
export const MAX_PLUSSES = 20;
export const MAX_COUNT = 10_000;
export const MAX_EXTRA = 1_000_000;
export const MAX_TREASURE = 100_000_000;
export const MAX_LINES = 40;
export const MAX_SHARES = 40;
export const NOTE_MAX = 120;
export const WHAT_MAX = 60;

/** WW p. 12, Monster Experience Point Values Table, 9 to 15 hit dice. */
const OVER_EIGHT: Record<number, number> = { 9: 1100, 10: 1400, 11: 1700, 12: 2000, 13: 2300, 14: 2600, 15: 3000 };

/**
 * WW p. 12 counts plusses ("e.g. 2+1") in the paragraph on monsters of 8 hit dice
 * or less. Whether they count above 8, or on a monster of less than 1 hit die, is
 * pending (monster-xp-hit-dice), so the page only takes plusses from 1 to 8.
 */
export function plussesCount(hd: number): boolean {
  return hd >= 1 && hd <= 8;
}

/** Base XP for one defeated monster (WW p. 12). `hd` 0 is the "Less than 1" row. */
export function monsterXp(hd: number, plusses = 0): number {
  if (!Number.isInteger(hd) || hd < LESS_THAN_ONE_HD || hd > MAX_MONSTER_HD) throw new RangeError(`Hit dice must be 0 to ${MAX_MONSTER_HD}, got ${hd}`);
  if (!Number.isInteger(plusses) || plusses < 0 || plusses > MAX_PLUSSES) throw new RangeError(`Plusses must be 0 to ${MAX_PLUSSES}, got ${plusses}`);
  if (plusses > 0 && !plussesCount(hd)) throw new RangeError("Plusses count only from 1 to 8 hit dice (WW p. 12; ruling monster-xp-hit-dice is pending)");
  if (hd === LESS_THAN_ONE_HD) return 50;
  if (hd <= 8) return 100 * hd + 25 * plusses;
  if (hd <= 15) return OVER_EIGHT[hd];
  // "*1,000 additional experience points awarded for each HD beyond 15."
  return 3000 + 1000 * (hd - 15);
}

/** How a monster's hit dice read: "Less than 1", "4", "2+1". */
export function hitDiceLabel(hd: number, plusses = 0): string {
  if (hd === LESS_THAN_ONE_HD) return "Less than 1";
  return plusses > 0 ? `${hd}+${plusses}` : String(hd);
}

export type MonsterLine = {
  /** What they were, for the record. Optional. */
  what: string;
  count: number;
  hd: number;
  plusses: number;
  /** Extra XP for each, for special abilities (WW p. 12, the referee's discretion). */
  extra: number;
};

export type Treasure = {
  gp: number;
  sp: number;
  cp: number;
  /** Gems, jewelry and other valuables, in gold pieces. */
  gems: number;
  /** The XP Jay gives the magic items found (WW p. 12). */
  magic: number;
};

export const NO_TREASURE: Treasure = { gp: 0, sp: 0, cp: 0, gems: 0, magic: 0 };

export type AwardBreakdown = { note: string; monsters: MonsterLine[]; treasure: Treasure };
export type AwardShare = { characterId: string; classId: string; amount: number };
export type AwardInput = AwardBreakdown & { shares: AwardShare[] };

/** XP for one line of monsters: base value plus Jay's extra, times how many. */
export function monsterLineXp(line: Pick<MonsterLine, "count" | "hd" | "plusses" | "extra">): number {
  return line.count * (monsterXp(line.hd, line.plusses) + line.extra);
}

/** Treasure in hundredths of an XP: 1 gp is 1 XP (WW p. 12), 1 gp = 10 sp = 100 cp (WW p. 58). */
export function treasureCenti(t: Treasure): Centi {
  return t.gp * 100 + t.sp * 10 + t.cp + t.gems * 100 + t.magic * 100;
}

export function awardTotal(b: Pick<AwardBreakdown, "monsters" | "treasure">): { monsters: Centi; treasure: Centi; total: Centi } {
  const monsters = b.monsters.reduce((sum, l) => sum + monsterLineXp(l), 0) * 100;
  const treasure = treasureCenti(b.treasure);
  return { monsters, treasure, total: monsters + treasure };
}

/**
 * Equal whole shares of a total among `n` characters, and what is left over.
 * Only a shortcut that fills the share boxes: how the party splits XP is pending
 * (xp-shares), so Jay can change any share before awarding.
 */
export function equalShares(total: Centi, n: number): { each: number; leftOver: Centi } {
  if (!Number.isInteger(n) || n < 1) return { each: 0, leftOver: total };
  const each = Math.floor(total / (100 * n));
  return { each, leftOver: total - each * 100 * n };
}

/** "1,234" or "1,234.5": hundredths of an XP as the page shows them. */
export function formatCenti(c: Centi): string {
  const whole = Math.floor(c / 100);
  const rest = c % 100;
  const head = whole.toLocaleString("en-US");
  if (rest === 0) return head;
  return `${head}.${String(rest).padStart(2, "0").replace(/0$/, "")}`;
}

/* ---------- Reading what the award page sends ---------- */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function whole(v: unknown, label: string, min: number, maxValue: number): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > maxValue) {
    throw new Error(`${label} must be a whole number from ${min.toLocaleString("en-US")} to ${maxValue.toLocaleString("en-US")}.`);
  }
  return v;
}

function text(v: unknown, label: string, maxLength: number): string {
  if (typeof v !== "string") throw new Error(`${label} is missing.`);
  const t = v.replace(/\s+/g, " ").trim();
  if (t.length > maxLength) throw new Error(`Keep ${label.toLowerCase()} to ${maxLength} characters.`);
  return t;
}

function record(v: unknown, label: string): Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error(`${label} is missing.`);
  return v as Record<string, unknown>;
}

/**
 * Checks an award sent by the page and returns it clean, or throws an Error whose
 * message the page shows. The server works the total out again from this.
 */
export function parseAward(raw: unknown): AwardInput {
  const o = record(raw, "The award");
  const note = text(o.note, "What the award is for", NOTE_MAX);
  if (!note) throw new Error("Say what the award is for, such as the adventure or the session.");

  if (!Array.isArray(o.monsters)) throw new Error("The monster list is missing.");
  if (o.monsters.length > MAX_LINES) throw new Error(`At most ${MAX_LINES} lines of monsters.`);
  const monsters = o.monsters.map((m, i): MonsterLine => {
    const r = record(m, `Monster line ${i + 1}`);
    const hd = whole(r.hd, `Line ${i + 1}: hit dice`, LESS_THAN_ONE_HD, MAX_MONSTER_HD);
    const plusses = whole(r.plusses, `Line ${i + 1}: plusses`, 0, MAX_PLUSSES);
    if (plusses > 0 && !plussesCount(hd)) {
      throw new Error(`Line ${i + 1}: plusses count only from 1 to 8 hit dice (WW p. 12). Add them as extra XP if you count them.`);
    }
    return {
      what: text(r.what ?? "", `Line ${i + 1}: what they were`, WHAT_MAX),
      count: whole(r.count, `Line ${i + 1}: how many`, 1, MAX_COUNT),
      hd,
      plusses,
      extra: whole(r.extra, `Line ${i + 1}: extra XP`, 0, MAX_EXTRA),
    };
  });

  const t = record(o.treasure, "The treasure");
  const treasure: Treasure = {
    gp: whole(t.gp, "Gold pieces", 0, MAX_TREASURE),
    sp: whole(t.sp, "Silver pieces", 0, MAX_TREASURE),
    cp: whole(t.cp, "Copper pieces", 0, MAX_TREASURE),
    gems: whole(t.gems, "Gems and jewelry", 0, MAX_TREASURE),
    magic: whole(t.magic, "Magic items", 0, MAX_TREASURE),
  };

  if (!Array.isArray(o.shares)) throw new Error("The list of characters is missing.");
  if (o.shares.length === 0) throw new Error("Pick at least one character to get XP.");
  if (o.shares.length > MAX_SHARES) throw new Error(`At most ${MAX_SHARES} characters in one award.`);
  const seen = new Set<string>();
  const shares = o.shares.map((s, i): AwardShare => {
    const r = record(s, `Share ${i + 1}`);
    if (typeof r.characterId !== "string" || !UUID.test(r.characterId)) throw new Error("Unknown character");
    if (typeof r.classId !== "string" || !UUID.test(r.classId)) throw new Error("Unknown class");
    if (seen.has(r.characterId)) throw new Error("A character can only get one share of an award.");
    seen.add(r.characterId);
    return { characterId: r.characterId, classId: r.classId, amount: whole(r.amount, "Each share", 1, MAX_TREASURE) };
  });

  return { note, monsters, treasure, shares };
}

/**
 * Why these shares can't be given out of this award, or null. Shares are whole XP
 * and together may not come to more than the adventure is worth.
 */
export function sharesTooBig(total: Centi, shares: Pick<AwardShare, "amount">[]): string | null {
  const given = shares.reduce((sum, s) => sum + s.amount, 0);
  if (given * 100 <= total) return null;
  return `The shares come to ${given.toLocaleString("en-US")} XP, more than the ${formatCenti(total)} XP this adventure is worth.`;
}
