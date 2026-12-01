/**
 * Tables from the AD&D Dungeon Masters Guide (DMG), one of the treasure table
 * sources Woundwort's Warren p. 57 names (pp. 121-125). Jay's ruling
 * starting-magic-item-list (30 Nov 2026) rolls on two of them for a new
 * character's starting item.
 *
 * Transcribed from the page images of the repo's copy, "AD&D Dungeon Masters
 * Guide.pdf" (printed page = PDF page - 1), and checked against its text layer
 * (tests/dmg-tables.test.ts checks every table covers 01-00 exactly once).
 * "00" is 100. Experience and sale values are left out: the vault doesn't use them.
 *
 * - III.B Scrolls, p. 121. The level range of each spell is printed as dice
 *   where it isn't a plain 1-N range ("2-9 (d8 + 1)"); a plain 1-N range is
 *   dN. Asterisked ranges are for clerical scrolls; where a row prints only
 *   one range, it is the only one there is.
 * - p. 121 note: "30% of all scrolls are of clerical nature (dice 71-00), and
 *   25% of all clerical scrolls are druidical. 10% of all magic-user scrolls
 *   are illusionist. This applies only to scrolls 01-60 above."
 * - III.E Miscellaneous Magic, tables 1 to 5, pp. 122-124, and the Special
 *   table (artifacts and relics) that table 1 sends 17 to, p. 124.
 * - Class marks, p. 122: (C) cleric, (F) fighter, (M) magic-user, (T) thief
 *   only; an item marked with several is usable by those classes.
 */
export const DMG_SCROLLS_SOURCE = "DMG p. 121";
export const DMG_MISC_MAGIC_SOURCE = "DMG pp. 122-124";

/** A spell's level is d`sides` + `plus` (p. 121). */
export type LevelDie = { sides: number; plus: number };
const lv = (sides: number, plus = 0): LevelDie => ({ sides, plus });

export type ScrollRow = { lo: number; hi: number } & (
  | { kind: "spells"; count: number; mu: LevelDie; cleric: LevelDie }
  | { kind: "protection"; against: string }
  | { kind: "curse" }
);

const spells = (lo: number, hi: number, count: number, mu: LevelDie, cleric: LevelDie = mu): ScrollRow => ({
  lo,
  hi,
  kind: "spells",
  count,
  mu,
  cleric,
});
const protection = (lo: number, hi: number, against: string): ScrollRow => ({ lo, hi, kind: "protection", against });

/** III.B Scrolls, DMG p. 121. */
export const SCROLLS: ScrollRow[] = [
  spells(1, 10, 1, lv(4)),
  spells(11, 16, 1, lv(6)),
  spells(17, 19, 1, lv(8, 1), lv(6, 1)),
  spells(20, 24, 2, lv(4)),
  spells(25, 27, 2, lv(8), lv(6)),
  spells(28, 32, 3, lv(4)),
  spells(33, 35, 3, lv(8, 1), lv(6, 1)),
  spells(36, 39, 4, lv(6)),
  spells(40, 42, 4, lv(8), lv(6)),
  spells(43, 46, 5, lv(6)),
  spells(47, 49, 5, lv(8), lv(6)),
  spells(50, 52, 6, lv(6)),
  spells(53, 54, 6, lv(6, 2), lv(4, 2)),
  // 55-60 print no cleric range except at 60.
  spells(55, 57, 7, lv(8)),
  spells(58, 59, 7, lv(8, 1)),
  spells(60, 60, 7, lv(6, 3), lv(4, 3)),
  protection(61, 62, "Demons"),
  protection(63, 64, "Devils"),
  protection(65, 70, "Elementals"),
  protection(71, 76, "Lycanthropes"),
  protection(77, 82, "Magic"),
  protection(83, 87, "Petrification"),
  protection(88, 92, "Possession"),
  protection(93, 97, "Undead"),
  { lo: 98, hi: 100, kind: "curse" },
];

/** p. 121: 71-00 clerical. */
export const CLERICAL_FROM = 71;
/** p. 121: 25% of clerical scrolls are druidical, 10% of magic-user scrolls illusionist (read as 01-25 and 01-10 on d100). */
export const DRUIDICAL_UP_TO = 25;
export const ILLUSIONIST_UP_TO = 10;

export type ClassMark = "C" | "F" | "M" | "T";
export type MagicRow = { lo: number; hi: number; name: string; only?: ClassMark[] };
export type MiscTable = { key: "E.1" | "E.2" | "E.3" | "E.4" | "E.5" | "Special"; page: number; rows: MagicRow[] };

