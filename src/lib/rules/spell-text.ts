/**
 * Spell descriptions as printed in Woundwort's Warren, shown when a player
 * taps a spell name. Nothing here is paraphrased or filled in.
 *
 * - WW pp. 30-54: a description of every spell on the house lists (pp. 28-29),
 *   magic-user spells on pp. 30-39 and 45-51, cleric spells on pp. 40-44 and
 *   52-54. This edition (28 Nov 2026) replaces the earlier short notes, which
 *   sent readers to Men & Magic, Moldvay and Cook/Marsh. WW p. 25 still says
 *   "Unless otherwise noted, spells will function as described in" Men & Magic,
 *   but WW now describes every spell itself, so its text is the one shown.
 * - WW p. 25: the saving throw rule (every spell) and casting times (five spells).
 * - WW p. 47: the note on the 7th-level heading, shown with the magic-user's
 *   7th-level spells.
 * - WW pp. 28-29: the footnotes for the list marks (Greyhawk, underlined).
 *
 * Copied from the PDF's text layer and checked against the page images.
 * Spelling, capitals and wording are as printed, the book's slips included
 * ("levels o the user", "Ventriliquism", "Fear spelll", "30% 15%chance").
 * Only the typography is plain: straight quotes and "-" for dashes. The
 * tables (Contact Higher Plane, both Symbols, Prismatic Wall, Monster
 * Summoning VII) are rebuilt from the page images; "\n" is a line break
 * inside a cell, and Holy Word's lines are kept as lines.
 *
 * To correct a passage, check it against the page image first; the scan is the source.
 */
import {
  CHAOTIC_REVERSE_NOTE,
  GREYHAWK_NOTE,
  spell,
  type Spell,
} from "./spells";

export const SPELL_TEXT_SOURCE = "Woundwort's Warren pp. 25, 28-54";

/** A paragraph, or a table as printed (an empty head means the table has no header row). */
export type TextBlock = string | { head: string[]; rows: string[][] };
/** One entry in Woundwort's Warren: the heading as printed, its page and its text. */
export type Passage = { page: string; title: string; blocks: TextBlock[] };

export type SpellText = {
  spell: Spell;
  /** The spell's own description (WW pp. 30-54). */
  text: Passage;
  /** Other WW text that applies to this spell: casting time, the 7th-level note, the list marks. */
  notes: Passage[];
  /** Descriptions of the spells its text is built on ("Same as Hold Person", "like a Wall of Stone"). */
  refs: Passage[];
  /** Pending ruling keys in the rulings table that bear on this spell. */
  rulings: string[];
};

export type SpellRulingView = {
  key: string;
  status: "pending" | "decided";
  answer: string | null;
};

/**
 * What /api/spells/[key] sends: the text, each ruling as the rulings table has
 * it now, whether the viewer can open /gm/rulings, and SPELL_GENERAL. Client
 * code imports only types from this module, so the book text never ships in a
 * public script.
 */
export type SpellTextView = Omit<SpellText, "rulings"> & {
  rulings: SpellRulingView[];
  staff: boolean;
  general: Passage;
};

/** WW p. 25, true of every spell. */
export const SPELL_GENERAL: Passage = {
  page: "25",
  title: "Spells",
  blocks: [
    "Unless otherwise noted, spells will function as described in Dungeons & Dragons, Volume 1, Men & Magic.",
    "A saving throw versus magic is allowed against any spell unless specifically noted in the particular spell description or in the spell notes hereafter.",
  ],
};

const CASTING_TIME: Passage = {
  page: "25",
  title: "Casting Times",
  blocks: [
    "Casting times for spells (including those read from scrolls) fall into two categories: momentary or extended. The casting time for most spells is momentary, requiring about 10 to 30 seconds to perform the needed gestures and incantations. Spells with a momentary casting time may be used during combat. Spells with an extended casting time are those which require a lengthy ritual to complete. Casting time for such spells can be anywhere from 1 turn to several days, perhaps even longer. Spells with an extended casting time include: cure light wounds, bless, cure serious wounds, commune, and contact higher plane.",
  ],
};

/** The five spells WW p. 25 names as having an extended casting time. */
const EXTENDED = new Set([
  "cl:cure-light-wounds",
  "cl:bless",
  "cl:cure-serious-wounds",
  "cl:commune",
  "mu:contact-higher-plane",
]);

/** The magic-user's 7th-level heading on WW p. 47 carries this note. */
const SEVENTH_LEVEL: Passage = {
  page: "47",
  title: "7th Level",
  blocks: ["(Spells with no saving throw unless otherwise indicated!)"],
};

const greyhawkNote = (s: Spell): Passage => ({
  page: s.cls === "cleric" ? "29" : "28",
  title: s.cls === "cleric" ? "Cleric Prayer List" : "Magic-User Spell List",
  blocks: [`*: ${GREYHAWK_NOTE}`],
});

const UNDERLINED: Passage = {
  page: "29",
  title: "Cleric Prayer List",
  blocks: [`Underlined: ${CHAOTIC_REVERSE_NOTE}`],
};

