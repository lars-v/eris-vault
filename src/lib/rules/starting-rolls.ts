import { randomInt } from "node:crypto";
import type { Roll } from "./dice";
import {
  ARTIFACT_OR_RELIC,
  CLASS_MARK_NAMES,
  CLERICAL_FROM,
  DRUIDICAL_UP_TO,
  ILLUSIONIST_UP_TO,
  JAY_SETS,
  MISC_MAGIC,
  rowFor,
  SCROLLS,
  type LevelDie,
  type MagicRow,
  type MiscTable,
  VARIANTS,
  type VariantRoll,
} from "./dmg-tables";
import { maxSpellLevel, ordinal, spellsFor, type SpellClass } from "./spells";
import type { StartingItemRow } from "./starting-items";

/**
 * The two rolled starting items (Jay's ruling starting-magic-item-list): a
 * random scroll and one roll on the miscellaneous magic table, both from the
 * DMG (src/lib/rules/dmg-tables.ts). The server rolls every die; the whole
 * chain goes in one `rolls` row, written before the item touches the character.
 *
 * - Scroll, DMG p. 121: d100 on the table; for a scroll of spells, d100 for
 *   clerical (71-00) or magic-user, d100 for druidical (01-25 of clerical) or
 *   illusionist (01-10 of magic-user), then each spell's level on its die.
 * - Which spell: Monsters & Treasure p. 32, "count the total number of spells
 *   for the level in question and roll dice accordingly", on the campaign's
 *   lists (WW pp. 28-29, starred spells included, pending greyhawk-spells).
 *   The campaign has no druid or illusionist list, and the cleric list stops
 *   at 7th level, so those spells are left for Jay to name (pending
 *   scroll-spell-lists).
 * - A cursed scroll's curse is Jay's to choose when it is read: p. 121 calls
 *   its list "suggested curses" (pending starting-cursed-item).
 * - Miscellaneous magic: one of the five tables, each 3 in 100 on the Magic
 *   Items table (p. 121), so 1 in 5 (pending misc-magic-table); then d100 on
 *   it. Table E.1's 17, Artifact or Relic, rolls d100 on the Special table
 *   (p. 124; pending starting-artifact).
 * - An item whose description sets its type by a roll (VARIANTS: Bracers of
 *   Defense's armor class, a Figurine's kind) rolls that too. One whose count
 *   or charges have no die, or whose roll doesn't add up (JAY_SETS), names the
 *   page for Jay.
 */
export type Rng = (sides: number) => number;
export const cryptoRng: Rng = (sides) => randomInt(1, sides + 1);

type Step = { die: string; face: number; total?: number; reads: string };

export type RolledStart = { item: StartingItemRow; roll: Roll };

function toRoll(title: string, steps: Step[]): Roll {
  return {
    formula: `${title}: ${steps.map((s) => `${s.die} ${s.face}${s.total !== undefined && s.total !== s.face ? ` = ${s.total}` : ""}, ${s.reads}`).join("; ")}`,
    dice: steps.map((s) => [s.face]),
    totals: steps.map((s) => s.total ?? s.face),
  };
}

const levelDieName = (d: LevelDie) => `d${d.sides}${d.plus ? ` + ${d.plus}` : ""}`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

type ScrollKind = SpellClass | "druid" | "illusionist";
const KIND_NAME: Record<ScrollKind, string> = { "magic-user": "magic-user", cleric: "cleric", druid: "druid", illusionist: "illusionist" };