const r = (lo: number, hi: number, name: string, ...only: ClassMark[]): MagicRow => (only.length ? { lo, hi, name, only } : { lo, hi, name });

/** The result on table E.1 that sends the roll on to the Special table (p. 122). */
export const ARTIFACT_OR_RELIC = "Artifact or Relic";

export const MISC_MAGIC: MiscTable[] = [
  {
    key: "E.1",
    page: 122,
    rows: [
      r(1, 2, "Alchemy Jug"),
      r(3, 4, "Amulet of Inescapable Location"),
      r(5, 5, "Amulet of Life Protection"),
      r(6, 7, "Amulet of the Planes"),
      r(8, 11, "Amulet of Proof Against Detection and Location"),
      r(12, 13, "Apparatus of Kwalish"),
      r(14, 16, "Arrow of Direction"),
      r(17, 17, ARTIFACT_OR_RELIC),
      r(18, 20, "Bag of Beans"),
      r(21, 21, "Bag of Devouring"),
      r(22, 26, "Bag of Holding"),
      r(27, 27, "Bag of Transmuting"),
      r(28, 29, "Bag of Tricks"),
      r(30, 31, "Beaker of Plentiful Potions"),
      r(32, 32, "Boat, Folding"),
      r(33, 33, "Book of Exalted Deeds", "C"),
      r(34, 34, "Book of Infinite Spells"),
      r(35, 35, "Book of Vile Darkness", "C"),
      r(36, 36, "Boots of Dancing"),
      r(37, 42, "Boots of Elvenkind"),
      r(43, 47, "Boots of Levitation"),
      r(48, 51, "Boots of Speed"),
      r(52, 55, "Boots of Striding and Springing"),
      r(56, 58, "Bowl Commanding Water Elementals", "M"),
      r(59, 59, "Bowl of Watery Death", "M"),
      r(60, 79, "Bracers of Defense"),
      r(80, 81, "Bracers of Defenselessness"),
      r(82, 84, "Brazier Commanding Fire Elementals", "M"),
      r(85, 85, "Brazier of Sleep Smoke", "M"),
      r(86, 92, "Brooch of Shielding"),
      r(93, 93, "Broom of Animated Attack"),
      r(94, 98, "Broom of Flying"),
      r(99, 100, "Bucknard's Everfull Purse"),
    ],
  },
  {
    key: "E.2",
    page: 122,
    rows: [
      r(1, 6, "Candle of Invocation", "C"),
      r(7, 8, "Carpet of Flying"),
      r(9, 10, "Censer Controlling Air Elementals", "M"),
      r(11, 11, "Censer of Summoning Hostile Air Elementals", "M"),
      r(12, 13, "Chime of Opening"),
      r(14, 14, "Chime of Hunger"),
      r(15, 18, "Cloak of Displacement"),
      r(19, 27, "Cloak of Elvenkind"),
      r(28, 30, "Cloak of Manta Ray"),
      r(31, 32, "Cloak of Poisonousness"),
      r(33, 55, "Cloak of Protection"),
      r(56, 60, "Crystal Ball", "M"),
      r(61, 61, "Crystal Hypnosis Ball", "M"),
      r(62, 63, "Cube of Force"),
      r(64, 65, "Cube of Frost Resistance"),
      r(66, 67, "Cubic Gate"),
      r(68, 69, "Daern's Instant Fortress"),
      r(70, 72, "Decanter of Endless Water"),
      r(73, 76, "Deck of Many Things"),
      r(77, 77, "Drums of Deafening"),
      r(78, 79, "Drums of Panic"),
      r(80, 85, "Dust of Appearance"),
      r(86, 91, "Dust of Disappearance"),
      r(92, 92, "Dust of Sneezing and Choking"),
      r(93, 93, "Efreeti Bottle"),
      r(94, 94, "Eversmoking Bottle"),
      r(95, 95, "Eyes of Charming", "M"),
      r(96, 97, "Eyes of the Eagle"),
      r(98, 99, "Eyes of Minute Seeing"),
      r(100, 100, "Eyes of Petrification"),
    ],
  },
  {
    key: "E.3",
    page: 123,
    rows: [
      r(1, 15, "Figurine of Wondrous Power"),
      r(16, 16, "Flask of Curses"),
      r(17, 18, "Gauntlets of Dexterity"),
      r(19, 20, "Gauntlets of Fumbling"),
      r(21, 22, "Gauntlets of Ogre Power", "C", "F", "T"),
      r(23, 25, "Gauntlets of Swimming and Climbing", "C", "F", "T"),
      r(26, 26, "Gem of Brightness"),
      r(27, 27, "Gem of Seeing"),
      r(28, 28, "Girdle of Femininity/Masculinity", "C", "F", "T"),
      r(29, 29, "Girdle of Giant Strength", "C", "F", "T"),
      r(30, 30, "Helm of Brilliance"),
      r(31, 35, "Helm of Comprehending Languages & Reading Magic"),
      r(36, 37, "Helm of Opposite Alignment"),
      r(38, 39, "Helm of Telepathy"),
      r(40, 40, "Helm of Teleportation"),
      r(41, 45, "Helm of Underwater Action"),
      r(46, 46, "Horn of Blasting"),
      r(47, 48, "Horn of Bubbles"),
      r(49, 49, "Horn of Collapsing"),
      r(50, 53, "Horn of the Tritons", "C", "F"),
      r(54, 60, "Horn of Valhalla"),
      r(61, 63, "Horseshoes of Speed"),
      r(64, 65, "Horseshoes of a Zephyr"),
      r(66, 70, "Incense of Meditation", "C"),
      r(71, 71, "Incense of Obsession", "C"),
      r(72, 72, "Ioun Stones"),
      r(73, 78, "Instrument of the Bards"),
      r(79, 80, "Iron Flask"),
      r(81, 85, "Javelin of Lightning", "F"),
      r(86, 90, "Javelin of Piercing", "F"),
      r(91, 91, "Jewel of Attacks"),
      r(92, 92, "Jewel of Flawlessness"),
      r(93, 100, "Keoghtom's Ointment"),
    ],
  },
  {
    key: "E.4",
    page: 123,
    rows: [
      r(1, 1, "Libram of Gainful Conjuration", "M"),
      r(2, 2, "Libram of Ineffable Damnation", "M"),
      r(3, 3, "Libram of Silver Magic", "M"),
      r(4, 4, "Lyre of Building"),
      r(5, 5, "Manual of Bodily Health"),
      r(6, 6, "Manual of Gainful Exercise"),
      r(7, 7, "Manual of Golems", "C", "M"),
      r(8, 8, "Manual of Puissant Skill at Arms", "F"),
      r(9, 9, "Manual of Quickness of Action"),
      r(10, 10, "Manual of Stealthy Pilfering", "T"),
      r(11, 11, "Mattock of the Titans", "F"),
      r(12, 12, "Maul of the Titans"),
      r(13, 15, "Medallion of ESP"),
      r(16, 17, "Medallion of Thought Projection"),
      r(18, 18, "Mirror of Life Trapping", "M"),
      r(19, 19, "Mirror of Mental Prowess"),
      r(20, 20, "Mirror of Opposition"),
      r(21, 23, "Necklace of Adaptation"),
      r(24, 27, "Necklace of Missiles"),
      r(28, 33, "Necklace of Prayer Beads", "C"),
      r(34, 35, "Necklace of Strangulation"),
      r(36, 38, "Net of Entrapment", "C", "F", "T"),
      r(39, 42, "Net of Snaring", "C", "F", "T"),
      r(43, 44, "Nolzurs' Marvelous Pigments"),
      r(45, 46, "Pearl of Power", "M"),
      r(47, 48, "Pearl of Wisdom", "C"),
      r(49, 50, "Periapt of Foul Rotting"),
      r(51, 53, "Periapt of Health"),
      r(54, 60, "Periapt of Proof Against Poison"),
      r(61, 64, "Periapt of Wound Closure"),
      r(65, 70, "Phylactery of Faithfulness", "C"),
      r(71, 74, "Phylactery of Long Years", "C"),
      r(75, 76, "Phylactery of Monstrous Attention", "C"),
      r(77, 84, "Pipes of the Sewers"),
      r(85, 85, "Portable Hole"),
      r(86, 100, "Quaal's Feather Token"),
    ],
  },
  {
    key: "E.5",
    page: 124,
    rows: [
      r(1, 1, "Robe of the Archmagi", "M"),
      r(2, 8, "Robe of Blending"),
      r(9, 9, "Robe of Eyes", "M"),
      r(10, 10, "Robe of Powerlessness", "M"),
      r(11, 11, "Robe of Scintillating Colors", "C", "M"),
      r(12, 19, "Robe of Useful Items", "M"),
      r(20, 25, "Rope of Climbing"),
      r(26, 27, "Rope of Constriction"),
      r(28, 31, "Rope of Entanglement"),
      r(32, 32, "Rug of Smothering"),
      r(33, 33, "Rug of Welcome", "M"),
      r(34, 34, "Saw of Mighty Cutting", "F"),
      r(35, 35, "Scarab of Death"),
      r(36, 38, "Scarab of Enraging Enemies"),
      r(39, 40, "Scarab of Insanity"),
      r(41, 46, "Scarab of Protection"),
      r(47, 47, "Spade of Colossal Excavation", "F"),
      r(48, 48, "Sphere of Annihilation", "M"),
      r(49, 50, "Stone of Controlling Earth Elementals"),
      r(51, 52, "Stone of Good Luck (Luckstone)"),
      r(53, 54, "Stone of Weight (Loadstone)"),
      r(55, 57, "Talisman of Pure Good", "C"),
      r(58, 58, "Talisman of the Sphere", "M"),
      r(59, 60, "Talisman of Ultimate Evil", "C"),
      r(61, 66, "Talisman of Zagy"),
      r(67, 67, "Tome of Clear Thought"),
      r(68, 68, "Tome of Leadership and Influence"),
      r(69, 69, "Tome of Understanding"),
      r(70, 76, "Trident of Fish Command", "C", "F", "T"),
      r(77, 78, "Trident of Submission", "F"),
      r(79, 83, "Trident of Warning", "C", "F", "T"),
      r(84, 85, "Trident of Yearning"),
      r(86, 87, "Vacuous Grimoire"),
      r(88, 90, "Well of Many Worlds"),
      r(91, 100, "Wings of Flying"),
    ],
  },
  {
    key: "Special",
    page: 124,
    rows: [
      r(1, 1, "Axe of the Dwarvish Lords"),
      r(2, 2, "Baba Yaga's Hut"),
      r(3, 4, "Codex of the Infinite Planes"),
      r(5, 20, "Crown of Might"),
      r(21, 21, "Crystal of the Ebon Flame"),
      r(22, 22, "Cup and Talisman of Al'Akbar"),
      r(23, 24, "Eye of Vecna"),
      r(25, 25, "Hand of Vecna"),
      r(26, 26, "Heward's Mystical Organ"),
      r(27, 27, "Horn of Change"),
      r(28, 29, "Invulnerable Coat of Arnd"),
      r(30, 31, "Iron Flask of Tuerny the Merciless"),
      r(32, 32, "Jacinth of Inestimable Beauty"),
      r(33, 33, "Johydee's Mask"),
      r(34, 35, "Kuroth's Quill"),
      r(36, 37, "Mace of Cuthbert"),
      r(38, 38, "Machine of Lum the Mad"),
      r(39, 40, "Mighty Servant of Leuk-O"),
      r(41, 47, "Orb of the Dragonkind"),
      r(48, 63, "Orb of Might"),
      r(64, 64, "Queen Ehlissa's Marvelous Nightingale"),
      r(65, 66, "Recorder of Ye'Cind"),
      r(67, 68, "Ring of Gaxx"),
      r(69, 74, "Rod of Seven Parts"),
      r(75, 91, "Sceptre of Might"),
      r(92, 92, "Sword of Kas"),
      r(93, 98, "Teeth of Dahlver-Nar"),
      r(99, 99, "Throne of the Gods"),
      r(100, 100, "Wand of Orcus"),
    ],
  },
];