/** Each spell's description, keyed like spells.ts (WW pp. 30-54). */
const TEXT = {
  "mu:charm-person": {
    page: "30",
    title: "Charm Person",
    blocks: [
      'This spell applies to all two-legged, generally mammalian figures near to or less than man-size, excluding all monsters in the "Undead" class but including Sprites, Pixies, Nixies, Kobolds, Goblins, Orcs, Hobgoblins, and Gnolls. If the spell is successful it will cause the charmed entity to come completely under the influence of the Magic-User until such time as the "charm" is dispelled. In cases where multiple victims are charmed by a single magic-user, the caster\'s ability to "manage his subjects" may become strained. The referee should devise a secret system for determining the maximum number of individuals that can be safely managed under the spell simultaneously. When this maximum is exceeded, some or perhaps all of the victims should be allowed additional saving throws to throw off the charm. Range: 120\'.',
    ],
  },
  "mu:detect-magic": {
    page: "30",
    title: "Detect Magic",
    blocks: [
      'A spell to determine if there has been some enchantment laid on a person, place or thing. It has limited range and short duration. It is useful, for example, to discover if some item is magical, a door has been "held" or "wizard locked", etc. This spell will not reveal persons or objects that are magically invisible.',
    ],
  },
  "mu:floating-disc": {
    page: "30",
    title: "Floating Disc",
    blocks: [
      "This spell creates an invisible magical platform about the size and shape of a small round shield which can carry up to 5,000 coins (500lbs) of weight. It cannot be created in a place occupied by another object. The floating disc will be created at the height of the casters waist, and will remain at that height, following the caster wherever he or she goes. If the caster goes further than 6 feet from the disc, it will automatically follow, with a movement rate equal to the caster's. When the spell duration ends, the floating disc will disappear, suddenly dropping anything that was on it. Range: 6', Duration: 6 turns.",
    ],
  },
  "mu:hold-portal": {
    page: "30",
    title: "Hold Portal",
    blocks: [
      "A spell to hold a door, gate or the like. It is similar to a locking spell (Wizard Lock?), but is not permanent. Roll two dice to determine the duration of the spell in rounds. Dispell Magic will immediately negate it, a strong anti-magical creature will shatter it and a Knock will open it.",
    ],
  },
  "mu:light": {
    page: "30",
    title: "Light",
    blocks: [
      "The light summoned by this spell is equivalent to torch light; the spell casts light in a circle 30' in diameter, not equal to full daylight. It lasts for a number of turns equal to 6 + the number of levels o the user; thus, a 7th level Magic-User would cast the spell for 13 turns. The spell may be centered upon an object (e.g. a stone, a statue, a sword, etc.), causing the item to glow. If cast upon the eyes of a person or creature, the target must make a saving throw versus magic or suffer partial blindness (-2 to all rolls) for the duration of the spell.",
    ],
  },
  "mu:magic-missile": {
    page: "30",
    title: "Magic Missile",
    blocks: [
      "A magic missile is a glowing arrow, created and shot by magic, which does 2-7 (1d6+1) points of damage to any creature it strikes. It will automatically hit any visible target. For every 5 levels the caster has gained, he or she may shoot two more missiles when casting the spell. EXAMPLE: a 6th level magic-user may cast three missiles. These may be shot at one target, or the caster may choose to cast the missiles at different targets. There is no measurable duration for this spell. Upon casting, the effect is immediate. No saving throw against this spell is allowed. Range: 150'.",
    ],
  },
  "mu:protection-from-chaos": {
    page: "31",
    title: "Protection from Chaos",
    blocks: [
      'This spell hedges the conjurer round with a magic circle to keep out attacks from enchanted monsters. It also serves as an "armor" from various attacks and opponents aligned with "Chaos," adding a +1 to all saving throws and taking a -1 from hit dice of evil opponents. (Note that this spell is not cumulative in effects with magic armor and rings, although it will continue to keep out enchanted monsters.) The spell blocks all attack forms initiated by enchanted creatures, including melee, missile attacks, spell-like powers, and mind attacks. Beings that are conjured, created, gated, or summoned are considered enchanted for purposes of this spell. The spell may be cast in reverse, thus providing protection from "Law." Duration: 6 turns.',
    ],
  },
  "mu:read-languages": {
    page: "31",
    title: "Read Languages",
    blocks: [
      "The means by which directions and the like are read, particularly on treasure maps. It is otherwise like the Read Magic spell.",
    ],
  },
  "mu:read-magic": {
    page: "31",
    title: "Read Magic",
    blocks: [
      "The means by which the incantations on an item or scroll are read. Without such a spell or similar device magic is unintelligible to even a Magic-User. The spell is of short duration (one or two readings being the usual limit).",
    ],
  },
  "mu:sleep": {
    page: "31",
    title: "Sleep",
    blocks: [
      'A sleep spell affects from 2-16 1st level types (hit dice of up to 1+1), from 2-12 2nd level types (hit dice of up to 2+1), from 1-6, 3rd level types, and but 1 4th level type (up to 4+1 hit dice). The spell always effects up to the number of creatures determined by the dice. If more than the number rolled could be affected, determine which "sleep" by random selection. Range: 24\'. The caster may specify the target(s) of this spell, thus allowing it to be cast at an enemy without the danger of catching comrades within its effect. If the target is a group of creatures, those to be affected must be generally described (i.e. "all hostile opponents," "the orc archers," etc.). Alternatively, the caster may narrow the spell\'s effect to select a single stated target. Any target that rolls a successful save versus magic will completely avoid the affects of this spell.',
    ],
  },
  "mu:continual-light": {
    page: "31",
    title: "Continual Light",
    blocks: [
      "This spell creates a light wherever the caster desires. It sheds a circle of illumination that extends 60 feet from the target, but does not equal full daylight. Otherwise, this spell has the same effects limitations as the first level magic-user spell, light, but will continue until dispelled by the caster (or by a dispel magic spell). Range: 120'.",
    ],
  },
  "mu:detect-chaos": {
    page: "31",
    title: "Detect Chaos",
    blocks: [
      'A spell to detect objects, intentions, and creatures aligned with "Chaos." Note that poison, for example, is neither lawful nor chaotic. The spell may be cast in reverse allowing detection of the forces of "Law." Duration: 2 turns. Range: 60\'.',
    ],
  },
  "mu:detect-invisibility": {
    page: "31",
    title: "Detect Invisibility",
    blocks: [
      "A spell to find secreted treasure hidden by an Invisibility spell. It will also locate invisible creatures. Duration: 6 turns. Range: 10' x the level of the Magic-User casting it, i.e. a level 11 would have a range of 110'.",
    ],
  },
  "mu:esp": {
    page: "31",
    title: "ESP",
    blocks: [
      "A spell which allows the user to detect the thoughts (if any) of whatever lurks behind doors or in the darkness. It can penetrate solid rock up to about 2' in thickness, but a thin coating of lead will prevent its penetration. Duration: 12 turns. Range: 60'.",
    ],
  },
  "mu:invisibility": {
    page: "31",
    title: "Invisibility",
    blocks: [
      "A spell which lasts until it is broken by the user or by some outside force (remember that as in CHAINMAIL, a character cannot remain invisible and attack). It affects only the person or thing upon whom or which it is cast. Range: 240'.",
    ],
  },
  "mu:knock": {
    page: "32",
    title: "Knock",
    blocks: [
      "A spell which opens secret doors, held portals, doors locked by magic, barred or otherwise secured gates, etc. Range: 60'.",
    ],
  },
  "mu:levitate": {
    page: "32",
    title: "Levitate",
    blocks: [
      "This spell lifts the caster, all motion being in the vertical plane; however, the user could, for example, levitate to the ceiling, and move horizontally by use of his hands. The speed at which the caster may rise or descend is 60' per round, or 1' per second. Range (of levitation): 20'/level of the Magic-User. Duration: 6 turns + the level of the user.",
    ],
  },
  "mu:locate-object": {
    page: "32",
    title: "Locate Object",
    blocks: [
      "In order for this spell to be effective it must be cast with certain knowledge of what is to be located. Thus, the exact nature, dimensions, coloring, etc. of some magical item would have to be known in order for the spell to work. Well known objects such as a flight of stairs leading upwards can be detected with this spell however. The spell gives the user the direction of the object desired but not the distance. The desired object must be within range. Range: 60' + 10'/level of the Magic-User employing the spell, i.e. a level 10 has a 160' range.",
    ],
  },
  "mu:mirror-image": {
    page: "32",
    title: "Mirror Image",
    blocks: [
      'With this spell, the caster creates 2-5 (1d4+1) additional images of himself or herself which look exactly the same as the caster and do exactly what he or she does. Any attack on the spell caster will strike an image instead. An attack on an image will destroy it, whether or not that attack actually "hits". The attack will be "used up", but one image will disappear and will not return (until the spell is cast again). Range: 0 (caster only), Duration: 6 turns.',
    ],
  },
  "mu:phantasmal-force": {
    page: "32",
    title: "Phantasmal Force",
    blocks: [
      "The creation of vivid illusions of nearly anything the user envisions (a projected mental image so to speak). As long as the caster concentrates on the spell, the illusion will continue unless touched by some living creature, so there is no limit on duration, per se. Damage caused to viewers of a Phantasmal Force will be real if the illusion is believed to be real. Range: 240'.",
    ],
  },
  "mu:web": {
    page: "32",
    title: "Web",
    blocks: [
      "This spell will generate sufficient webs to cover a 10' x 10' x 20' area in any turn. The webs are great sticky masses of strands which are difficult to sever but subject to flame. Powerful creatures such as giants can break through a web spell in 2 combat rounds. Normal men and lesser creatures will take a minimum of 2 turns to escape. A Flaming Sword will slash through them in one turn. The duration of the spell is 8 hours. The range is 30' per level of the caster.",
    ],
  },
  "mu:wizard-lock": {
    page: "32",
    title: "Wizard Lock",
    blocks: [
      "Similar to a Hold Portal, this spell lasts indefinitely. It can be opened by a Knock without breaking the spell. A Wizard Lock can be passed through without a spell of any kind by a Magic-User three levels above the one who placed the spell. If so desired the caster of this spell may incorporate a pass-phrase, hand-sign, or similar device that will open the held door or object. The magic-user who placed the spell may freely pass through the held portal at any time.",
    ],
  },
  "mu:clairaudience": {
    page: "32",
    title: "Clairaudience",
    blocks: [
      "Same as Clairvoyance except it allows hearing rather than visualization. Use of this spell is subject to the same limitations and range as ESP. There must be some person or creature present in the target location, through whose ears the caster may listen. The spell may be cast into/ through a crystal ball.",
    ],
  },
  "mu:clairvoyance": {
    page: "33",
    title: "Clairvoyance",
    blocks: [
      "Same as ESP spell except the spell user can visualize rather than merely pick up thoughts. Use of this spell is subject to the same limitations and range as ESP. To be effective, there must be some person or creature present, through whose eyes the caster may view the target location.",
    ],
  },
  "mu:dispel-magic": {
    page: "33",
    title: "Dispel Magic",
    blocks: [
      "Unless countered, this spell will be effective in dispelling enchantments of most kinds (referee's option), except those on magical items and the like. This is modified by the following formula. The success of a Dispell Magic spell is a ratio of the dispeller over the original spell caster, so if a 5th level Magic-User attempts to dispell the spell of a 10th level Magic-User there is a 50% chance of success. Duration: 1 turn. Range: 120'.",
    ],
  },
  "mu:field-of-force": {
    page: "33",
    title: "Field of Force",
    blocks: [
      "A shimmering force field is created and will persist for 1 round per level of the caster. The field is one inch thick and will cover an area up to 20' x 20'. The field will block passages, doorways, or even cover pits. It is impervious to normal physical force, but hits by large creatures of 6 or more HD will reduce the duration by 1-4 rounds per strike. Magic (and possibly magical creatures) may pass through the field, but spells of 3rd level or below will be reduced to half strength.",
    ],
  },
  "mu:fireball": {
    page: "33",
    title: "Fireball",
    blocks: [
      "A missile which springs from the finger of the Magic-User. It explodes with a burst radius of 20' (slightly larger than specified in CHAINMAIL). In a confined space the Fire Ball will generally conform to the shape of the space (elongate or whatever). The damage caused by the missile will be in proportion to the level of its user. A 6th level Magic-User throws a 6-die missile, a 7th a 7-die missile, and so on. (Note that Fire Balls from Scrolls and Wands are 6-die missiles and those from Staves are 8-die missiles. The duration of this spell is 1 round, after which the magical fire dissipates. Combustible items ignited by the blast, however, may continue to burn. Range: 240'.",
    ],
  },
  "mu:fly": {
    page: "33",
    title: "Fly",
    blocks: [
      "By means of this spell the user is able to fly at a speed of up to 120'/turn. The spell lasts for the number of turns equal to the level of the Magic-User plus the number of pips on a six-sided die which is secretly determined by the referee.",
    ],
  },
  "mu:haste": {
    page: "33",
    title: "Haste",
    blocks: [
      "The duration of this spell is 1 round per level of the caster. The spell may be targeted at a specific creature or group of creatures in the same manner as a sleep spell (above). Targeted creatures of less than 4 hit dice receive no saving throw against the spell's effects. The area of effect is a 60' diameter circle. The movement rate of affected creatures becomes doubled. In combat a group or individual affected by the spell will gain a +3 bonus to all initiative dice and is allowed double the normal number of attacks each round, with the second attack coming at the end of the round. The spell does not allow for increased rate of spell casting. This spell may be used to counter or negate the effects of a slow spell. Multiple castings of this spell will not have a cumulative effect, unless used to negate multiple castings of a slow spell.",
    ],
  },
  "mu:hold-person": {
    page: "33",
    title: "Hold Person",
    blocks: [
      "A spell similar to a Charm Person but which is of both limited duration and greater effect. It will effect from 1-4 persons. If it is cast at only a single person it has the effect of reducing the target's saving throw against magic by -2. Held persons immediately enter a trance-like state and remain stationary until some instruction is given by the caster, which they will carry out in a automaton-like manner. Any command will be obeyed, unless the order is obvious self-destruction; in which case another saving throw at +4 is allowed. If this roll fails the instruction will be carried out regardless, even if the victim is ordered to fall upon his own sword. Duration: 6 turns + level of the caster. Range: 120'.",
    ],
  },
  "mu:infravision": {
    page: "34",
    title: "Infravision",
    blocks: [
      "This spell allows the recipient to see infra-red light waves, thus enabling him to see in total darkness. Duration: 1 day. Range of infravision: 40-60'.",
    ],
  },
  "mu:invisibility-10-radius": {
    page: "34",
    title: "Invisibility, 10' radius",
    blocks: [
      "An Invisibility spell with an extended projection but otherwise no different from the former spell.",
    ],
  },
  "mu:lightning-bolt": {
    page: "34",
    title: "Lightning Bolt",
    blocks: [
      "Utterance of this spell generates a lightning bolt 60' long and up to 7.5' wide. If the space is not long enough to allow its full extension, the missile will double back to attain 60', possibly striking its creator. It is otherwise similar to a Fire Ball, but as stated in CHAINMAIL the head of the missile may never extend beyond the 240' range.",
    ],
  },
  "mu:protection-chaos-10-r": {
    page: "34",
    title: "Protection from Chaos, 10' radius",
    blocks: [
      "A Protection from Chaos spell which extends to include a circle around the Magic-User and also lasts for 12 rather than 6 turns.",
    ],
  },
  "mu:protection-normal-missiles": {
    page: "34",
    title: "Protection from Normal Missiles",
    blocks: [
      "The recipient of this charm becomes impervious to normal missiles. This implies only those missiles projected by men, humanoids, and non-enchanted creatures of 3 HD or less. Duration: 12 turns. Range: 30'.",
    ],
  },
  "mu:slow": {
    page: "34",
    title: "Slow",
    blocks: [
      "A broad-area spell which effects up to 24 creatures within a 60' diameter circle. The spell may be targeted at a specific creature or group of creatures in the same manner as a sleep spell. Targeted creatures of less than 4 hit dice receive no saving throw against the spell's effects. The movement rate of affected creatures is halved. In combat a group or individual affected by the spell will suffer an automatic loss of initiative rolls, and may only attack once every other round. The effects of this spell will slow spell casters so that the minimum casting time of any spell becomes two rounds. Additional castings of this spell upon a group or individual already affected will multiply the spell's effects. This spell may be used to negate the effects of a haste spell. The duration of this spell is 1 round per level of the caster. Range: 240'.",
    ],
  },
  "mu:water-breathing": {
    page: "34",
    title: "Water Breathing",
    blocks: [
      "A spell whereby it is possible to breathe under water without harm or difficulty. Duration: 12 turns. Range 30'.",
    ],
  },
  "mu:charm-monster": {
    page: "34",
    title: "Charm Monster",
    blocks: [
      'The counterpart of a Charm Person spell which is employable against all creatures. If animals or creatures with three or fewer hit dice are involved determine how many are effected by the spell by rolling three six-sided dice. It is otherwise identical to the Charm Person spell. The referee may regulate this spell in the same manner as the charm person spell, by limiting the number of charmed creatures that the caster is able to successfully "handle."',
    ],
  },
  "mu:confusion": {
    page: "35",
    title: "Confusion",
    blocks: [
      "This spell will immediately effect creatures with two or fewer hit-dice. For creatures above two hit dice the following formula is used to determine when the spell takes effect: score of a twelve-sided die roll less the level of the Magic-User casting the spell = delay in effect, i.e. a positive difference means a round delay, while a zero or negative difference means immediate effect. Creatures with four or more hit dice will have saving throws against magic, and on those rounds they make their saving throws they are not confused; but this check must be made each round the spell lasts, and failure means they are confused. The spell will effect as many creatures as indicated by the score rolled on two six-sided dice with the addition of + 1 for each level above the 8th that the Magic-User casting the spell has attained. Confused creatures will attack the Magic-User's party (dice score 2-5), stand around doing nothing (6-8), or attack each other (9-12). Roll each round. Duration: 12 rounds. Range: 120'.",
    ],
  },
  "mu:dimension-door": {
    page: "35",
    title: "Dimension Door",
    blocks: [
      "A limited Teleport spell which allows the object to be instantly transported up to 360' in any direction (including up or down). There is no chance of misjudging when using a Dimension Door, so the user always arrives exactly where he calls, i.e. 120' upwards, 320' east, etc. Range: 10'.",
    ],
  },
  "mu:hallucinatory-terrain": {
    page: "35",
    title: "Hallucinatory Terrain",
    blocks: [
      "By means of this spell terrain features can either be hidden or created-an illusion which effects a large area. Thus a swamp, hill, ridge, woods, or the like can be concealed or made to appear. The spell is broken when the magicked area is contacted by an opponent. Range: 240'.",
    ],
  },
  "mu:massmorph": {
    page: "35",
    title: "Massmorph",
    blocks: [
      "This spell is used to conceal up to 100 men (or creatures of near man size) as a woods, orchards, or any other common natural terrain feature large enough to conceal the body of men in question (e.g. large boulders, stalagmites, giant mushrooms, snow drifts, sand dunes, etc.). The concealed figures may be moved through without being detected as anything other than trees, and it will not effect the spell. It will be negated by a command for the caster or by means of a Dispell Magic spell. Range: 240'.",
    ],
  },
  "mu:plant-growth": {
    page: "35",
    title: "Plant Growth",
    blocks: [
      "This spell causes normal brush or woods to become thickly overgrown and entangled with creepers, vines, thorns, briars and so on, so as to make the area virtually impassable. It will effect an area of up to 30 square feet in dungeons or 30 square yards in the wilderness, the dimensions decided by the caster of the spell. Duration: until the spell is negated by a Dispell Magic. Range: 120'.",
    ],
  },
  "mu:polymorph-other": {
    page: "35",
    title: "Polymorph Other",
    blocks: [
      "Unlike the spell to Polymorph Self, this spell lasts until it is dispelled. The spell gives all characteristics of the form of the creature, but not necessarily its mentality. For a player character (or NPC) transformed by this spell, the DM may allow a secondary saving throw in order for the affected individual to maintain their original \"mentality.\" Polymorphed creatures retain their original hit point total after the transformation. Thus a goblin with 4 hit points transformed into a dragon would acquire all of the dragon's regular abilities, including a breath weapon capable of inflicting damage appropriate to that type/age of dragon. However, he will still possess only 4 hit points. Likewise, a troll with 25 hit points that is transformed into a snail would retain it's original 25 hit points, making it impossible to kill by simply stepping upon it. If used to transform an individual into a non-intelligent or inanimate object (e.g. a tree or a boulder), the duration of the effect will be random, from 1 to 100 days, to be secretly determined by the referee. Range: 60'.",
    ],
  },
  "mu:polymorph-self": {
    page: "36",
    title: "Polymorph Self",
    blocks: [
      "A spell allowing the user to take the shape of anything he desires, but he will not thereby acquire the combat abilities of the thing he has polymorphed himself to resemble. That is, while the user may turn himself into a dragon of some type, he will not gain the ability to fight and breathe, but he will be able to fly. Duration: 6 turns + the level of the Magic-User employing it.",
    ],
  },
  "mu:remove-curse": {
    page: "36",
    title: "Remove Curse",
    blocks: [
      'A spell to remove any one curse or evil sending. Note that using this spell on a "cursed sword", for example, would make the weapon an ordinary sword, not some form of enchanted blade. Range: Adjacent to the object.',
    ],
  },
  "mu:wall-of-fire": {
    page: "36",
    title: "Wall of Fire",
    blocks: [
      "The spell will create a wall of fire which lasts until the Magic-User no longer concentrates to maintain it. The fire wall is opaque. It prevents creatures with under four hit dice from entering/passing through. Undead will take two dice of damage (2-12) and other creatures one die (1-6) when breaking through the fire. The shape of the wall can be either a plane of up to 60' width and 20' in height, or it can be cast in a circle of 30' diameter and 20' in height. Range: 60'.",
    ],
  },
  "mu:wall-of-ice": {
    page: "36",
    title: "Wall of Ice",
    blocks: [
      "A spell to create a wall of ice six inches thick, in dimensions like that of a Wall of Fire. It negates the effects of creatures employing fire and/or fire spells. It may be broken through by creatures with four or more hit dice, with damage equal to one die (1-6) for non-fire employing creatures and double that for fire-users. Range: 120'.",
    ],
  },
  "mu:wizard-eye": {
    page: "36",
    title: "Wizard Eye",
    blocks: [
      "A spell which allows the user to send a visual sensor up to 240' away in order to observe the scene without himself moving. The \"eye\" is invisible. It moves 120'/turn. Duration: 6 turns.",
    ],
  },
  "mu:animate-dead": {
    page: "36",
    title: "Animate Dead",
    blocks: [
      "The creation of animated skeletons or zombies. It in no way brings a creature back to life. For the number of dead animated simply roll one die for every level above the 8th the Magic-User is, thus a level 8 gets one die or from 1-6 animated dead. Note that the skeletons or dead bodies must be available in order to animate them. The spell lasts until dispelled or the animated dead are done away with.",
    ],
  },
  "mu:cloudkill": {
    page: "36",
    title: "Cloudkill",
    blocks: [
      "This spell creates a moving, poisonous cloud of vapor which is deadly to all creatures with less than five hit dice. Movement: 60'/turn according to wind direction, or directly away from the spell caster if there is no wind. Dimensions: 30' diameter. Duration: 6 turns, but the cloud is dispelled by unusually strong winds or trees. Note that the cloud is heavier than air so it will sink to the lowest possible level.",
    ],
  },
  "mu:conjure-elemental": {
    page: "36",
    title: "Conjure Elemental",
    blocks: [
      "A spell to conjure an Air, Water, Fire, or Earth Elemental. Only one of each type can be conjured by a Magic-User during any one day. The Elemental will remain until dispelled, but the Magic-User must concentrate on control or the elemental will turn upon its conjurer and attack him (see CHAINMAIL). Conjured elementals are the strongest, with 16 hit dice as explained in MONSTERS & TREASURE. Range: 240'.",
    ],
  },
  "mu:contact-higher-plane": {
    page: "37",
    title: "Contact Higher Plane",
    blocks: [
      'This spell allows the magical-type to seek advice and gain knowledge from creatures inhabiting higher planes of existence (the referee). Of course, the higher the plane contacted, the greater the number of questions that can be asked, the greater the chance that the information will be known, and the higher the probability that the question will be answered truthfully. Use the table below to determine these factors, as well as the probability of the Magic-User going insane. Only questions which can be answered "yes" or "no" are permitted.',
      {
        head: [
          "Plane",
          "# of Questions",
          "Chance of Knowing",
          "Veracity",
          "Insanity",
        ],
        rows: [
          ["3rd", "3", "25%", "30%", "Nil"],
          ["4th", "4", "30%", "40%", "10%"],
          ["5th", "5", "35%", "50%", "20%"],
          ["6th", "6", "40%", "60%", "30%"],
          ["7th", "7", "50%", "70%", "40%"],
          ["8th", "8", "60%", "75%", "50%"],
          ["9th", "9", "70%", "80%", "60%"],
          ["10th", "10", "80%", "85%", "70%"],
          ["11th", "11", "90%", "90%", "80%"],
          ["12th", "12", "95%", "100%", "90%"],
        ],
      },
    ],
  },
  "mu:feeblemind": {
    page: "37",
    title: "Feeblemind",
    blocks: [
      "A spell usable only against Magic-Users, it causes the recipient to become feeble-minded until the spell is countered with a Dispell Magic. Because of its specialized nature the Feeblemind spell has a 20% better chance of success, i.e. lowers the Magic-Users saving throw against magic by 4, so that if normally a 12 or better were required to save against magic, a 16 would be required against a Feeblemind. A magic user affected by this spell becomes a helpless idiot, unable to cast spells or solve any sort of problem requiring intelligence or reasoning. An elf will succumb to this spell only whilst he is operating as a magic-user. Once affected all acquired spell knowledge is utterly erased from the elf's mind, and he may not switch to fighting-man until the Feeblemind is dispelled, as the effects of the spell will totally inhibit the meditations necessary for transition to the other class. Range: 240'.",
    ],
  },
  "mu:growth-of-animals": {
    page: "37",
    title: "Growth of Animals",
    blocks: [
      "A spell which will cause from 1-6 normal-sized animals (not merely mammals) to grow to giant-size with proportionate attack capabilities. Duration: 12 turns. Range 120'.",
    ],
  },
  "mu:hold-monster": {
    page: "37",
    title: "Hold Monster",
    blocks: ["Same as Hold Person but applicable to Monsters."],
  },
  "mu:magic-jar": {
    page: "37",
    title: "Magic Jar",
    blocks: [
      "By means of this device the Magic-User houses his life force in some inanimate object (even a rock) and attempts to possess the body of any other creature within 120' of his Magic jar. The container for his life force must be within 30' of his body at the time the spell is pronounced. Possession of another body takes place when the creature in question fails to make its saving throw against the magic. If the possessed body is destroyed, the spirit of the Magic-User returns to the Magic Jar, and from thence it may attempt another possession or return to the Magic-Users body. The spirt of the Magic-User can return to the Magic Jar at any time he so desires. Note that if the body of the Magic-User is destroyed the life force must remain in a possessed body or the Magic Jar. If the Magic-Jar is destroyed the Magic-User is totally annihilated.",
    ],
  },
  "mu:passwall": {
    page: "37",
    title: "Passwall",
    blocks: [
      "A spell which opens a hole in a solid rock wall, man-sized and up to 10' in length. Duration: 3 turns. Range: 30'.",
    ],
  },
  "mu:telekinesis": {
    page: "38",
    title: "Telekinesis",
    blocks: [
      "By means of this spell objects may be moved by mental force. Weight limits are calculated by multiplying the level of the Magic-User by 200 Gold Pieces weight. Thus, a level 10 is able to move a weight equal to 2,000 Gold Pieces. Duration: 6 turns. Range: 120'.",
    ],
  },
  "mu:teleport": {
    page: "38",
    title: "Teleport",
    blocks: [
      "Instantaneous transportation from place to place, regardless of the distance involved, provided the user knows where he is going (the topography of the arrival area). Without certain knowledge of the destination teleportation is 75% uncertain, so a score of less than 75% of the percentile dice results in death. If the user is aware of the general topography of his destination, but has not carefully studied it, there is an uncertainty factor of 10% low and 10% high. A low score (1-10%) means death if solid material is contacted. A high score (91-100%) indicates a fall of from 10 to 100 feet, also possibly resulting in death. If a careful study of the destination has been previously made, then the Magic-User has only a 1% chance of teleporting low and a 4% chance of coming in high (10-40 feet).",
    ],
  },
  "mu:transform-rock-to-mud": {
    page: "38",
    title: "Transform Rock to Mud",
    blocks: [
      "The spell takes effect in one turn, turning earth, sand, and of course, rock to mud. The area affected is up to 30 square feet. Creatures moving into the mud will become mired, possibly sinking if heavy enough or losing 90% of movement otherwise unless able to fly or levitate. The spell can only be countered by reversing the incantation (requiring a Transmute Rock to Mud spell) or by normal process of evaporation (3-18 days as determined by rolling three six-sided dice). Range: 120'.",
    ],
  },
  "mu:wall-of-iron": {
    page: "38",
    title: "Wall of Iron",
    blocks: [
      "Like a Wall of Stone, but the thickness of the wall is three feet and its maximum area 5 square feet. Duration: 12 turns. Range: 60'.",
    ],
  },
  "mu:wall-of-stone": {
    page: "38",
    title: "Wall of Stone",
    blocks: [
      "The creation of a stone wall two feet thick with a maximum length and height equalling 10 square inches. The wall will last until dispelled, broken down or battered through as a usual stone wall. Range: 60'.",
    ],
  },
  "mu:anti-magic-shell": {
    page: "38",
    title: "Anti-Magic Shell",
    blocks: [
      "A field which surrounds the Magic-User and makes him totally impervious to all spells. It also prevents any spells from being sent through the shell by the Magic-User who conjured it. Duration: 12 turns.",
    ],
  },
  "mu:control-weather": {
    page: "38",
    title: "Control Weather",
    blocks: [
      "The magic-User can perform any one of the following weather control operations with this spell: Rain, Stop Rain, Cold Wave, Heat Wave, Tornado, Stop Tornado, Deep Clouds, Clear Sky.",
    ],
  },
  "mu:death-spell": {
    page: "38",
    title: "Death Spell",
    blocks: [
      "An incantation which kills from 2-16 creatures with fewer than seven hit dice. The creatures must be within an area of 60' x 60' to come under the spell. Range: 240'.",
    ],
  },
  "mu:disintegrate": {
    page: "38",
    title: "Disintegrate",
    blocks: [
      "This spell will cause material of any kind - other than that of a magical nature - to Disintegrate. It will blast a tree, dragon (if it fails to make its saving throw against magic), wall section, or whatever. Range: 60'.",
    ],
  },
  "mu:geas": {
    page: "39",
    title: "Geas",
    blocks: [
      "A spell which forces the recipient to perform some task (as desired by the magic-User casting the Geas). Any attempt to deviate from the performance of the task will result in weakness, and ignoring the Geas entirely brings death. The referee must carefully adjudicate the casting and subsequent performance of the geased individual when this spell is used. Duration: Until the task is completed. Range: 30'.",
    ],
  },
  "mu:invisible-stalker": {
    page: "39",
    title: "Invisible Stalker",
    blocks: [
      "The conjuration of an extra-dimensional monster which can be controlled with merely a word from the Magic-User who conjured him. The Invisible Stalker will continue on its mission until it is accomplished, regardless of time or distance. They cannot be dispelled once conjured, except through attack. Details of the Invisible Stalker itself can be found in MONSTERS & TREASURE.",
    ],
  },
  "mu:lower-water": {
    page: "39",
    title: "Lower Water",
    blocks: [
      "Utterance of this spell causes the water level in a river or similar body of liquid to drop 50% of its depth for ten turns. The maximum surface area to be affected is 10,000 square feet. Range: 240'.",
    ],
  },
  "mu:move-earth": {
    page: "39",
    title: "Move Earth",
    blocks: [
      "When above ground the Magic-User may utilize this spell to move prominences such as hills or ridges. The spell takes one turn to go into effect. The terrain affected will move at the rate of 60' per turn. Duration: 6 turns. Range: 240'.",
    ],
  },
  "mu:part-water": {
    page: "39",
    title: "Part Water",
    blocks: [
      "A spell which will part water up to 10' deep for a maximum of six turns. Range: 120'.",
    ],
  },
  "mu:projected-image": {
    page: "39",
    title: "Projected Image",
    blocks: [
      "By means of this spell the Magic-User projects an image of himself up to 240' away, and all spells and the like used thereafter appear to originate from the Projected Image. Duration: 6 turns. Range: 240'.",
    ],
  },
  "mu:reincarnate": {
    page: "39",
    title: "Reincarnate",
    blocks: [
      "A spell to bring a dead character back to life in some other form. The form in which the character is Reincarnated is dependent upon his former alignment (Law, Neutrality, or Chaos). Use a random determination on the Character Alignment table, and whatever the result is, the reincarnated character is that creature and must play as it. If he comes back as a man, determine which class, and roll a six-sided die to determine which level in that class, and similarly check level for reincarnation as an elf or dwarf.",
    ],
  },
  "mu:stone-to-flesh": {
    page: "39",
    title: "Stone to Flesh",
    blocks: [
      'This spell turns stone to flesh, and it is reversable, so as to turn flesh to stone. It is particularly useful in reviving characters who have been "stoned" by some monster. It is permanent unless a reversed spell is used. Range: 120".',
    ],
  },
  "cl:cure-light-wounds": {
    page: "40",
    title: "Cure Light Wounds",
    blocks: [
      'During the course of one full turn this spell will remove hits from a wounded character (including elves, dwarves, etc.). A die is rolled, one pip added, and the resultant total subtracted from the hits points the character has taken. Thus from 2-7 hit points of damage can be removed. Chaotic clerics will cast this spell within a round and have a reverse effect of causing 2-7 hit points of damage to a target within melee range. Under most circumstances this spell may not be utilized during combat as the time required to perform the necessary ritual is "one full turn."',
    ],
  },
  "cl:detect-chaos": {
    page: "40",
    title: "Detect Chaos",
    blocks: [
      'A spell to detect objects, intentions, and creatures aligned with "Chaos." Note that poison, for example, is neither lawful nor chaotic. The spell may be cast in reverse allowing detection of the forces of "Law." Duration: 6 turns. Range: 120\'.',
    ],
  },
  "cl:detect-magic": {
    page: "40",
    title: "Detect Magic",
    blocks: [
      'A spell to determine if there has been some enchantment laid on a person, place or thing. It has limited range and short duration. It is useful, for example, to discover if some item is magical, a door has been "held" or "wizard locked", etc. This spell will not reveal persons or objects that are magically invisible.',
    ],
  },
  "cl:light": {
    page: "40",
    title: "Light",
    blocks: [
      "The light summoned by this spell is equivalent to torch light; the spell casts light in a circle 30' in diameter, not equal to full daylight. It lasts for a number of turns equal to 12 + the number of levels o the user; thus, a 7th level Cleric would cast the spell for 19 turns. The spell may be centered upon an object (e.g. a stone, a statue, a sword, etc.), causing the item to glow. If cast upon the eyes of a person or creature, the target must make a saving throw versus magic or suffer partial blindness (-2 to all rolls) for the duration of the spell. Priests of Chaos will employ a reversed version of the spell which dispels light and causes darkness. Note, however, that since the light would normally be equivalent to that of torchlight the darkness caused by reversing the spell will not be total.",
    ],
  },
  "cl:protection-from-chaos": {
    page: "40",
    title: "Protection from Chaos",
    blocks: [
      'This spell hedges the conjurer round with a magic circle to keep out attacks from enchanted monsters. It also serves as an "armor" from various attacks and opponents aligned with "Chaos," adding a +1 to all saving throws and taking a -1 from hit dice of evil opponents. (Note that this spell is not cumulative in effects with magic armor and rings, although it will continue to keep out enchanted monsters.) The spell blocks all attack forms initiated by enchanted creatures, including melee, missile attacks, spell-like powers, and mind attacks. Beings that are conjured, created, gated, or summoned are considered enchanted for purposes of this spell. The spell may be cast in reverse, thus providing protection from "Law." Duration: 12 turns.',
    ],
  },
  "cl:purify-food-and-drink": {
    page: "40",
    title: "Purify Food and Drink",
    blocks: [
      "This spell will make spoiled or poisoned food and water usable. Priests of Chaos will employ a reversed version of the spell which spoils or poisons food an water. The quantity subject to a single spell is approximately that which would serve a dozen people.",
    ],
  },
  "cl:bless": {
    page: "41",
    title: "Bless",
    blocks: [
      "During any turn the prospective recipients of a Bless spell are not in combat the Cleric may give them this benison. A blessing raises morale by +1 and also adds +1 to attack dice. Priests of Chaos will employ a reversed version of the spell which causes enemies suffer -1 to morale and -1 to attack dice. The spell lasts six turns.",
    ],
  },
  "cl:find-traps": {
    page: "41",
    title: "Find Traps",
    blocks: [
      "By means of this spell the Cleric will locate any mechanical or magical traps within a radius of 30'. The spell lasts 2 turns.",
    ],
  },
  "cl:hold-person": {
    page: "41",
    title: "Hold Person",
    blocks: [
      "A spell similar to a Charm Person but which is of both limited duration and greater effect. It will effect from 1-4 persons. If it is cast at only a single person it has the effect of reducing the target's saving throw against magic by -2. Held persons immediately enter a trance-like state and remain stationary until some instruction is given by the caster, which they will carry out in a automaton-like manner. Any command will be obeyed, unless the order is obvious self-destruction; in which case another saving throw at +4 is allowed. If this roll fails the instruction will be carried out regardless, even if the victim is ordered to fall upon his own sword. Duration: 9 turns + level of the caster. Range: 180'.",
    ],
  },
  "cl:resist-fire": {
    page: "41",
    title: "Resist Fire",
    blocks: [
      "Immunity to fire and intense heat is conveyed for 1 round per level of the cleric.",
    ],
  },
  "cl:silence-15-radius": {
    page: "41",
    title: "Silence 15' Radius",
    blocks: [
      "This spell will make a 30' diameter area totally silent. Conversation and spells in this area will be prevented for the duration of the spell. This spell does not prevent a person within the area from hearing noises made outside the area. If cast on a person, the victim must save vs. Spells or the spell effect will move with him! If the saving throw is successful, the spell will remain in the area in which it was cast, and the victim may move out of the area. Range: 180', Duration: 12 turns.",
    ],
  },
  "cl:speak-with-animals": {
    page: "41",
    title: "Speak with Animals",
    blocks: [
      "This spell allows the Cleric to speak with any form of animal life, understanding what they say in reply. There is a possibility that the animal(s) spoken with will perform services for the Cleric, and they will never attack the party the Cleric is with. (The manner of handling the probabilities of action by animals is discussed in MONSTERS & TREASURE). Duration: 6 turns. Range: 30'.",
    ],
  },
  "cl:continual-light": {
    page: "41",
    title: "Continual Light",
    blocks: [
      'This spell creates a light wherever the caster desires. It sheds a circle of illumination that extends 60 feet from the target. Otherwise, this spell has the same effects and limitations as the clerical spell, light, but will continue until dispelled by the caster (or by a dispel magic spell). Range: 120\'. Continual light, when cast by a cleric, is the only version of the various light spells capable of producing brightness equal to full daylight. Priests of Chaos will employ the reversed version of this spell "continual dark," which will create complete darkness. If the referee allows this spell to be cast upon the eyes or visual organs of a creature, it will cause blindness (i.e. -4 to attack dice, saving throws, etc.). The interpretation of whether this light acts as sunlight upon vampires or other creatures who receive penalties in full daylight is up to the referee; however a common ruling is that the light will not slay vampires or other creatures harmed by light, but it will act as daylight for creatures such as goblins who receive penalties from being exposed to the sun.',
    ],
  },
  "cl:cure-disease": {
    page: "42",
    title: "Cure Disease",
    blocks: [
      "A spell which cures any form of disease. The spell is the only method to rid a character of a disease from a curse, for example. Priests of Chaos will employ the reverse of this spell, and cause a disease upon a target within melee range.",
    ],
  },
  "cl:locate-object": {
    page: "42",
    title: "Locate Object",
    blocks: [
      "In order for this spell to be effective it must be cast with certain knowledge of what is to be located. Thus, the exact nature, dimensions, coloring, etc. of some magical item would have to be known in order for the spell to work. Well known objects such as a flight of stairs leading upwards can be detected with this spell however. The spell gives the user the direction of the object desired but not the distance. The desired object must be within range. Range: 90' + 10'/level of the Cleric employing the spell, i.e. a level 10 has a 190' range.",
    ],
  },
  "cl:remove-curse": {
    page: "42",
    title: "Remove Curse",
    blocks: [
      'A spell to remove any one curse or evil sending. Note that using this spell on a "cursed sword", for example, would make the weapon an ordinary sword, not some form of enchanted blade. Range: Adjacent to the object.',
    ],
  },
  "cl:speak-with-the-dead": {
    page: "42",
    title: "Speak with the Dead",
    blocks: [
      "A spell which allows the user to converse with a dead body, the Cleric being able to ask three questions. Note that the length of time the creature has been dead will be a consideration. Up to 7th level Clerics can only converse with recent dead (within 1-4 days); up to 14th level Clerics can converse with creatures dead 1-4 months); above 20th level Clerics have no limitations as to time. (The referee will answer the three questions asked in any reasonable form he desires, riddles being recommended!).",
    ],
  },
  "cl:striking": {
    page: "42",
    title: "Striking",
    blocks: [
      'Any weapon will become magicked for 1 round per level of the cleric, gaining a +1 bonus to combat "to hit" rolls and delivering an extra 1-6 hit points of damage.',
    ],
  },
  "cl:cure-serious-wounds": {
    page: "42",
    title: "Cure Serious Wounds",
    blocks: [
      "This spell is like a Light Wound spell, but the effects are double, so two dice are rolled and one pip is added to each die. Therefore, from 4 to 14 hit points will be removed by this spell. Chaotic Priests will employ the reverse of this spell, and cause 4 to 14 hit points of damage to a target in melee range in a single round.",
    ],
  },
  "cl:neutralize-poison": {
    page: "42",
    title: "Neutralize Poison",
    blocks: [
      "A spell to counter the harmful effects of poison. Note that it will not aid a character killed by poison, however. It will affect only one object. The duration of this spell is permanent, but poisonous creatures, such as snakes, may generate new poison. A character affected by a slow acting poison may be cured as long as this spell is fully cast upon him before he succumbs to the poison and dies.",
    ],
  },
  "cl:protection-chaos-10-r": {
    page: "42",
    title: "Protection from Chaos, 10' radius",
    blocks: [
      "A Protection from Chaos spell which extends to include a circle around the Cleric and also lasts for 12 turns. May also be reversed at Cleric's discretion.",
    ],
  },
  "cl:speak-with-plants": {
    page: "42",
    title: "Speak with Plants",
    blocks: [
      "This spell allows the Cleric to speak with all forms of plant life, understanding what they say in reply. Plants so spoken will obey commands, of the Cleric, such as part to allow a passage and so on. This spell does not give the Cleric the power to command trees as Ents do. Duration: 6 turns. Range: 30'.",
    ],
  },
  "cl:sticks-to-snakes": {
    page: "43",
    title: "Sticks to Snakes",
    blocks: [
      "Anytime there are sticks nearby a Cleric can turn them into snakes, with a 50% chance that they will be poisonous. From 2-16 snakes can be conjured (roll two eight-sided dice). He can command these conjured snakes to perform as he orders. Duration: 6 turns. Range 120'.",
    ],
  },
  "cl:tongues": {
    page: "43",
    title: "Tongues",
    blocks: [
      "The cleric may speak and understand unknown languages, including alignment tongues, for 1 turn.",
    ],
  },
  "cl:commune": {
    page: "43",
    title: "Commune",
    blocks: [
      'A spell which puts the Cleric in touch with the powers "above" and asks for help in the form of answers to three questions. Communing is allowed but once each week) maximum; referee\'s option as to making less frequent). Veracity and knowledge should be near total. Once per year a special communing should be allowed wherein the Cleric can ask double the number of questions.',
    ],
  },
  "cl:create-food-and-drink": {
    page: "43",
    title: "Create Food and Drink",
    blocks: [
      "A spell with which the Cleric creates sustenance and drinkable water sufficient for a party of a dozen men and horses for one game day. The quantity doubles for every level above the 8th the Cleric has attained.",
    ],
  },
  "cl:dispel-chaos": {
    page: "43",
    title: "Dispel Chaos",
    blocks: [
      "Similar to a Dispell Magic spell, this allows a Cleric to dispell any chaotic sending or spell within a 30' radius. The precise definition of this phrase is left to the referee, but generally it is thought to include any spell or magical effect produced by an agent of Chaos, as well as summoned, gated, or magically created creatures of chaotic alignment, including demon-types. Demons and summoned monsters will be banished by this spell back to their home planet or other place of origin. Extremely powerful demons and the like are entitled to a saving throw in opposition to the effects of the spell. It functions immediately. Duration: 1 turn. Chaotic Clerics will perform the reverse of this spell, dispelling Lawful sendings or spells within a 30' radius.",
    ],
  },
  "cl:insect-plague": {
    page: "43",
    title: "Insect Plague",
    blocks: [
      "By means of this spell the Cleric calls to him a vast cloud of insects and sends them where he will, within the spell range. They will obscure vision and drive creatures with less than three hit dice off in rout. The dimensions of the Insect Plague are 360' square feet. Duration: 1 game day. Range: 480'. (Note: This spell is effective only above ground.)",
    ],
  },
  "cl:quest": {
    page: "43",
    title: "Quest",
    blocks: [
      "This is similar to the Geas, except that the character sent upon a Quest by the Cleric is not killed by failure to carry out the service. However, the Cleric may curse him with whatever he desires for failure, and the referee should decide if such a curse will take effect if the character ignores the Quest, basing the effectiveness of the curse on the phrasing of it and the alignment and actions of the character so cursed.",
    ],
  },
  "cl:raise-dead": {
    page: "44",
    title: "Raise Dead",
    blocks: [
      'The Cleric simply points his finger, utters the incantation, and the dead person is raised. This spell works with men, elves, and dwarves only. For each level the Cleric has progressed beyond the 8th, the time limit for resurrection extends another four days. Thus, an 8th level Cleric can raise a body dead up to four days, a 9th level Cleric can raise a body dead up to eight days, and so on. Characters with a constitution score of 6 or lower are unable to be resurrected by this spell. A raised character who is able to "survive adversity" in accordance with his constitution score (See MEN & MAGIC) may ignore the required recovery time and continue adventuring immediately. Those of average constitution (below 13) who fail a percentile roll based on their "survive adversity" percentage must spend the required 2 weeks (or 2 game sessions; whichever is longer in actual time) recovering. Chaotic clerics will cast "The Finger of Death" instead of raising the dead; this spell creates a "death ray" which will kill any creature unless a saving throw is made (where applicable). Range: 120\'. (A lawful cleric may use this spell in a life-or-death situation, but misuse will immediately turn him chaotic.)',
    ],
  },
  "cl:true-seeing": {
    page: "44",
    title: "True Seeing",
    blocks: [
      "By means of this spell, the cleric will see all things as they truly are. This includes secret doors and passageways, hidden traps, invisible objects, disguised persons, etc. The duration of the spell is one round per experience level.",
    ],
  },
  "mu:shield": {
    page: "45",
    title: "Shield",
    blocks: [
      "By means of this spell the user imposes a self-moving magical barrier between himself and his enemies. It provides the equivalent of class 2 armor vs. missiles and class 4 armor vs. other attacks. Duration: 2 turns.",
    ],
  },
  "mu:ventriloquism": {
    page: "45",
    title: "Ventriliquism",
    blocks: [
      "As the name implies, this spell allows the user to make the sound of his voice issue from someplace else, including such places as a statue, animal, etc. Range: 60'. Duration: 2 turns.",
    ],
  },
  "mu:darkness-5-r": {
    page: "45",
    title: "Darkness, 5' Radius",
    blocks: [
      "A spell which causes total darkness within the indicated area making even infravision useless. It can be countered by either a Dispell magic or a Light spell. Duration: 6 turns. Range 120'.",
    ],
  },
  "mu:strength": {
    page: "45",
    title: "Strength",
    blocks: [
      "This spell increases a fighter's strength by from 2-8 points (roll dice after spell is cast). It will also increase a cleric's strength by from 1-6 points and a thief's by from 1-4. When a fighter's strength reaches 18 or higher due to this spell an additional determination of strength is to be made as already specified for strength of 18. Duration: 8 game hours.",
    ],
  },
  "mu:magic-mouth": {
    page: "45",
    title: "Magic Mouth",
    blocks: [
      "A spell which resembles ventriliquism in that the sound issues from a chosen object, but there are differences. A mouth appears, or the mouth of the object moves in accordance with what is being said. The Magic Mouth can be ordered to speak upon certain conditions, i.e. if anyone comes within 10' of it, if a neutral person comes within 10', if Flubbit the Wizard comes within 10', and so on. The spell lasts until the message is given. The message cannot exceed twenty-five words.",
    ],
  },
  "mu:pyrotechnics": {
    page: "45",
    title: "Pyrotechnics",
    blocks: [
      "A multi-purpose spell which requires some form of fire (torch, brazier, bonfire, etc.) to make it work. When employing this spell the Magic-User can create either a great display of flashing, fiery lights and colors which resemble fireworks; or he can cause a great amount of smoke which will cover an area of not less than 20 cubic feet. The overall effects of this spell depend on the size of the fire used to cause them, and when the spell is used the fire-source is extinguished. Duration: 6 turns. Range: 240'.",
    ],
  },
  "mu:explosive-runes": {
    page: "45",
    title: "Explosive Runes",
    blocks: [
      "These runes when placed upon a parchment (book, scroll, map, etc.) safeguard it from unauthorized reading. If the reader is not the person who placed the runes upon the parchment they explode, destroying the parchment, and deal 4-24 points of damage to the reader (no savings thrown). The runes may be removed by the magic-user when he desires, and a magic-user of two or more levels above the one who placed the runes may attempt to remove them (50% chance of detecting them, 75% chance of successfully removing them).",
    ],
  },
  "mu:rope-trick": {
    page: "46",
    title: "Rope Trick",
    blocks: [
      "This spell enables the user to cause a length of rope (6' to 24') to stand upright by itself, and when he (and up to three others) climbs to its summit, disappears into another dimension. The rope is simply tossed into the air and climbed. If undisturbed the rope remains in place for the duration of the spell, but it can be removed, and if it is the persons coming back from the other dimension will fall the distance they climbed to the top of the rope. Duration: 6 turns plus the level of the magic-user employing it.",
    ],
  },
  "mu:suggestion": {
    page: "46",
    title: "Suggestion",
    blocks: [
      "A spell which works on the principle of hypnosis. If the creature which it is thrown at fails to make its saving throw vs. magic it will carry out the suggestion, immediately or deferred according to the wish of the magic-user. Self-destruction is 99% unlikely, but carefully worded suggestions can, at the referee's option, alter this probability. Suggestions must be simple and relatively short, i.e. a sentence or two. Duration: 1 game week.",
    ],
  },
  "mu:monster-summoning-i": {
    page: "46",
    title: "Monster Summoning I",
    blocks: [
      "By employing this spell the magic-user calls to his aid a monster appearing on the MONSTER LEVEL TABLES, level 1, i.e. kobolds, goblins, skeletons, etc. If a relatively small monster is indicated by the die roll the referee will determine how many appear by rolling a six-sided die; otherwise from 1-3 appear. The monster or monsters so summoned will faithfully serve the magic-user until they depart when the spell ceases to function or until they are killed. Delay: 1 round. Duration: 6 rounds. Range: 10'.",
    ],
  },
  "mu:ice-storm": {
    page: "46",
    title: "Ice Storm",
    blocks: [
      "When cast this spell creates a cubic storm area of 30' per side. Great hailstones descend causing 3-30 points of damage to those within its confines (saving throws are not possible). Duration: 1 turn. Range: 120'.",
    ],
  },
  "mu:fear": {
    page: "46",
    title: "Fear",
    blocks: [
      "This spell operates as if the user were employing a Fear Wand. All those not saving vs. fear react as follows: They immediately attempt to flee, or get as far away from the user as possible, with a 50% chance that they will drop any weapons they had in hand when struck by the Fear spell. Duration: 6 turns (movement or melee as applicable). Range: 240'.",
    ],
  },
  "mu:monster-summoning-ii": {
    page: "46",
    title: "Monster Summoning II",
    blocks: [
      "This spell is identical to Monster Summoning I except that either 1 or 2 2nd Level monsters will appear.",
    ],
  },
  "mu:extension-i": {
    page: "46",
    title: "Extension I",
    blocks: [
      "A spell to increase the Duration of 1st through 3rd level spells by 50%. Range: as spell to be extended.",
    ],
  },
  "mu:monster-summoning-iii": {
    page: "46",
    title: "Monster Summoning III",
    blocks: [
      "Same as Monster Summoning II except that 1 or 2 3rd Level monsters appear.",
    ],
  },
  "mu:extension-ii": {
    page: "46",
    title: "Extension II",
    blocks: ["Same as Extension I except it also applies to 4th level spells."],
  },
  "mu:legend-lore": {
    page: "47",
    title: "Legend Lore",
    blocks: [
      "By means of this spell the magic-user seeks to gain knowledge of some legendary item, place or person. (It is necessary for the referee to decide if the sought-after thing is in fact legendary in the scope of his campaign.) Such a spell requires great conjuration, so the time necessary can range from days to weeks (roll percentile dice, 01 = 1 day - 00 = 100 days). Often times the information gained through the spell will come in the form of a riddle or a poem.",
    ],
  },
  "mu:repulsion": {
    page: "47",
    title: "Repulsion",
    blocks: [
      "A spell which enables the user to cause objects or entities to move in a course opposite from their intended course towards him. Duration: 6 turns. Range: 120'.",
    ],
  },
  "mu:monster-summoning-iv": {
    page: "47",
    title: "Monster Summoning IV",
    blocks: [
      "Same as Monster Summoning III except that but a single monster of the 4th Level appears.",
    ],
  },
  "mu:delayed-blast-fireball": {
    page: "47",
    title: "Delayed Blast Fire Ball",
    blocks: [
      "As the name implies, this spell is a Fire Ball which can be thrown and timed with regard to its blast. In all respects it acts as a normal Fire Ball, but the blast can be delayed up to 10 rounds (or 1 turn).",
    ],
  },
  "mu:reverse-gravity": {
    page: "47",
    title: "Reverse Gravity",
    blocks: [
      "This spell effects a cubic area of 30', causing gravity within that area to reverse itself. Those within the area fall upwards with the force of a normal fall. (Note the consequences when the spell is negated.) Duration: 1 round. Range 90'.",
    ],
  },
  "mu:limited-wish": {
    page: "47",
    title: "Limited Wish",
    blocks: [
      "A spell which alters reality past, present, or future, but only within limited bounds. It cannot create or bring any form of treasure, for example, and only a portion of a wish might actually occur. (Referee should see MONSTERS & TREASURE, page 33, Three Wishes.)",
    ],
  },
  "mu:power-word-stun": {
    page: "47",
    title: "Power Word-Stun",
    blocks: [
      "When this word is spoken at any creature it will stun it for from 2-12 turns if the creature has up to 35 hit points. If the creature has between 36 and 70 hit points the stun lasts between 1-6 turns. It has no effect on creatures over 70 hit points. Range: 120'.",
    ],
  },
  "mu:phase-door": {
    page: "47",
    title: "Phase Door",
    blocks: [
      "A spell which causes an invisible door to open for the caster. This door is exactly similar to a Passwall except that it is invisible and only the magic-user who cast the spell can use the door. It lasts for seven uses and then vanishes. It may be dispelled with Dispell Magic only if such spells are cast by a combined level of magic which is not less than twice the level of the caster of the Phase Door. Range: 10'.",
    ],
  },
  "mu:charm-plants": {
    page: "47",
    title: "Charm Plants",
    blocks: [
      "This spell charms the equivalent of: 1 large oak, 6 medium sized bushes, 12 small shrubs, or 24 little plants. These charmed plants will do anything the caster demands as long as it is within their ability to comply. For example, combined with several magic Mouth spells, the plants could act as a warning system. Duration: until dispelled. Range: 120'.",
    ],
  },
  "mu:mass-invisibility": {
    page: "47",
    title: "Mass Invisibility",
    blocks: [
      "This spell is similar to Invisibility except that it affects as many as 6 dragon-sized objects or from 100-300 men and horses. Duration: until dispelled. Range: 240'.",
    ],
  },
  "mu:simulacrum": {
    page: "48",
    title: "Simulacrum",
    blocks: [
      "A spell which creates the duplicate (form only) of any person the Magic-User desires to duplicate. In order to make a complete Simulacrum several other spells are necessary. If snow is not available the user must cause an Ice Storm from which to fashion the form. When the form is completed he must then use a spell to Animate it. Finally, a Limited Wish must be used to give the form a personality and knowledge similar to the real person which it imitates. In no event will the Simulacrum have the full-abilities (knowledge, level, etc.) of what it imitates, but it will range from 30% to 60% of them. It is possible to detect a Simulacrum with a Detect Magic spell, close association, and so forth. If the real person confronts the Simulacrum the real person will be easily identifiable. If, however the real person is dead the Simulacrum will slowly gain the abilities of the former person (1%/week) until it reaches 90% similarity in all respects; beyond this it cannot go. At all times it remains the thing of its creator, and whatever its creator tells it to do it will comply.",
    ],
  },
  "mu:monster-summoning-v": {
    page: "48",
    title: "Monster Summoning V",
    blocks: [
      "Same as Monster Summoning IV except with regard to a 5th Level monster appearing.",
    ],
  },
  "mu:extension-iii": {
    page: "48",
    title: "Extension III",
    blocks: [
      "Same as Extension II except that it applies to 5th level spells and increases Duration 100%.",
    ],
  },
  "mu:mass-charm": {
    page: "48",
    title: "Mass Charm",
    blocks: [
      "A Charm (Person or Monster) which affects up to 30 levels, i.e. 30 level 1 creatures, 15 level 2 creatures, 10 level 3 creatures, and so on in any combination which is less than or equal to 30 levels. Saving throws are applicable, but the power of the spell causes the chance of saving to be -2. Range: 120'.",
    ],
  },
  "mu:clone": {
    page: "48",
    title: "Clone",
    blocks: [
      "The process by which a small piece of living flesh was taken and from it is grown an exact duplicate of the person from whom the flesh was taken. The duplicate, or clone, produced is exactly as the person whom it duplicates at the time the flesh was taken, i.e. 8th level, 9th level, or whatever, and it knows only that the original person knew at that time. If a clone is created while the person from whom it was grown is still in existance the clone with either attempt to do away with the original in order to assert its reality or both the original and the clone will become insane. The major usefulness of this spell is that it allows a clone to be made if the originator is destroyed, providing the flesh and spell, along with proper instructions, are left behind.",
    ],
  },
  "mu:power-word-blind": {
    page: "48",
    title: "Power Word-Blind",
    blocks: [
      "A spell like the Stun except that its full-effects work up to 40 hit points, and it does not affect creatures with over 80 hit points. Also , the effect lasts either from 2-8 days or from 1-4 days. Blind creatures receive -4 to their hit rolls, saving throws, etc.",
    ],
  },
  "mu:symbol": {
    page: "49",
    title: "Symbol",
    blocks: [
      "An inscribed rune which if passed over, touched, or read by a creature of a different alignment from (or of hostile intent to) the inscriber the Symbol will take effect. The various runes and their powers are:",
      {
        head: ["Symbol of", "Effect"],
        rows: [
          ["Fear", "Unlimited-as Fear spell"],
          ["Discord", "Unlimited-disharmony among all who pass"],
          ["Sleep", "Unlimited-a double strength Sleep spell"],
          ["Stunning", "150 level points as Power Word Stun"],
          [
            "Insanity",
            "100 level points become insane and may be restored only by a Remove Curse",
          ],
          ["Death", "75 level points are killed"],
        ],
      },
    ],
  },
  "mu:permanent-spell": {
    page: "49",
    title: "Permanent Spell",
    blocks: [
      "By means of this spell certain other spells can be caused to function permanently rather than for a limited duration, i.e. Detect magic. Read magic, Levitate. Detect Evil, etc. It is of the utmost importance that the referee place strict limits on which spells may be made permanent as well as how many may be permanently placed on a creature or object. It is recommended that permanence be limited to once per object and twice per creature, so a magic-user may cast one which affects his head (Read Magic for example) and one which affects his body (Haste or Fly or Water Breathing are examples). A Permanent Spell placed on a Wish would make the wish repeat itself endlessly once it was uttered, so don't try to bend things! Dispell Magic which are at least twice the level of the caster of the Permanent Spell will negate it, so three Warlocks could negate the spell of a 12th level Wizard (assuming he read it from a scroll, as he could not otherwise use such a spell).",
    ],
  },
  "mu:mind-blank": {
    page: "49",
    title: "Mind Blank",
    blocks: [
      "By casting this spell on any person the magic-user prevents any form of detection by ESP. Clairvoyance. Clairaudience. Crystal Ball gazing (including any other form of skrying) Wishing Commune, or Contact Higher Plane. Duration: 1 game day. Range: 10'.",
    ],
  },
  "mu:polymorph-any-object": {
    page: "49",
    title: "Polymorph Any Object",
    blocks: [
      "This spell allows the polymorphing of any object to any other shape, but its duration will be in direct relationship to the similarity of the object polymorphed to what it has been altered to become. Thus, there are three major classes-animal, vegetable, and mineral-and various similar forms-man-like, rock-like, many limbed, and so on-as well as similarities in relationships-bird is to feather, tree is to leaf, drop of water is to puddle, flame is to fire ball, etc. It is possible to change a wall of stone to sand, a mighty tree into a sapling, a feather into a bird, or an ape into a man; and such changes will be lasting. The farther from the above guidelines the polymorph becomes the less likely is its permanency: (It is the function of the referee to decide what limits to place on the use of this spell.) Size relationship, and intelligence relationship, class relationship, form similarity, and basic relationship affect the spell's duration; and a piece of rock changed to a man will last but a few turns. Polymorphed objects will emanate an aura of magic. Basic duration: until dispel). Range: 240'.",
    ],
  },
  "mu:monster-summoning-vi": {
    page: "49",
    title: "Monster Summoning VI",
    blocks: [
      "Same as Monster Summoning V except with regard to a 6th level monster appearing.",
    ],
  },
  "mu:meteor-swarm": {
    page: "50",
    title: "Meteor Swarm",
    blocks: [
      "A blast of four Fire Balls (Jim!), thrown in whatever pattern the caster desires, each of 10-60 points of damage-or eight Fire Balls (Jim!) of one-half normal diameter and 5-30 points damage may likewise be thrown. Range: 240'.",
    ],
  },
  "mu:shape-change": {
    page: "50",
    title: "Shape Change",
    blocks: [
      "A spell used by a magic-user upon himself which has the effect of a Polymorph Others spell, i.e. the user may wish to become a golden dragon and will have the latter's abilities if he chooses to so change his shape to become. Furthermore, it may be altered at will-a magic-user changes to a roc and flies off; he changes in flight to a huge red dragon in order to attack an army beneath, is pursued by magic-users so changes to a stone and plummets into a lake wherein he alters shape and becomes a fish. Duration: 10 to 15 rounds, plus a number of rounds equal to the level of the magic-user.",
    ],
  },
  "mu:time-stop": {
    page: "50",
    title: "Time Stop",
    blocks: [
      'This spell "freezes" time in a 30\' cubic area surrounding the magic-user. The user may move freely, but any other creatures within the area, or which subsequently enter it, will be stopped in time with regard to the magic-user. The magic-user casting the spell should not be aware of how long the spell will last. Duration: 2-5 rounds.',
    ],
  },
  "mu:power-word-kill": {
    page: "50",
    title: "Power Word-Kill",
    blocks: [
      "A spell like the Blind except that is will kill instantaneously any creature up to 50 hit points.",
    ],
  },
  "mu:gate": {
    page: "50",
    title: "Gate",
    blocks: [
      "Employment of this spell opens a cosmic portal and allows an ultra-powerful being (such as Odin, Crom, Set, Cthulhu, the Shining One, a demi-god, or whatever) to come to this plane. It is recommended that the user of this spell have a highly valid reason for summoning such aid. The name of the being desired must be called when the spell is cast. There is a 95% chance that the called being will come, 5% chance for some other being coming instead. There is also a 5% chance that whatever shows up will simply return immediately after observing the situation.",
    ],
  },
  "mu:wish": {
    page: "50",
    title: "Wish",
    blocks: [
      "The same spell as found in a Ring of Wishes (Referee should refer to MONSTERS & TREASURE, page 33). Using a Wish spell, however, requires so great a conjuration that the user will be unable to do anything further magically for from 2-8 days.",
    ],
  },
  "mu:astral-spell": {
    page: "50",
    title: "Astral Spell",
    blocks: [
      "A spell which allows the user to send his astral form, undetectable to all but others on the astral plane, from his body to other places. Note that a Power Word Blind would not prevent this spell and would not blind the astral form. The magic-user may employ spells while in his astral body, but there is a 5% chance per spell level that the spell will fail. In failing the spell there is also a 2% chance per spell level that he will then be forced to return to his body. Example: An 18th level Wizard in astral form attempts to cast a 6th level spell. There is a 30% chance that the spell will fail, and if it does fail there is a 12% chance that he will have to return to his body. If while the magic-user has left his body and is in the astral plane his body is moved beyond the spell range or destroyed the magic-user's astral form is immediately sent to jibber and shiek on the floor of the lowest hell. Duration: Subterranean-12 turns; Outdoors-8 game hours. Range: Subterranean-240'; Outdoors-100 miles/level from 18th upwards. Movement of Astral Body: Subterranean-120'/turn; Outdoors-100 miles per game hour/level from 18th upwards.",
    ],
  },
  "mu:maze": {
    page: "51",
    title: "Maze",
    blocks: [
      'The use of this spell puts its victim in an extra-dimensional maze for from 2-8 rounds. After the determined time has elapsed the creature will reappear at the spot where it was "mazed-out." Creatures with intelligence of 12 or better will require on-half the number of rounds to escape (1-4), while those with intelligence under 6 will require from double to triple the amount of time to escape. Range: 60\'.',
    ],
  },
  "mu:prismatic-wall": {
    page: "51",
    title: "Prismatic Wall",
    blocks: [
      "When this spell is invoked a whirling, scintillating globe of multi-colors springs into existence around the magic-user. The sphere is 20' in diameter. Any creature below eight hit dice which looks at the Prismatic Wall will be blinded for from 1-6 turns. The colors of the wall indicate its powers, and they must be destroyed in order to negate the spell:",
      {
        head: ["Color & Order", "To Negate", "Use & Effect of the Color"],
        rows: [
          [
            "Red 1",
            "Ice Storm",
            "prevents magical missiles\ncauses 12 points of damage when passed through",
          ],
          [
            "Orange 2",
            "Lightning",
            "prevents non-magical missiles\ncauses 24 points of damage when passed through",
          ],
          [
            "Yellow 3",
            "Magic Missile",
            "prevents all breath weapons\ncauses 48 points of damage when passed through",
          ],
          [
            "Green 4",
            "Passwall",
            "anti-location/detection\nsave vs. poison when passed through or dead",
          ],
          [
            "Blue 5",
            "Disintegrate",
            "anti-cleric spell shield\nsave vs. stone when passed through or petrified",
          ],
          [
            "Indigo 6",
            "Dispell Magic",
            "general-purpose force field\nsave vs. cold (as wand) when passing through or crystalized, dead, and irrecoverable",
          ],
          [
            "Violet 7",
            "Continual Light",
            "anti-magic shell of unusual type\nsave vs. spell when passed through or permanently insane",
          ],
        ],
      },
      "(Note: Referees may wish to change the order, negating spell, and/or use & effect of the various colors in order to make it more difficult for their players to break through a Prismatic Wall.) The caster of the spell may pass through it without harm. This spell is one which applies itself well to permanency. Duration: 1 game hour.",
    ],
  },
  "mu:monster-summoning-vii": {
    page: "51",
    title: "Monster Summoning VII",
    blocks: [
      "Same as Monster Summoning VI except that a 7th level monster appears. 7th level monsters are found only on referees' special tables-those monsters the ref' loves so well! Some suggested 7th Level monsters are:",
      {
        head: [],
        rows: [
          ["Stone Golems", "Iron Golem", "Lich (20th Level Magic-User)"],
          ["Hell Hounds", "Umber Hulk", "15th Level Thief"],
          ["Displace Beast Pack", "", "Hydra of 10 (Fire-Breathing) Heads"],
        ],
      },
    ],
  },
  "cl:snake-charm": {
    page: "52",
    title: "Snake Charm",
    blocks: [
      "This spell is of variable strength depending on the level of its user. For each level the user has attained one level (1-6 hit points) of snakes may be charmed. Thus, a 6th level Cleric could Snake Charm six normal snakes or a very large one, and at 12th level the Cleric would be exactly twice as effective. Duration: 7-12 rounds or 2-5 turns. Range 60'.",
    ],
  },
  "cl:prayer": {
    page: "52",
    title: "Prayer",
    blocks: [
      "By means of this spell the Cleric lowers the saving throw of his opponents. The prayer affects an area of 20' square. It lowers the saving throws of those within the area by 5% (1 point) plus 5% for every ten levels the Cleric has gained, i.e. an 11th level Cleric lowers the saving throws by 10%, and at 21st level it would jump to 15%. Duration: turn of melee following the spell. Range: 30'.",
    ],
  },
  "cl:animate-objects": {
    page: "52",
    title: "Animate Objects",
    blocks: [
      "A spell by which objects are animated for the purpose of attack/defense. For example, stone statues may be animated, furniture may be animated, and so forth. The heavier the object the slower will be its movement, but the more deadly will be its blows. An animated statue would move 30'/turn, attack only every other melee round, have an armor value of 1, and do double damage (2-16 points), striking as an 8th level creature for purposes of hit determination, assuming the statue was at least man-sized. A chair would do small damage, but it would move rapidly on its four legs; a rug would trip and smother; a tapestry would blind and smother. One large object (approximately twice as big as a man), two man-sized objects, or several small objects can be animated. Duration: 6 turns. Range: 60'.",
    ],
  },
  "cl:find-the-path": {
    page: "52",
    title: "Find the Path",
    blocks: [
      "By means of this spell the fastest and safest way out of a trap, maze, or wilderness can be found. It will, for example allow the user to free himself from a Maze spell in a single round after employing the spell, and if a subsequent Maze was cast at him it would not have any effect. Duration: 6 turns plus the level of the Cleric, or 1 day outdoors.",
    ],
  },
  "cl:blade-barrier": {
    page: "52",
    title: "Blade Barrier",
    blocks: [
      "When uttered this spell creates a barrier up to 30' in diameter, its whirling blades doing from 7-70 points of damage upon anyone or thing which attempts to pass through it. Duration: 12 turns. Range: 60'.",
    ],
  },
  "cl:word-of-recall": {
    page: "52",
    title: "Word of Recall",
    blocks: [
      "Before this spell is used the Cleric must designate the sanctuary to which he will e recalled when the spell is uttered. The Recall acts similarly to a Teleportation spell, but there is no chance of failure, and it takes only the Cleric back, and only to his Sanctuary. Note that the Sanctuary may not be changed at will, but if circumstances force a change it can be allowed.",
    ],
  },
  "cl:speak-with-monsters": {
    page: "52",
    title: "Speak With Monsters",
    blocks: [
      "This spell allows the user to speak with any monster, although whether or not the monster will desire to converse is another matter entirely. Duration: 3-12 questions.",
    ],
  },
  "cl:conjure-animals": {
    page: "53",
    title: "Conjure Animals",
    blocks: [
      "This spell allows the Cleric to conjure 1 large animal (elephant, hippo', rhino', etc.), 3 medium sized animals (lions, tigers, bears, etc.) or six small ones (wolves, wild dogs, lynx, etc.). The animals so brought will obey the Cleric. Duration: 10 rounds. Range: 30'.",
    ],
  },
  "cl:earthquake": {
    page: "53",
    title: "Earthquake",
    blocks: [
      "This spell allows the user to create a tremor of limited proportions. When spoken the spell will tumble a small dwelling (even of sturdy stone construction), a wooden palisade, an earth rampart, a portion of a cliff, or whatever. Cracks and crevasses will appear in the earth, and 1 creature in 6 in the area affected will fall in (dice for all, 6's indicating the fall). Earthquake area 60' x 60' plus 10' additional to both dimensions for every three levels over 17th the Cleric has attained, i.e. at 20th the area is 70' square, at 23rd it is 80' square, etc. Duration: 1 turn.",
    ],
  },
  "cl:aerial-servant": {
    page: "53",
    title: "Aerial Servant",
    blocks: [
      "This spell summons a creature somewhat like an Invisible Stalker, although it is more powerful. The Aerial Servant has but one purpose: to bring to the Cleric any creature or thing the Cleric desires. The Aerial Servant will not fight, but it is very fast and strong, and it will attempt to simply take its object by force and carry it back to the Cleric. It can carry weight up to about 500 pounds. It moves at twice the speed of an Air Elemental. It will surprise on a 1-4. Only an 18 strength will allow any chance of escape-for every percentage point allow a like chance of escape, so an 18/50% has a 50% chance for escape. If frustrated from its purpose the Aerial Servant becomes insane and will return to its sender, attacking and defending as a double-strength Invisible Stalker.",
    ],
  },
  "cl:wind-walk": {
    page: "53",
    title: "Wind Walk",
    blocks: [
      "When uttered this spell causes the Cleric and his immediate surroundings to become insubstantial and cloud-like. In this form the Cleric can travel at great speed (480'/turn) and wherever he wills. He can transport one other person in this fashion, provided that person is in close proximity (touching) to the Cleric. Duration: until dispelled or 1 day maximum.",
    ],
  },
  "cl:holy-word": {
    page: "53",
    title: "Holy Word",
    blocks: [
      "The pronouncement of a Holy Word will affect creatures through the 12th level:",
      "9th-12th level = deafen 1-6 turns",
      "5th-8th level = stun 2-20 turns",
      "Under 5th level = kill",
      "Area affected: 20' radius around the Cleric speaking the word.",
    ],
  },
  "cl:astral-spell": {
    page: "53",
    title: "Astral Spell",
    blocks: [
      "A spell which allows the user to send his astral form, undetectable to all but others on the astral plane, from his body to other places. Note that a Power Word Blind would not prevent this spell and would not blind the astral form. The cleric may employ spells while in his astral body, but there is a 2.5% chance per spell level that the spell will fail. In failing the spell there is also a 1% chance per spell level that he will then be forced to return to his body. Example: An 18th level Cleric in astral form attempts to cast a 6th level spell. There is a 30% 15%chance that the spell will fail, and if it does fail there is a 6% chance that he will have to return to his body. If while the magic-user has left his body and is in the astral plane his body is moved beyond the spell range or destroyed the magic-user's astral form is immediately sent to jibber and shiek on the floor of the lowest hell. Duration: Subterranean-12 turns; Outdoors-8 game hours. Range: Subterranean-240'; Outdoors-100 miles/level from 18th upwards. Movement of Astral Body: Subterranean-120'/turn; Outdoors-100 miles per game hour/level from 18th upwards.",
    ],
  },
  "cl:symbol": {
    page: "54",
    title: "Symbol",
    blocks: [
      "An inscribed rune which if passed over, touched, or read by a creature of a different alignment from (or of hostile intent to) the inscriber the Symbol will take effect. All spells which cause permanent harm to the creature affected are not possible to the Lawful Cleric, while all spells which cause permanent harm to the creature affected are possible to the Chaotic Cleric. The various runes and their powers are:",
      {
        head: ["Symbol of", "Affect"],
        rows: [
          ["Fear", "Unlimited-as Fear spelll"],
          ["Discord", "Unlimited-disharmony among all who pass"],
          ["Sleep", "Unlimited-a double strength Sleep spell"],
          ["Stunning", "150 level points as Power Word Stun"],
          [
            "Insanity (CHAOTIC)",
            "100 level points become insane and may be restored only by a Remove Curse",
          ],
          ["Death (CHAOTIC)", "75 level points are killed"],
        ],
      },
    ],
  },
  "cl:part-water": {
    page: "54",
    title: "Part Water",
    blocks: [
      "A spell which will part water up to 20' deep for a maximum of 12 turns. Range: 240'. For every level the Cleric gains above the 17th he may add 50% of the base limits to the depth and duration, i.e. at 18th level the Cleric could Part water 30' deep for 18 turns, and at 19th level it would be 40' and 24 turns.",
    ],
  },
  "cl:control-weather": {
    page: "54",
    title: "Control Weather",
    blocks: [
      "The Cleric can perform any one of the following weather control operations with this spell: Rain, Stop Rain, Cold Wave, Heat Wave, Tornado, Stop Tornado, Deep Clouds, Clear Sky.",
    ],
  },
  "cl:raise-dead-fully": {
    page: "54",
    title: "Raise Dead Fully",
    blocks: [
      "This spell is simply a raise Dead spell which also restores full strength to the person so raised, and no rest or recuperation is required thereafter. Chaotic Clerics will cast the reverse of this spell, disallowing a saving throw and automatically killing its target unless the object is protected by a device to counter such spells.",
    ],
  },
  "cl:restoration": {
    page: "54",
    title: "Restoration",
    blocks: [
      'When this spell is employed it will restore one full level of energy to any person whom has lost such a level to the "Undead". It will not restore levels of energy lost in other manners, nor will it add levels not lost. Chaotic Priests will cast the reverse of this spell, causing an automatic loss of one energy level. The use of this spell will incapacitate the Cleric for 2-20 days, so non-player character Clerics cannot usually be hired to cast it. Note that its reverse will not cause any incapacitation.',
    ],
  },
} satisfies Record<string, Passage>;