/** A random scroll, DMG p. 121. */
export function rollScroll(rng: Rng = cryptoRng): RolledStart {
  const steps: Step[] = [];
  const n = rng(100);
  const row = rowFor(SCROLLS, n);
  const item = (name: string, notes: string): RolledStart => ({
    item: { name, kind: "Scroll", catalogKey: null, isMagic: true, magicBonus: null, encUnits: null, notes },
    roll: toRoll("Scroll, DMG p. 121", steps),
  });

  if (row.kind === "protection") {
    steps.push({ die: "d100", face: n, reads: `protection from ${row.against.toLowerCase()}` });
    return item(`Scroll of protection from ${row.against.toLowerCase()}`, "Protection scroll (DMG p. 121).");
  }
  if (row.kind === "curse") {
    steps.push({ die: "d100", face: n, reads: "curse" });
    return item("Cursed scroll", "Cursed (DMG p. 121). The curse takes effect when the scroll is read, and Jay chooses it.");
  }

  steps.push({ die: "d100", face: n, reads: plural(row.count, "spell") });
  const t = rng(100);
  const clerical = t >= CLERICAL_FROM;
  steps.push({ die: "d100", face: t, reads: clerical ? "clerical (71-00)" : "magic-user (01-70)" });
  const sub = rng(100);
  const kind: ScrollKind = clerical ? (sub <= DRUIDICAL_UP_TO ? "druid" : "cleric") : sub <= ILLUSIONIST_UP_TO ? "illusionist" : "magic-user";
  steps.push({
    die: "d100",
    face: sub,
    reads: clerical ? (kind === "druid" ? "druidical (01-25)" : "not druidical (26-00)") : kind === "illusionist" ? "illusionist (01-10)" : "not illusionist (11-00)",
  });

  const die = clerical ? row.cleric : row.mu;
  const levels: number[] = [];
  for (let i = 0; i < row.count; i++) {
    const face = rng(die.sides);
    const level = face + die.plus;
    levels.push(level);
    steps.push({ die: levelDieName(die), face, total: level, reads: `spell ${i + 1} is ${ordinal(level)} level` });
  }

  const found: string[] = [];
  const forJay: number[] = [];
  for (const level of levels) {
    const list = kind === "magic-user" || kind === "cleric" ? spellsFor(kind, level) : [];
    if (list.length === 0) {
      forJay.push(level);
      continue;
    }
    const k = rng(list.length);
    const s = list[k - 1];
    found.push(`${s.name} (${ordinal(level)})`);
    steps.push({ die: `d${list.length}`, face: k, reads: `${s.name}, ${ordinal(level)}-level ${kind} spell ${k} of ${list.length}` });
  }

  const notes = [found.length ? `${found.join(", ")}.` : null];
  if (forJay.length) {
    const lv = forJay.map((l) => ordinal(l)).join(", ");
    notes.push(
      kind === "druid" || kind === "illusionist"
        ? `Jay names the ${kind} spells (${lv} level): the campaign has no ${kind} list.`
        : `Jay names the ${lv}-level spell${forJay.length === 1 ? "" : "s"}: the ${kind} list stops at ${ordinal(maxSpellLevel(kind))} level.`,
    );
  }
  notes.push("Spell levels DMG p. 121; spells from WW pp. 28-29 as Monsters & Treasure p. 32 says.");
  return item(`Scroll of ${plural(row.count, `${KIND_NAME[kind]} spell`)}`, notes.filter(Boolean).join(" "));
}

const usableNote = (row: MagicRow) =>
  row.only ? ` Usable by ${row.only.map((m) => CLASS_MARK_NAMES[m]).join(", ").replace(/, ([^,]*)$/, " and $1")} only.` : "";

/** One roll on the miscellaneous magic table, DMG pp. 121-124. */
export function rollMiscMagic(rng: Rng = cryptoRng): RolledStart {
  const steps: Step[] = [];
  const five = MISC_MAGIC.filter((t) => t.key !== "Special");
  const t = rng(five.length);
  const table = five[t - 1];
  steps.push({ die: "d5", face: t, reads: `table III.${table.key}` });
  const n = rng(100);
  let row = rowFor(table.rows, n);
  let from: MiscTable = table;
  steps.push({ die: "d100", face: n, reads: row.name });
  if (row.name === ARTIFACT_OR_RELIC) {
    from = MISC_MAGIC.find((x) => x.key === "Special")!;
    const s = rng(100);
    row = rowFor(from.rows, s);
    steps.push({ die: "d100", face: s, reads: `${row.name} (Special table)` });
  }
  const artifact = from.key === "Special";
  const tags: string[] = [];
  const details: string[] = [];
  const variant = VARIANTS[row.name];
  if (variant) for (const vr of variant.rolls) rollVariant(vr, rng, steps, tags, details);
  const jay = JAY_SETS[row.name];
  const notes = artifact
    ? `Artifact or relic (DMG p. ${from.page}, table III.E. Special). Jay sets what it does.`
    : [
        `DMG p. ${from.page}, table III.${from.key}.${usableNote(row)}`,
        details.length ? `${details.map((d, i) => (i === 0 ? d[0].toUpperCase() + d.slice(1) : d)).join("; ")} (DMG p. ${variant!.page}).` : null,
        variant?.jay ? `Jay sets ${variant.jay} (DMG p. ${variant.page}).` : null,
        jay ? `Jay sets ${jay.what} (DMG p. ${jay.page}).` : null,
      ]
        .filter(Boolean)
        .join(" ");
  const name = tags.length ? `${row.name} (${tags.join(", ")})` : row.name;
  return {
    item: { name, kind: artifact ? "Artifact" : "Magic item", catalogKey: null, isMagic: true, magicBonus: null, encUnits: null, notes },
    roll: toRoll("Miscellaneous magic, DMG pp. 121-124", steps),
  };
}

/** Rolls an item's variant (and any roll it leads to), adding to the steps, the name tags and the notes. */
function rollVariant(vr: VariantRoll, rng: Rng, steps: Step[], tags: string[], details: string[]) {
  for (let i = 0; i < (vr.times ?? 1); i++) {
    const face = rng(vr.sides);
    const total = face + (vr.plus ?? 0);
    const row = rowFor(vr.rows, total);
    steps.push({ die: `d${vr.sides}${vr.plus ? ` + ${vr.plus}` : ""}`, face, total, reads: `${vr.what}: ${row.tag || row.note || "none"}` });
    if (row.tag) tags.push(row.tag);
    if (row.note) details.push(row.note);
    const next = row.tag ? vr.then?.[row.tag] : undefined;
    if (next) rollVariant(next, rng, steps, tags, details);
  }
}