/** The DMG's fighters are the campaign's fighting-men. */
export const CLASS_MARK_NAMES: Record<ClassMark, string> = { C: "clerics", F: "fighting-men", M: "magic-users", T: "thieves" };

/** The row of a d100 table a roll lands on. Every table covers 1-100 exactly once (tested). */
export function rowFor<T extends { lo: number; hi: number }>(rows: readonly T[], n: number): T {
  const row = rows.find((x) => n >= x.lo && n <= x.hi);
  if (!row) throw new Error(`No row for ${n}`);
  return row;
}

/** A table's gaps or overlaps across 1-100, as messages; empty when it covers each number once. */
export function coverageProblems(rows: readonly { lo: number; hi: number }[]): string[] {
  const problems: string[] = [];
  let next = 1;
  for (const x of rows) {
    if (x.lo !== next) problems.push(`expected a row from ${next}, found ${x.lo}-${x.hi}`);
    if (x.hi < x.lo) problems.push(`row ${x.lo}-${x.hi} runs backwards`);
    next = x.hi + 1;
  }
  if (next !== 101) problems.push(`table ends at ${next - 1}, not 100`);
  return problems;
}

/**
 * Item variants set by a die roll in the item's description (DMG pp. 137-155,
 * the Miscellaneous Magic explanations). Rolled when the item is rolled.
 * Read from the page images; where the book gives a chance as a percentage or
 * "1 in 20", the rows are that chance on d100 or d20, and where it prints a
 * table with ranges like 01-00 or 1-20 but names no die, the die is d100 or
 * d20. `tag` goes in the item's name when it isn't empty; `note` in its notes.
 * Tables rolled each time an item is used (Bag of Tricks animals, Amulet of
 * the Planes, and the like) belong to play, not here.
 */