/**
 * Spells whose description is built on another spell's: "Same as", "like",
 * "similar to", "counterpart of". The other spell's text is shown under it.
 */
const REFS: Record<string, string[]> = {
  "mu:read-languages": ["mu:read-magic"],
  "mu:continual-light": ["mu:light"],
  "mu:wizard-lock": ["mu:hold-portal"],
  "mu:clairaudience": ["mu:clairvoyance", "mu:esp"],
  "mu:clairvoyance": ["mu:esp"],
  "mu:haste": ["mu:sleep"],
  "mu:hold-person": ["mu:charm-person"],
  "mu:invisibility-10-radius": ["mu:invisibility"],
  "mu:lightning-bolt": ["mu:fireball"],
  "mu:protection-chaos-10-r": ["mu:protection-from-chaos"],
  "mu:slow": ["mu:sleep"],
  "mu:charm-monster": ["mu:charm-person"],
  "mu:dimension-door": ["mu:teleport"],
  "mu:wall-of-ice": ["mu:wall-of-fire"],
  "mu:hold-monster": ["mu:hold-person"],
  "mu:wall-of-iron": ["mu:wall-of-stone"],
  "mu:magic-mouth": ["mu:ventriloquism"],
  "mu:monster-summoning-ii": ["mu:monster-summoning-i"],
  "mu:extension-ii": ["mu:extension-i"],
  "mu:monster-summoning-iii": ["mu:monster-summoning-ii"],
  "mu:extension-iii": ["mu:extension-ii"],
  "mu:monster-summoning-iv": ["mu:monster-summoning-iii"],
  "mu:delayed-blast-fireball": ["mu:fireball"],
  "mu:phase-door": ["mu:passwall"],
  "mu:mass-invisibility": ["mu:invisibility"],
  "mu:monster-summoning-v": ["mu:monster-summoning-iv"],
  "mu:mass-charm": ["mu:charm-person", "mu:charm-monster"],
  "mu:power-word-blind": ["mu:power-word-stun"],
  "mu:symbol": ["mu:fear", "mu:sleep", "mu:power-word-stun"],
  "mu:monster-summoning-vi": ["mu:monster-summoning-v"],
  "mu:shape-change": ["mu:polymorph-other"],
  "mu:power-word-kill": ["mu:power-word-blind"],
  "mu:monster-summoning-vii": ["mu:monster-summoning-vi"],
  "cl:hold-person": ["mu:charm-person"],
  "cl:continual-light": ["cl:light"],
  "cl:cure-serious-wounds": ["cl:cure-light-wounds"],
  "cl:protection-chaos-10-r": ["cl:protection-from-chaos"],
  "cl:dispel-chaos": ["mu:dispel-magic"],
  "cl:quest": ["mu:geas"],
  "cl:word-of-recall": ["mu:teleport"],
  "cl:symbol": ["mu:fear", "mu:sleep", "mu:power-word-stun"],
  "cl:raise-dead-fully": ["cl:raise-dead"],
};