export type VariantRow = { lo: number; hi: number; tag: string; note?: string };
export type VariantRoll = {
  what: string;
  sides: number;
  plus?: number;
  /** Rolled this many times (Pearl of Power 00: two spells). */
  times?: number;
  rows: VariantRow[];
  /** A further roll for one result, keyed by its tag (Figurine: marble elephant). */
  then?: Record<string, VariantRoll>;
};
export type Variant = { page: number; rolls: VariantRoll[]; jay?: string };

const v = (lo: number, hi: number, tag: string, note?: string): VariantRow => (note ? { lo, hi, tag, note } : { lo, hi, tag });
const ONE_IN_20_CURSED = (note: string): VariantRoll => ({ what: "curse", sides: 20, rows: [v(1, 1, "cursed", note), v(2, 20, "")] });

export const VARIANTS: Record<string, Variant> = {
  "Bag of Holding": {
    page: 138,
    rolls: [
      {
        what: "size",
        sides: 100,
        rows: [
          v(1, 30, "250 pounds", "weighs 15 pounds; holds up to 250 pounds and 30 cubic feet"),
          v(31, 70, "500 pounds", "weighs 15 pounds; holds up to 500 pounds and 70 cubic feet"),
          v(71, 90, "1,000 pounds", "weighs 35 pounds; holds up to 1,000 pounds and 150 cubic feet"),
          v(91, 100, "1,500 pounds", "weighs 60 pounds; holds up to 1,500 pounds and 250 cubic feet"),
        ],
      },
    ],
  },
  "Bag of Tricks": { page: 138, rolls: [{ what: "type", sides: 10, rows: [v(1, 5, "type 1-5"), v(6, 8, "type 6-8"), v(9, 10, "type 9-0")] }] },
  "Beaker of Plentiful Potions": {
    page: 138,
    rolls: [
      {
        what: "potions",
        sides: 4,
        plus: 1,
        rows: [
          v(2, 2, "2 potions", "2 potions, dispensed 1 each per day, 3 times per week"),
          v(3, 3, "3 potions", "3 potions, dispensed 1 each per day, 2 times per week"),
          v(4, 4, "4 potions", "4 potions, each poured forth but 1 time per week"),
          v(5, 5, "5 potions", "5 potions, each poured forth but 1 time per week"),
        ],
      },
    ],
    jay: "what each potion is (the description doesn't name the table)",
  },
  "Bracers of Defense": {
    page: 139,
    rolls: [{ what: "armor class", sides: 100, rows: [v(1, 5, "AC 8"), v(6, 15, "AC 7"), v(16, 35, "AC 6"), v(36, 50, "AC 5"), v(51, 70, "AC 4"), v(71, 85, "AC 3"), v(86, 100, "AC 2")] }],
  },
  "Bucknard's Everfull Purse": {
    page: 140,
    rolls: [
      {
        what: "coins",
        sides: 100,
        rows: [
          v(1, 50, "silver, electrum, gold", "26 each of silver, electrum and gold pieces every morning"),
          v(51, 90, "copper, electrum, platinum", "26 each of copper, electrum and platinum pieces every morning"),
          v(91, 100, "copper, electrum, gems", "26 each of copper and electrum pieces and gems (base 10 g.p., up to 100 g.p.) every morning"),
        ],
      },
    ],
  },
  "Carpet of Flying": {
    page: 140,
    rolls: [
      {
        what: "size",
        sides: 100,
        rows: [
          v(1, 20, "3' × 5'", "3' × 5', carries 1 person, speed 42\""),
          v(21, 55, "4' × 6'", "4' × 6', carries 2 persons, speed 36\""),
          v(56, 80, "5' × 7'", "5' × 7', carries 3 persons, speed 30\""),
          v(81, 100, "6' × 9'", "6' × 9', carries 4 persons, speed 24\""),
        ],
      },
    ],
  },
  "Cloak of Displacement": {
    page: 141,
    rolls: [{ what: "size", sides: 100, rows: [v(1, 75, "human or elf size", "sized for humans or elves, 5' to 6' tall"), v(76, 100, "small size", "sized for persons about 4' tall: dwarves, gnomes, halflings")] }],
  },
  "Cloak of Elvenkind": {
    page: 141,
    rolls: [{ what: "size", sides: 100, rows: [v(1, 90, "human or elf size", "sized for human to elven-sized persons"), v(91, 100, "small size", "sized for smaller persons, 4' or so")] }],
  },
  "Cloak of Protection": { page: 141, rolls: [{ what: "plus", sides: 100, rows: [v(1, 35, "+1"), v(36, 65, "+2"), v(66, 85, "+3"), v(86, 95, "+4"), v(96, 100, "+5")] }] },
  "Crystal Ball": {
    page: 141,
    rolls: [{ what: "powers", sides: 100, rows: [v(1, 50, ""), v(51, 75, "with clairaudience"), v(76, 90, "with ESP"), v(91, 100, "with telepathy", "telepathy for communication only")] }],
  },
  "Deck of Many Things": { page: 142, rolls: [{ what: "plaques", sides: 100, rows: [v(1, 75, "13 plaques"), v(76, 100, "22 plaques")] }] },
  "Efreeti Bottle": {
    page: 143,
    rolls: [
      {
        what: "efreeti",
        sides: 100,
        rows: [
          v(1, 10, "insane", "the efreeti is insane and attacks as soon as it is released"),
          v(11, 20, "3 wishes", "the efreeti grants only 3 wishes"),
          v(21, 100, "", "the efreeti serves normally (Monster Manual)"),
        ],
      },
    ],
  },
  "Eyes of Petrification": {
    page: 144,
    rolls: [{ what: "effect", sides: 100, rows: [v(1, 25, "basilisk gaze", "works as the gaze of a basilisk"), v(26, 100, "", "turns the wearer to stone")] }],
  },
  "Figurine of Wondrous Power": {
    page: 144,
    rolls: [
      {
        what: "figurine",
        sides: 100,
        rows: [
          v(1, 15, "ebony fly"),
          v(16, 30, "golden lions (pair)"),
          v(31, 40, "ivory goats (trio)"),
          v(41, 55, "marble elephant"),
          v(56, 65, "obsidian steed"),
          v(66, 85, "onyx dog"),
          v(86, 100, "serpentine owl"),
        ],
        then: {
          "marble elephant": {
            what: "elephant (p. 145)",
            sides: 100,
            rows: [v(1, 50, "Asiatic (Elephant)"), v(51, 90, "African (Loxodont)"), v(91, 93, "Prehistoric (Mammoth)"), v(94, 100, "Prehistoric (Mastodon)")],
          },
        },
      },
    ],
  },
  "Girdle of Femininity/Masculinity": {
    page: 145,
    rolls: [{ what: "effect", sides: 100, rows: [v(1, 10, "removes all sex", "removes all sex from the wearer"), v(11, 100, "", "changes the wearer's sex")] }],
  },
  "Girdle of Giant Strength": {
    page: 145,
    rolls: [
      {
        what: "giant",
        sides: 100,
        rows: [
          v(1, 30, "hill giant", "Strength 19: +3 to hit, +7 damage, open doors 7 in 8 (3)"),
          v(31, 50, "stone giant", "Strength 20: +3 to hit, +8 damage, open doors 7 in 8 (3)"),
          v(51, 70, "frost giant", "Strength 21: +4 to hit, +9 damage, open doors 9 in 10 (4)"),
          v(71, 85, "fire giant", "Strength 22: +4 to hit, +10 damage, open doors 11 in 12 (4)"),
          v(86, 95, "cloud giant", "Strength 23: +5 to hit, +11 damage, open doors 11 in 12 (5)"),
          v(96, 100, "storm giant", "Strength 24: +6 to hit, +12 damage, open doors 19 in 20 (7 in 8)"),
        ],
      },
    ],
  },
  "Horn of Valhalla": {
    page: 147,
    rolls: [
      {
        what: "horn",
        sides: 20,
        rows: [
          v(1, 8, "silver", "summons 4-10 2nd-level berserk fighters; any class may use it"),
          v(9, 15, "brass", "summons 3-9 3rd-level berserk fighters; clerics, fighting-men and thieves may use it"),
          v(16, 18, "bronze", "summons 2-8 4th-level berserk fighters; clerics and fighting-men may use it"),
          v(19, 20, "iron", "summons 2-5 5th-level berserk fighters; fighting-men only"),
        ],
      },
      {
        what: "alignment",
        sides: 100,
        rows: [v(1, 50, "aligned", "summons only fighters of the horn's alignment, which Jay sets"), v(51, 100, "", "not aligned")],
      },
    ],
  },
  "Instrument of the Bards": {
    page: 148,
    rolls: [
      {
        what: "instrument",
        sides: 20,
        rows: [
          v(1, 5, "Fochlucan Bandore"),
          v(6, 9, "Mac-Fuirmidh Cittern"),
          v(10, 12, "Doss Lute"),
          v(13, 15, "Canaith Mandolin"),
          v(16, 17, "Cli Lyre"),
          v(18, 19, "Anstruth Harp"),
          v(20, 20, "Ollamh Harp"),
        ],
      },
    ],
  },
  "Iron Flask": {
    page: 148,
    rolls: [
      {
        what: "contents",
        sides: 100,
        rows: [
          v(1, 50, "empty"),
          v(51, 54, "air elemental"),
          v(55, 56, "demon, type I-III"),
          v(57, 57, "demon, type IV-VI"),
          v(58, 59, "lesser devil"),
          v(60, 60, "greater devil"),
          v(61, 65, "djinni"),
          v(66, 69, "earth elemental"),
          v(70, 72, "efreeti"),
          v(73, 76, "fire elemental"),
          v(77, 81, "invisible stalker"),
          v(82, 83, "mezzodaemon"),
          v(84, 85, "night hag"),
          v(86, 86, "nycadaemon"),
          v(87, 89, "rakshasa"),
          v(90, 93, "salamander"),
          v(94, 97, "water elemental"),
          v(98, 99, "wind walker"),
          v(100, 100, "xorn"),
        ],
      },
    ],
  },
  "Manual of Golems": {
    page: 149,
    rolls: [
      {
        what: "golem",
        sides: 20,
        rows: [
          v(1, 5, "clay", "clay golem, for clerics: 1 month and 65,000 g.p. to build"),
          v(6, 17, "flesh", "flesh golem, for magic-users: 2 months and 50,000 g.p. to build"),
          v(18, 18, "iron", "iron golem, for magic-users: 4 months and 100,000 g.p. to build"),
          v(19, 20, "stone", "stone golem, for magic-users: 3 months and 80,000 g.p. to build"),
        ],
      },
    ],
  },
  "Medallion of ESP": {
    page: 150,
    rolls: [{ what: "range", sides: 20, rows: [v(1, 15, "30' range"), v(16, 18, "30' range with empathy"), v(19, 19, "60' range"), v(20, 20, "90' range")] }],
  },
  "Necklace of Missiles": {
    page: 150,
    rolls: [
      {
        what: "missiles",
        sides: 20,
        rows: [
          v(1, 4, "3 missiles", "fireball missiles: one of 5 dice, two of 3 dice"),
          v(5, 8, "5 missiles", "fireball missiles: one of 6 dice, two of 4 dice, two of 2 dice"),
          v(9, 12, "7 missiles", "fireball missiles: one of 7 dice, two of 5 dice, four of 3 dice"),
          v(13, 16, "9 missiles", "fireball missiles: one of 8 dice, two of 6 dice, two of 4 dice, four of 2 dice"),
          v(17, 18, "7 missiles", "fireball missiles: one of 9 dice, two of 7 dice, two of 5 dice, two of 3 dice"),
          v(19, 19, "9 missiles", "fireball missiles: one of 10 dice, two of 8 dice, two of 6 dice, four of 4 dice"),
          v(20, 20, "9 missiles", "fireball missiles: one of 11 dice, two of 9 dice, two of 7 dice, two of 5 dice, two of 3 dice"),
        ],
      },
    ],
  },
  "Pearl of Power": {
    page: 151,
    rolls: [
      {
        what: "spell level recalled",
        sides: 100,
        rows: [
          v(1, 25, "1st level"),
          v(26, 45, "2nd level"),
          v(46, 60, "3rd level"),
          v(61, 75, "4th level"),
          v(76, 85, "5th level"),
          v(86, 92, "6th level"),
          v(93, 96, "7th level"),
          v(97, 98, "8th level"),
          v(99, 99, "9th level"),
          v(100, 100, "2 spells", "recalls 2 spells of 1st to 6th level"),
        ],
        then: {
          "2 spells": {
            what: "level of each (d6)",
            sides: 6,
            times: 2,
            rows: [v(1, 1, "1st"), v(2, 2, "2nd"), v(3, 3, "3rd"), v(4, 4, "4th"), v(5, 5, "5th"), v(6, 6, "6th")],
          },
        },
      },
      ONE_IN_20_CURSED("of opposite effect: it causes a spell to be forgotten"),
    ],
  },
  "Pearl of Wisdom": { page: 151, rolls: [ONE_IN_20_CURSED("cursed to work in reverse: the wearer loses 1 point of Wisdom")] },
  "Periapt of Proof Against Poison": { page: 151, rolls: [{ what: "plus", sides: 20, rows: [v(1, 8, "+1"), v(9, 14, "+2"), v(15, 18, "+3"), v(19, 20, "+4")] }] },
  "Phylactery of Long Years": { page: 152, rolls: [ONE_IN_20_CURSED("cursed to operate in reverse")] },
  "Quaal's Feather Token": {
    page: 152,
    rolls: [{ what: "token", sides: 20, rows: [v(1, 4, "anchor"), v(5, 7, "bird"), v(8, 10, "fan"), v(11, 13, "swan boat"), v(14, 18, "tree"), v(19, 20, "whip")] }],
  },
  "Robe of the Archmagi": {
    page: 152,
    rolls: [{ what: "color", sides: 100, rows: [v(1, 45, "white", "white: good alignment"), v(46, 75, "gray", "gray: neutral, neither good nor evil"), v(76, 100, "black", "black: evil alignment")] }],
  },
  "Scarab of Protection": {
    page: 154,
    rolls: [ONE_IN_20_CURSED("reversed: -2 on the possessor's dice. 1 in 5 of these are really +2 once a cleric of 16th level or higher removes the curse; Jay decides which")],
  },
};