/** Every spell key that has a description, for tests. */
export const SPELL_TEXT_KEYS = Object.keys(TEXT);

const passage = (key: string): Passage =>
  (TEXT as Record<string, Passage>)[key];

/** A referenced spell's text, titled with its class when that differs from the spell reading it. */
function refPassage(from: Spell, key: string): Passage {
  const p = passage(key);
  const s = spell(key)!;
  return s.cls === from.cls
    ? p
    : {
        ...p,
        title: `${p.title} (${s.cls === "cleric" ? "cleric" : "magic-user"} spell)`,
      };
}

/** The printed text for a spell on the house lists, or null for an unknown key. */
export function spellText(key: string): SpellText | null {
  const s = spell(key);
  const text = s ? passage(key) : undefined;
  if (!s || !text) return null;
  const notes: Passage[] = [];
  if (EXTENDED.has(key)) notes.push(CASTING_TIME);
  if (s.cls === "magic-user" && s.level === 7) notes.push(SEVENTH_LEVEL);
  if (s.greyhawk) notes.push(greyhawkNote(s));
  if (s.chaoticReverse) notes.push(UNDERLINED);
  const rulings: string[] = [];
  if (s.greyhawk) rulings.push("greyhawk-spells");
  if (key === "mu:extension-iii") rulings.push("extension-iii-level");
  return {
    spell: s,
    text,
    notes,
    refs: (REFS[key] ?? []).map((k) => refPassage(s, k)),
    rulings,
  };
}