/**
 * Items whose description sets a count, charges or type without a die or
 * table the vault can roll, or points at another item's table, or prints a
 * roll that doesn't add up (Chime of Opening's charges, Boots of Levitation's
 * weight). Jay sets these from the page named.
 */
export const JAY_SETS: Record<string, { page: number; what: string }> = {
  "Bag of Beans": { page: 137, what: "the number of beans" },
  "Bag of Transmuting": { page: 138, what: "how many uses it has" },
  "Book of Infinite Spells": { page: 138, what: "its pages" },
  "Boots of Levitation": { page: 139, what: "the weight they lift" },
  "Bracers of Defenselessness": { page: 139, what: "their armor class" },
  "Candle of Invocation": { page: 140, what: "its alignment" },
  "Chime of Opening": { page: 140, what: "its charges" },
  "Dust of Appearance": { page: 143, what: "how many containers there are" },
  "Dust of Disappearance": { page: 143, what: "how many containers there are" },
  "Incense of Meditation": { page: 147, what: "how many pieces there are" },
  "Incense of Obsession": { page: 147, what: "how many pieces there are" },
  "Ioun Stones": { page: 147, what: "how many stones there are and what each does" },
  "Javelin of Lightning": { page: 149, what: "how many javelins there are" },
  "Javelin of Piercing": { page: 149, what: "how many javelins there are" },
  "Jewel of Flawlessness": { page: 149, what: "its facets" },
  "Keoghtom's Ointment": { page: 149, what: "how many jars there are" },
  "Medallion of Thought Projection": { page: 150, what: "its type" },
  "Mirror of Life Trapping": { page: 150, what: "its compartments" },
  "Necklace of Prayer Beads": { page: 151, what: "its special beads" },
  "Nolzurs' Marvelous Pigments": { page: 151, what: "how many containers there are" },
  "Robe of Useful Items": { page: 153, what: "its extra patches" },
  "Scarab of Enraging Enemies": { page: 153, what: "its charges" },
  "Scarab of Insanity": { page: 153, what: "its charges" },
  "Trident of Fish Command": { page: 155, what: "its charges" },
  "Trident of Submission": { page: 155, what: "its charges" },
  "Trident of Warning": { page: 155, what: "its charges" },
};
