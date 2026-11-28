/**
 * Spell descriptions as printed in the campaign books, shown when a player
 * clicks a spell name. Nothing here is paraphrased or filled in.
 *
 * - Men & Magic pp. 23-34 (Explanation of Spells). The vault's scan has no text
 *   layer, so this was typed from the page images and checked word by word
 *   against OCR of the same pages.
 * - Woundwort's Warren p. 23 (casting times) and pp. 25-31 (spell notes),
 *   copied from the PDF's text layer. WW p. 23: "Unless otherwise noted, spells
 *   will function as described in" Men & Magic, so a WW note wins where the two differ.
 * - Monsters & Treasure p. 35 (Staff of Wizardry webs), which WW p. 26 points to for Web.
 *
 * Spelling, capitals and wording are as printed (including the books' slips,
 * such as "affects" for "effects" in the WW Sleep note). Only the typography is
 * plain: straight quotes, "-" for dashes, "x" for the times sign. Men & Magic
 * prints Infravision twice on p. 25; it appears once here. WW p. 31 sends
 * Dispel Chaos to Dispel Evil "on page 26"; Men & Magic prints its only Dispel
 * Evil on p. 33, so that is the text shown.
 *
 * Gaps stay gaps (pending ruling spell-text-missing): WW points Floating Disc,
 * Magic Missile and Mirror Image to the Moldvay Basic rules and Silence 15'
 * Radius to the Cook/Marsh Expert rules, which the vault doesn't have, and no
 * campaign book describes Speak with the Dead. WW lists Create Food and Drink
 * where Men & Magic has Create Food and Create Water (pending ruling
 * create-food-and-drink).
 *
 * To correct a passage, check it against the page image first; the scan is the source.
 */
import { spell, type Spell } from "./spells";

export const SPELL_TEXT_SOURCE = "Men & Magic pp. 23-34; Woundwort's Warren pp. 23, 25-31; Monsters & Treasure p. 35";

export type SpellBook = "Men & Magic" | "Monsters & Treasure" | "Woundwort's Warren";
/** A paragraph, or a table as printed. */
export type TextBlock = string | { head: string[]; rows: string[][] };
/** One entry in one book: the heading as printed, and its text. */
export type Passage = { book: SpellBook; page: string; title: string; blocks: TextBlock[] };
/** A book WW points to that the vault doesn't have. */
export type MissingSource = { book: string; page: string };

export type SpellText = {
  spell: Spell;
  /** The spell's own text: Men & Magic first, then the WW note that changes it. */
  own: Passage[];
  /** Text of other spells that the spell's own text points to ("same as", "like"). */
  refs: Passage[];
  missing: MissingSource[];
  /** A pending ruling key in the rulings table, when the books leave the text open. */
  ruling: string | null;
};

/**
 * What /api/spells/[key] sends: the text, the ruling as the rulings table has
 * it now, whether the viewer can open /gm/rulings, and SPELL_GENERAL. Client
 * code imports only types from this module, so the book text never ships in a
 * public script.
 */
export type SpellTextView = Omit<SpellText, "ruling"> & {
  ruling: { key: string; status: "pending" | "decided"; answer: string | null } | null;
  staff: boolean;
  general: Passage;
};

/** WW p. 23, true of every spell. */
export const SPELL_GENERAL: Passage = {
  book: "Woundwort's Warren",
  page: "23",
  title: "Spells",
  blocks: [
    "Unless otherwise noted, spells will function as described in Dungeons & Dragons, Volume 1, Men & Magic.",
    "A saving throw versus magic is allowed against any spell unless specifically noted in the particular spell description or in the spell notes hereafter.",
  ],
};

const P = {
  "mm:detect-magic": {
    book: "Men & Magic",
    page: "23",
    title: "Detect Magic",
    blocks: [
      "A spell to determine if there has been some enchantment laid on a person, place or thing. It has a limited range and short duration. It is useful, for example, to discover if some item is magical, a door has been \"held\" or \"wizard locked,\" etc.",
    ],
  },
  "mm:hold-portal": {
    book: "Men & Magic",
    page: "23",
    title: "Hold Portal",
    blocks: [
      "A spell to hold a door, gate or the like. It is similar to a locking spell (see below) but it is not permanent. Roll two dice to determine the duration of the spell in turns. Dispel Magic (see below) will immediately negate it, a strong anti-magical creature will shatter it and a Knock (see below) will open it.",
    ],
  },
  "mm:read-magic": {
    book: "Men & Magic",
    page: "23",
    title: "Read Magic",
    blocks: [
      "The means by which the incantations on an item or scroll are read. Without such a spell or similar device magic is unintelligible to even a Magic-User. The spell is of short duration (one or two readings being the usual limit).",
    ],
  },
  "mm:read-languages": {
    book: "Men & Magic",
    page: "23",
    title: "Read Languages",
    blocks: [
      "The means by which directions and the like are read, particularly on treasure maps. It is otherwise like the Read Magic spell above.",
    ],
  },
  "mm:protection-from-evil": {
    book: "Men & Magic",
    page: "23",
    title: "Protection from Evil",
    blocks: [
      "This spell hedges the conjurer round with a magic circle to keep out attacks from enchanted monsters. It also serves as an \"armor\" from various evil attacks, adding a +1 to all saving throws and taking a -1 from hit dice of evil opponents. (Note that this spell is not cumulative in effect with magic armor and rings, although it will continue to keep out enchanted monsters.) Duration: 6 turns.",
    ],
  },
  "mm:light": {
    book: "Men & Magic",
    page: "23",
    title: "Light",
    blocks: [
      "A spell to cast light in a circle 3\" in diameter, not equal to full daylight. It lasts for a number of turns equal to 6 + the number of levels of the user; thus, a 7th-level Magic-User would cast the spell for 13 turns.",
    ],
  },
  "mm:charm-person": {
    book: "Men & Magic",
    page: "23",
    title: "Charm Person",
    blocks: [
      "This spell applies to all two-legged, generally mammalian figures near to or less than man-size, excluding all monsters in the \"Undead\" class but including Sprites, Pixies, Nixies, Kobolds, Goblins, Orcs, Hobgoblins and Gnolls. If the spell is successful it will cause the charmed entity to come completely under the influence of the Magic-User until such time as the \"charm\" is dispelled (Dispel Magic). Range: 12\".",
    ],
  },
  "mm:sleep": {
    book: "Men & Magic",
    page: "23",
    title: "Sleep",
    blocks: [
      "A Sleep spell affects from 2-16 1st-level types (hit dice of up to 1 + 1), from 2-12 2nd-level types (hit dice of up to 2 + 1), from 1-6 3rd-level types, and but 1 4th-level type (up to 4 + 1 hit dice). The spell always affects up to the number of creatures determined by the dice. If more than the number rolled could be affected, determine which \"sleep\" by random selection. Range: 24\".",
    ],
  },
  "mm:detect-invisible-objects": {
    book: "Men & Magic",
    page: "23",
    title: "Detect Invisible (Objects)",
    blocks: [
      "A spell to find secreted treasure hidden by an Invisibility spell (see below). It will also locate invisible creatures. Durations: 6 turns. Range: 1\" x the level of the Magic-User casting it, i.e. a \"Wizard\" would have a range of 11\", more if he was above the base value.",
    ],
  },
  "mm:levitate": {
    book: "Men & Magic",
    page: "23",
    title: "Levitate",
    blocks: [
      "This spell lifts the caster, all motion being in the vertical plane; however, the user could, for example, levitate to the ceiling, and move horizontally by use of his hands. Duration: 6 turns + the level of the user. Range (of levitation): 2\"/level of Magic-User, with upwards motion at 6\"/turn.",
    ],
  },
  "mm:phantasmal-forces": {
    book: "Men & Magic",
    page: "24",
    title: "Phantasmal Forces",
    blocks: [
      "The creation of vivid illusions of nearly anything the user envisions (a projected mental image so to speak). As long as the caster concentrates on the spell, the illusion will continue unless touched by some living creature, so there is no limit on duration, per se. Damage caused to viewers of a Phantasmal Force will be real if the illusion is believed to be real. Range: 24\".",
    ],
  },
  "mm:locate-object": {
    book: "Men & Magic",
    page: "24",
    title: "Locate Object",
    blocks: [
      "In order for this spell to be effective it must be cast with certain knowledge of what is to be located. Thus, the exact nature, dimensions, coloring, etc. of some magical item would have to be known in order for the spell to work. Well known objects such as a flight of stairs leading upwards can be detected with this spell however. The spell gives the user the direction of the object desired but not the distance. The desired object must be within range. Range: 6\" + 1\"/level of the Magic-User employing the spell, i.e. a \"Necromancer\" has a 16\" range.",
    ],
  },
  "mm:invisibility": {
    book: "Men & Magic",
    page: "24",
    title: "Invisibility",
    blocks: [
      "A spell which lasts until it is broken by the user or by some outside force (remember that as in CHAINMAIL, a character cannot remain invisible and attack). It affects only the person or thing upon whom or which it is cast. Range: 24\"",
    ],
  },
  "mm:wizard-lock": {
    book: "Men & Magic",
    page: "24",
    title: "Wizard Lock",
    blocks: [
      "Similar to a Hold Portal, this spell lasts indefinitely. It can be opened by a Knock without breaking the spell. A Wizard Lock can be passed through without a spell of any kind by a Magic-User three levels above the one who placed the spell.",
    ],
  },
  "mm:detect-evil": {
    book: "Men & Magic",
    page: "24",
    title: "Detect Evil",
    blocks: [
      "A spell to detect evil thought or intent in any creature or evilly enchanted object. Note that poison, for example, is neither good nor evil. Duration: 2 turns. Range: 6\".",
    ],
  },
  "mm:esp": {
    book: "Men & Magic",
    page: "24",
    title: "ESP",
    blocks: [
      "A spell which allows the user to detect the thoughts (if any) of whatever lurks behind doors or in the darkness. It can penetrate solid rock up to about 2' in thickness, but a thin coating of lead will prevent its penetration. Duration: 12 turns. Range: 6\"",
    ],
  },
  "mm:continual-light": {
    book: "Men & Magic",
    page: "25",
    title: "Continual Light",
    blocks: [
      "This spell creates a light wherever the caster desires. It sheds a circle of illumination 24\" in diameter, but does not equal full daylight. It continues to shed light until dispelled. Range: 12\".",
    ],
  },
  "mm:knock": {
    book: "Men & Magic",
    page: "25",
    title: "Knock",
    blocks: [
      "A spell which opens secret doors, held portals, doors locked by magic, barred or otherwise secured gates, etc. Range: 6\".",
    ],
  },
  "mm:fly": {
    book: "Men & Magic",
    page: "25",
    title: "Fly",
    blocks: [
      "By means of this spell the user is able to fly at a speed of up to 12\"/turn. The spell lasts for the number of turns equal to the level of the Magic-User plus the number of pips on a six-sided die which is secretly determined by the referee.",
    ],
  },
  "mm:hold-person": {
    book: "Men & Magic",
    page: "25",
    title: "Hold Person",
    blocks: [
      "A spell similar to a Charm Person, but which is of both limited duration and greater effect. It will affect from 1-4 persons. If it is cast at only a single person it has the effect of reducing the target's saving throw against magic by -2. Duration: 6 turns + level of the caster. Range: 12\".",
    ],
  },
  "mm:dispel-magic": {
    book: "Men & Magic",
    page: "25",
    title: "Dispel Magic",
    blocks: [
      "Unless countered, this spell will be effective in dispelling enchantments of most kinds (referee's option), except those on magical items and the like. This is modified by the following formula. The success of a Dispel Magic spell is a ratio of the dispeller over the original spell caster, so if a 5th-level Magic-User attempts to dispel the spell of a 10th-level Magic-User there is a 50% chance of success. Duration: 1 turn. Range: 12\".",
    ],
  },
  "mm:clairvoyance": {
    book: "Men & Magic",
    page: "25",
    title: "Clairvoyance",
    blocks: [
      "Same as ESP spell except the spell user can visualize rather than merely pick up thoughts.",
    ],
  },
  "mm:clairaudience": {
    book: "Men & Magic",
    page: "25",
    title: "Clairaudience",
    blocks: [
      "Same as Clairvoyance except it allows hearing rather than visualization. This is one of the few spells which can be cast through a Crystal Ball (see Book II).",
    ],
  },
  "mm:fire-ball": {
    book: "Men & Magic",
    page: "25",
    title: "Fire Ball",
    blocks: [
      "A missile which springs from the finger of the Magic-User. It explodes with a burst radius of 2\" (slightly larger than specified in CHAINMAIL). In a confined space the Fire Ball will generally conform to the shape of the space (elongate or whatever). The damage caused by the missile will be in proportion to the level of its user. A 6th-level Magic-User throws a 6-die missile, a 7th a 7-die missile, and so on. (Note that Fire Balls from Scrolls (see Book II) and Wand are 6-die missiles and those from Staves are 8-die missiles. Duration: 1 turn. Range: 24\"",
    ],
  },
  "mm:lightning-bolt": {
    book: "Men & Magic",
    page: "25",
    title: "Lightning Bolt",
    blocks: [
      "Utterance of this spell generates a lightning bolt 6\" long and up to 3/4\" wide. If the space is not long enough to allow its full extension, the missile will double back to attain 6\", possibly striking its creator. It is otherwise similar to a Fire Ball, but as stated in CHAINMAIL the head of the missile may never extend beyond the 24\" range.",
    ],
  },
  "mm:protection-from-evil-10-radius": {
    book: "Men & Magic",
    page: "25",
    title: "Protection from Evil, 10' Radius",
    blocks: [
      "A Protection from Evil spell which extends to include a circle around the Magic-User and also lasts for 12 rather than 6 turns.",
    ],
  },
  "mm:invisibility-10-radius": {
    book: "Men & Magic",
    page: "25",
    title: "Invisibility, 10' Radius",
    blocks: [
      "An Invisibility spell with an extended projection but otherwise no different from the former spell.",
    ],
  },
  "mm:infravision": {
    book: "Men & Magic",
    page: "25",
    title: "Infravision",
    blocks: [
      "This spell allows the recipient to see infrared light waves, thus enabling him to see in total darkness. Duration: 1 day. Range of infravision: 40-60'.",
    ],
  },
  "mm:slow-spell": {
    book: "Men & Magic",
    page: "26",
    title: "Slow Spell",
    blocks: [
      "A broad-area spell which affects up to 24 creatures in a maximum area of 6\" x 12\". Duration: 3 turns. Range: 24\".",
    ],
  },
  "mm:haste-spell": {
    book: "Men & Magic",
    page: "26",
    title: "Haste Spell",
    blocks: [
      "This is exactly the opposite of a Slow Spell in effect, but otherwise like it. Note that it will counter its opposite and vice-versa.",
    ],
  },
  "mm:protection-from-normal-missiles": {
    book: "Men & Magic",
    page: "26",
    title: "Protection from Normal Missiles",
    blocks: [
      "The recipient of this charm becomes impervious to normal missiles. This implies only those missiles projected by normal (not above normal) men and/or weapons. Duration: 12 turns. Range: 3\".",
    ],
  },
  "mm:water-breathing": {
    book: "Men & Magic",
    page: "26",
    title: "Water Breathing",
    blocks: [
      "A spell whereby it is possible to breathe underwater without harm or difficulty. Duration: 12 turns. Range 3\".",
    ],
  },
  "mm:polymorph-self": {
    book: "Men & Magic",
    page: "26",
    title: "Polymorph Self",
    blocks: [
      "A spell allowing the user to take the shape of anything he desires, but he will not thereby acquire the combat abilities of the thing he has polymorphed himself to resemble. That is, while the user may turn himself into a dragon of some type, he will not gain the ability to fight and breathe, but he will be able to fly. Duration: 6 turns + the level of the Magic-User employing it.",
    ],
  },
  "mm:polymorph-others": {
    book: "Men & Magic",
    page: "26",
    title: "Polymorph Others",
    blocks: [
      "Unlike the spell to Polymorph Self, this spell lasts until it is dispelled. The spell gives all characteristics of the form of the creature, so a creature polymorphed into a dragon acquires all of the dragon's ability - not necessarily mentality, however. Likewise, a troll polymorphed into a snail would have innate resistance to being stepped on and crushed by a normal man. Range: 6\".",
    ],
  },
  "mm:remove-curse": {
    book: "Men & Magic",
    page: "26",
    title: "Remove Curse",
    blocks: [
      "A spell to remove any one curse or evil sending. Note that using this spell on a \"cursed sword,\" for example, would make the weapon an ordinary sword, not some form of enchanted blade. Range: Adjacent to the object.",
    ],
  },
  "mm:wall-of-fire": {
    book: "Men & Magic",
    page: "26",
    title: "Wall of Fire",
    blocks: [
      "The spell will create a wall of fire which lasts until the Magic-User no longer concentrates to maintain it. The fire wall is opaque. It prevents creatures with under four hit dice from entering/passing through. Undead will take two dice of damage (2-12) and other creatures one die (1-6) when breaking through the fire. The shape of the wall can be either a plane of up to 6\" width and 2\" in height, or it can be cast in a circle of 3\" diameter and 2\" in height. Range: 6\".",
    ],
  },
  "mm:wall-of-ice": {
    book: "Men & Magic",
    page: "26",
    title: "Wall of Ice",
    blocks: [
      "A spell to create a wall of ice six inches thick, in dimensions like that of a Wall of Fire. It negates the effects of creatures employing fire and/or fire spells. It may be broken through by creatures with four or more hit dice, with damage equal to one die (1-6) for non-fire employing creatures and double that for fire-users. Range: 12\"",
    ],
  },
  "mm:confusion": {
    book: "Men & Magic",
    page: "26",
    title: "Confusion",
    blocks: [
      "This spell will immediately affect creatures with two or fewer hit-dice. For creatures above two hit dice the following formula is used to determine when the spell takes effect: score of a twelve-sided die roll less the level of the Magic-User casting the spell = delay in effect, i.e. a positive difference means a turn delay, while a zero or negative difference means immediate effect. Creatures with four or more hit dice will have saving throws against magic, and on those turns they make their saving throws they are not confused; but this check must be made each turn the spell lasts, and failure means they are confused. The spell will affect as many creatures as indicated by the score rolled on two six-sided dice with the addition of +1 for each level above the 8th that the Magic-User casting the spell has attained. Confused creatures will attack the Magic-User's party (dice score 2-5), stand around doing nothing (6-8), or attack each other (9-12). Roll each turn. Duration: 12 turns. Range: 12\".",
    ],
  },
  "mm:charm-monster": {
    book: "Men & Magic",
    page: "27",
    title: "Charm Monster",
    blocks: [
      "The counterpart of a Charm Person spell which is employable against all creatures. If animals or creatures with three or fewer hit dice are involved determine how many are affected by the spell by rolling three six-sided dice. It is otherwise identical to the Charm Person spell.",
    ],
  },
  "mm:growth-of-plants": {
    book: "Men & Magic",
    page: "27",
    title: "Growth of Plants",
    blocks: [
      "This spell causes normal brush or woods to become thickly overgrown and entangled with creepers, vines, thorns, briars and so on, so as to make the area virtually impassable. It will affect an area of up to 30 square inches, the dimensions decided by the caster of the spell. Duration: until the spell is negated by a Dispel Magic. Range: 12\".",
    ],
  },
  "mm:dimension-door": {
    book: "Men & Magic",
    page: "27",
    title: "Dimension Door",
    blocks: [
      "A limited Teleport spell which allows the object to be instantaneously transported up to 36\" in any direction (including up or down). There is no chance of misjudging when using a Dimension Door, so the user always arrives exactly where he calls, i.e. 12\" upwards, 32\" east, etc. Range: 1\".",
    ],
  },
  "mm:wizard-eye": {
    book: "Men & Magic",
    page: "27",
    title: "Wizard Eye",
    blocks: [
      "A spell which allows the user to send a visual sensor up to 24\" away in order to observe the scene without himself moving. The \"eye\" is invisible. It moves 12\"/turn. Duration: 6 turns.",
    ],
  },
  "mm:massmorph": {
    book: "Men & Magic",
    page: "27",
    title: "Massmorph",
    blocks: [
      "This spell is used to conceal up to 100 men (or creatures of near man size) as a woods or orchards. The concealed figures may be moved through without being detected as anything other than trees, and it will not affect the spell. It will be negated by a command for the caster or by means of a Dispel Magic spell. Range: 24\".",
    ],
  },
  "mm:hallucinatory-terrain": {
    book: "Men & Magic",
    page: "27",
    title: "Hallucinatory Terrain",
    blocks: [
      "By means of this spell, terrain features can either be hidden or created - an illusion which affects a large area. Thus a swamp, hill, ridge, woods, or the like can be concealed or made to appear. The spell is broken when the magicked area is contacted by an opponent. Range: 24\".",
    ],
  },
  "mm:teleport": {
    book: "Men & Magic",
    page: "28",
    title: "Teleport",
    blocks: [
      "Instantaneous transportation from place to place, regardless of the distance involved, provided the user knows where he is going (the topography of the arrival area). Without certain knowledge of the destination teleportation is 75% uncertain, so a score of less than 75% of the percentile dice results in death. If the user is aware of the general topography of his destination, but has not carefully studied it, there is an uncertainty factor of 10% low and 10% high. A low score (1-10%) means death if solid material is contacted. A high score (91-100%) indicates a fall of from 10 to 100 feet, also possibly resulting in death. If a careful study of the destination has been previously made, then the Magic-User has only a 1% chance of teleporting low and a 4% chance of coming in high (10-40 feet).",
    ],
  },
  "mm:hold-monster": {
    book: "Men & Magic",
    page: "28",
    title: "Hold Monster",
    blocks: [
      "Same as Hold Person but applicable to Monsters.",
    ],
  },
  "mm:conjure-elemental": {
    book: "Men & Magic",
    page: "28",
    title: "Conjure Elemental",
    blocks: [
      "A spell to conjure an Air, Water, Fire or Earth Elemental. Only one of each type can be conjured by a Magic-User during any one day. The Elemental will remain until dispelled, but the Magic-User must concentrate on control or the elemental will turn upon its conjurer and attack him (see CHAINMAIL). Conjured elementals are the strongest, with 16 hit dice as is explained in Book II, MONSTERS & TREASURE. Range: 24\".",
    ],
  },
  "mm:telekinesis": {
    book: "Men & Magic",
    page: "28",
    title: "Telekinesis",
    blocks: [
      "By means of this spell, objects may be moved by mental force. Weight limits are calculated by multiplying the level of the Magic-User by 200 Gold Pieces weight. Thus, a \"Necromancer\" is able to move a weight equal to 2,000 Gold Pieces. Duration: 6 turns. Range 12\".",
    ],
  },
  "mm:transmute-rock-to-mud": {
    book: "Men & Magic",
    page: "28",
    title: "Transmute Rock to Mud",
    blocks: [
      "The spell takes effect in one turn, turning earth, sand, and, of course, rock to mud. The area affected is up to 30 square inches. Creatures moving into the mud will become mired, possibly sinking if heavy enough or losing 90% of movement otherwise, unless able to fly or levitate. The spell can only be countered by reversing the incantation (requiring a Transmute Rock to Mud spell) or by normal process of evaporation (3-18 days as determined by rolling three six-sided dice). Range: 12\".",
    ],
  },
  "mm:wall-of-stone": {
    book: "Men & Magic",
    page: "28",
    title: "Wall of Stone",
    blocks: [
      "The creation of a stone wall two feet thick with a maximum length and height equalling 10 square inches. The wall will last until dispelled, broken down or battered through as a usual stone wall. Range: 6\".",
    ],
  },
  "mm:wall-of-iron": {
    book: "Men & Magic",
    page: "28",
    title: "Wall of Iron",
    blocks: [
      "Like a Wall of Stone, but the thickness of the wall is three inches and its maximum area 5 square inches. Duration: 12 turns. Range: 6\".",
    ],
  },
  "mm:animate-dead": {
    book: "Men & Magic",
    page: "28",
    title: "Animate Dead",
    blocks: [
      "The creation of animated skeletons or zombies. It in no way brings a creature back to life. For the number of dead animated simply roll one die for every level above the 8th the Magic-User is, thus a \"Sorcerer\" gets one die or from 1-6 animated dead. Note that the skeletons or dead bodies must be available in order to animate them. The spell lasts until dispelled or the animated dead are done away with.",
    ],
  },
  "mm:magic-jar": {
    book: "Men & Magic",
    page: "28-29",
    title: "Magic Jar",
    blocks: [
      "By means of this device the Magic-User houses his life force in some inanimate object (even a rock) and attempts to possess the body of any other creature within 12\" of his Magic Jar. The container for his life force must be within 3\" of his body at the time the spell is pronounced. Possession of another body takes place when the creature in question fails to make its saving throw against magic. If the possessed body is destroyed, the spirit of the Magic-User returns to the Magic Jar, and from thence it may attempt another possession or return to the Magic-User's body. The spirit of the Magic-User can return to the Magic Jar at any time he so desires. Note that if the body of the Magic-User is destroyed the life force must remain in a possessed body or the Magic Jar. If the Magic Jar is destroyed, the Magic-User is totally annihilated.",
    ],
  },
  "mm:contact-higher-plane": {
    book: "Men & Magic",
    page: "29-30",
    title: "Contact Higher Plane",
    blocks: [
      "This spell allows the magical-type to seek advice and gain knowledge from creatures inhabiting higher planes of existence (the referee). Of course, the higher the plane contacted, the greater the number of questions that can be asked, the greater the chance that the information will be known, and the higher the probability that the question will be answered truthfully. Use the table below to determine these factors, as well as the probability of the Magic-User going insane. Only questions which can be answered \"yes\" or \"no\" are permitted.",
      {
        head: ["Plane", "# of Questions", "Chance of Knowing", "Veracity", "Insanity"],
        rows: [["3rd", "3", "25%", "30%", "nil"], ["4th", "4", "30%", "40%", "10%"], ["5th", "5", "35%", "50%", "20%"], ["6th", "6", "40%", "60%", "30%"], ["7th", "7", "50%", "70%", "40%"], ["8th", "8", "60%", "75%", "50%"], ["9th", "9", "70%", "80%", "60%"], ["10th", "10", "80%", "85%", "70%"], ["11th", "11", "90%", "90%", "80%"], ["12th", "12", "95%", "100%", "90%"]],
      },
      "If a Magic-User goes insane, he will remain so for a number of weeks equal to the number of the plane he was attempting to contact, the strain making him totally incapacitated until the time has elapsed. For each level above the 11th, Magic Users should have a 5% better chance of retaining their sanity. The spell is usable only once every game week (referee's option).",
    ],
  },
  "mm:passwall": {
    book: "Men & Magic",
    page: "30",
    title: "Passwall",
    blocks: [
      "A spell which opens a hole in a solid rock wall, man-sized and up to 10' in length. Duration: 3 turns. Range: 3\".",
    ],
  },
  "mm:cloudkill": {
    book: "Men & Magic",
    page: "30",
    title: "Cloudkill",
    blocks: [
      "This spell creates a moving, poisonous cloud of vapor which is deadly to all creatures with less than five hit dice. Movement: 6\"/turn according to wind direction, or directly away from the spell caster if there is no wind. Dimensions: 3\" diameter. Duration: 6 turns, but the cloud is dispelled by unusually strong winds or trees. Note that the cloud is heavier than air, so it will sink to the lowest possible level.",
    ],
  },
  "mm:feeblemind": {
    book: "Men & Magic",
    page: "30",
    title: "Feeblemind",
    blocks: [
      "A spell usable only against Magic-Users, it causes the recipient to become feeble-minded until the spell is countered with a Dispel Magic. Because of its specialized nature the Feeblemind spell has a 20% better chance of success, i.e. lowers the Magic-User's saving throw against magic by 4, so that if normally a 12 or better were required to save against magic, a 16 would be required against a Feeblemind. Range: 24\".",
    ],
  },
  "mm:growth-of-animals": {
    book: "Men & Magic",
    page: "30",
    title: "Growth of Animals",
    blocks: [
      "A spell which will cause from 1-6 normal-sized animals (not merely mammals) to grow to giant-size with proportionate attack capabilities. Duration: 12 turns. Range 12\".",
    ],
  },
  "mm:stone-to-flesh": {
    book: "Men & Magic",
    page: "30",
    title: "Stone to Flesh",
    blocks: [
      "This spell turns stone to flesh, and it is reversible, so as to turn flesh to stone. It is particularly useful in reviving characters who have been \"stoned\" by some monster. It is permanent unless a reversed spell is used. Range: 12\".",
    ],
  },
  "mm:reincarnation": {
    book: "Men & Magic",
    page: "30",
    title: "Reincarnation",
    blocks: [
      "A spell to bring a dead character back to life in some other form. The form in which the character is Reincarnated is dependent upon his former alignment (Law, Neutrality or Chaos). Use a random determination on the Character Alignment table, and whatever the result is, the reincarnated character is that creature and must play as it. If he comes back as a man, determine which class, and roll a six-sided die to determine which level in that class, and similarly check level for reincarnation as an elf or dwarf.",
    ],
  },
  "mm:invisible-stalker": {
    book: "Men & Magic",
    page: "30",
    title: "Invisible Stalker",
    blocks: [
      "The conjuration of an extra-dimensional monster which can be controlled with merely a word from the Magic-User who conjured him. The Invisible Stalker will continue on its mission until it is accomplished, regardless of time or distance. They cannot be dispelled once conjured, except through attack. Details of the Invisible Stalker itself will be found in the next book.",
    ],
  },
  "mm:lower-water": {
    book: "Men & Magic",
    page: "30",
    title: "Lower Water",
    blocks: [
      "Utterance of this spell causes the water level in a river or similar body of liquid to drop 50% of its depth for ten turns. Range: 24\".",
    ],
  },
  "mm:part-water": {
    book: "Men & Magic",
    page: "30",
    title: "Part Water",
    blocks: [
      "A spell which will part water up to 10' deep for a maximum of six turns. Range: 12\".",
    ],
  },
  "mm:projected-image": {
    book: "Men & Magic",
    page: "30",
    title: "Projected Image",
    blocks: [
      "By means of this spell the Magic-User projects an image of himself up to 24\" away, and all spells and the like used thereafter appear to originate from the Projected Image. Duration: 6 turns. Range: 24\".",
    ],
  },
  "mm:anti-magic-shell": {
    book: "Men & Magic",
    page: "31",
    title: "Anti-Magic Shell",
    blocks: [
      "A field which surrounds the Magic-User and makes him totally impervious to all spells. It also prevents any spells from being sent through the shell by the Magic-User who conjured it. Duration: 12 turns.",
    ],
  },
  "mm:death-spell": {
    book: "Men & Magic",
    page: "31",
    title: "Death Spell",
    blocks: [
      "An incantation which kills from 2-16 creatures with fewer than seven hit dice. The creatures must be within an area of 6\" x 6\" to come under the spell. Range: 24\".",
    ],
  },
  "mm:geas": {
    book: "Men & Magic",
    page: "31",
    title: "Geas",
    blocks: [
      "A spell which forces the recipient to perform some task (as desired by the Magic-User casting the Geas). Any attempt to deviate from the performance of the task will result in weakness, and ignoring the Geas entirely brings death. The referee must carefully adjudicate the casting and subsequent performance of the geased individual when this spell is used. Duration: Until the task is completed. Range: 3\".",
    ],
  },
  "mm:disintegrate": {
    book: "Men & Magic",
    page: "31",
    title: "Disintegrate",
    blocks: [
      "This spell will cause material of any kind - other than that of a magical nature - to Disintegrate. It will blast a tree, dragon (if it fails to make its saving throw against magic), wall section, or whatever. Range: 6\"",
    ],
  },
  "mm:move-earth": {
    book: "Men & Magic",
    page: "31",
    title: "Move Earth",
    blocks: [
      "When above ground the Magic-User may utilize this spell to move prominences such as hills or ridges. The spell takes one turn to go into effect. The terrain affected will move at the rate of 6\" per turn. Duration: 6 turns. Range 24\".",
    ],
  },
  "mm:control-weather": {
    book: "Men & Magic",
    page: "31",
    title: "Control Weather",
    blocks: [
      "The Magic-User can perform any one of the following weather control operations with this spell: Rain, Stop Rain, Cold Wave, Heat Wave, Tornado, Stop Tornado, Deep Clouds, Clear Sky.",
    ],
  },
  "mm:cl:cure-light-wounds": {
    book: "Men & Magic",
    page: "31",
    title: "Cure Light Wounds",
    blocks: [
      "During the course of one full turn this spell will remove hits from a wounded character (including elves, dwarves, etc.). A die is rolled, one pip added, and the resultant total subtracted from the hit points the character has taken. Thus from 2-7 hit points of damage can be removed.",
    ],
  },
  "mm:cl:purify-food-water": {
    book: "Men & Magic",
    page: "31",
    title: "Purify Food & Water",
    blocks: [
      "This spell will make spoiled or poisoned food and water usable. The quantity subject to a single spell is approximately that which would serve a dozen people.",
    ],
  },
  "mm:cl:detect-magic": {
    book: "Men & Magic",
    page: "31",
    title: "Detect Magic",
    blocks: [
      "This spell is the same as that for Magic-Users.",
    ],
  },
  "mm:cl:detect-evil": {
    book: "Men & Magic",
    page: "31",
    title: "Detect Evil",
    blocks: [
      "This spell is the same as that for Magic-Users except that it has a duration of 6 turns and a range of 12\".",
    ],
  },
  "mm:cl:protection-from-evil": {
    book: "Men & Magic",
    page: "31",
    title: "Protection from Evil",
    blocks: [
      "This spell is the same as that for Magic-Users except that it lasts for 12 turns.",
    ],
  },
  "mm:cl:light": {
    book: "Men & Magic",
    page: "31",
    title: "Light",
    blocks: [
      "This spell is the same as that for Magic-Users, except that it has a basic duration of 12 turns.",
    ],
  },
  "mm:cl:find-traps": {
    book: "Men & Magic",
    page: "31",
    title: "Find Traps",
    blocks: [
      "By means of this spell the Cleric will locate any mechanical or magical traps within a radius of 3\". The spell lasts 2 turns.",
    ],
  },
  "mm:cl:hold-person": {
    book: "Men & Magic",
    page: "32",
    title: "Hold Person",
    blocks: [
      "This spell is the same as that for Magic-Users except that its duration is 9 turns and its range 18\".",
    ],
  },
  "mm:cl:bless": {
    book: "Men & Magic",
    page: "32",
    title: "Bless",
    blocks: [
      "During any turn the prospective recipients of a Bless spell are not in combat the Cleric may give them this benison. A blessing raises morale by +1 and also adds +1 to attack dice. The spell lasts six turns.",
    ],
  },
  "mm:cl:speak-with-animals": {
    book: "Men & Magic",
    page: "32",
    title: "Speak with Animals",
    blocks: [
      "This spell allows the Cleric to speak with any form of animal life, understanding what they say in reply. There is a possibility that the animal(s) spoken with will perform services for the Cleric, and they will never attack the party the Cleric is with. (The manner of handling the probabilities of action by animals is discussed in the next book). Duration: 6 turns. Range: 3\".",
    ],
  },
  "mm:cl:remove-curse": {
    book: "Men & Magic",
    page: "32",
    title: "Remove Curse",
    blocks: [
      "This spell is the same as that for Magic-Users.",
    ],
  },
  "mm:cl:cure-disease": {
    book: "Men & Magic",
    page: "32",
    title: "Cure Disease",
    blocks: [
      "A spell which cures any form of disease. The spell is the only method to rid a character of a disease from a curse, for example.",
    ],
  },
  "mm:cl:locate-object": {
    book: "Men & Magic",
    page: "32",
    title: "Locate Object",
    blocks: [
      "This spell is the same as that for Magic-Users, except that the base range is 9\".",
    ],
  },
  "mm:cl:continual-light": {
    book: "Men & Magic",
    page: "32",
    title: "Continual Light",
    blocks: [
      "This spell is the same as that for Magic-Users, except that the light shed is equal to full daylight.",
    ],
  },
  "mm:cl:neutralize-poison": {
    book: "Men & Magic",
    page: "33",
    title: "Neutralize Poison",
    blocks: [
      "A spell to counter the harmful effects of poison. Note that it will not aid a character killed by poison, however. It will affect only one object. Duration: 1 turn.",
    ],
  },
  "mm:cl:cure-serious-wounds": {
    book: "Men & Magic",
    page: "33",
    title: "Cure Serious Wounds",
    blocks: [
      "This spell is like a Light Wound spell, but the effects are double, so two dice are rolled and one pip is added to each die. Therefore, from 4 to 14 hit points will be removed by this spell.",
    ],
  },
  "mm:cl:protection-from-evil-10-radius": {
    book: "Men & Magic",
    page: "33",
    title: "Protection from Evil, 10' radius",
    blocks: [
      "This spell is the same as that for Magic-Users.",
    ],
  },
  "mm:cl:turn-sticks-to-snakes": {
    book: "Men & Magic",
    page: "33",
    title: "Turn Sticks to Snakes",
    blocks: [
      "Anytime there are sticks nearby a Cleric can turn them into snakes, with a 50% chance that they will be poisonous. From 2-16 snakes can be conjured (roll two eight-sided dice). He can command these conjured snakes to perform as he orders. Duration: 6 turns. Range 12\".",
    ],
  },
  "mm:cl:speak-with-plants": {
    book: "Men & Magic",
    page: "33",
    title: "Speak with Plants",
    blocks: [
      "This spell allows the Cleric to speak with all forms of plant life, understanding what they say in reply. Plants so spoken to will obey commands of the Cleric, such as part to allow a passage and so on. This spell does not give the Cleric the power to command trees as Treants do. Duration: 6 turns. Range: 3\".",
    ],
  },
  "mm:cl:create-water": {
    book: "Men & Magic",
    page: "33",
    title: "Create Water",
    blocks: [
      "By means of this spell, the Cleric can create a supply of drinkable water sufficient for a party of a dozen men and horses for one day. The quantity doubles for every level above the 8th the Cleric has attained.",
    ],
  },
  "mm:cl:dispel-evil": {
    book: "Men & Magic",
    page: "33",
    title: "Dispel Evil",
    blocks: [
      "Similar to a Dispel Magic spell, this allows a Cleric to dispel any evil sending or spell within a 3\" radius. It functions immediately. Duration: 1 turn.",
    ],
  },
  "mm:cl:raise-dead": {
    book: "Men & Magic",
    page: "33",
    title: "Raise Dead",
    blocks: [
      "The Cleric simply points his finger, utters the incantation, and the dead person is raised. This spell works with men, elves, and dwarves only. For each level the Cleric has progressed beyond the 8th, the time limit for resurrection extends another four days. Thus, an 8th-level Cleric can raise a body dead up to four days, a 9th-level Cleric can raise a body dead up to eight days, and so on. Naturally, if the character's Constitution was weak, the spell will not bring him back to life. In any event raised characters must spend two game weeks' time recuperating from the ordeal.",
    ],
  },
  "mm:cl:commune": {
    book: "Men & Magic",
    page: "33",
    title: "Commune",
    blocks: [
      "A spell which puts the Cleric in touch with the powers \"above\" and asks for help in the form of answers to three questions. Communing is allowed but once each week maximum (referee's option as to making less frequent). Veracity and knowledge should be near total. Once per year a special communing should be allowed wherein the Cleric can ask double the number of questions.",
    ],
  },
  "mm:cl:quest": {
    book: "Men & Magic",
    page: "33",
    title: "Quest",
    blocks: [
      "This is similar to the Geas, except that the character sent upon a Quest by the Cleric is not killed by failure to carry out the service. However, the Cleric may curse him with whatever he desires for failure, and the referee should decide if such a curse will take effect if the character ignores the Quest, basing the effectiveness of the curse on the phrasing of it and the alignment and actions of the character so cursed.",
    ],
  },
  "mm:cl:insect-plague": {
    book: "Men & Magic",
    page: "33-34",
    title: "Insect Plague",
    blocks: [
      "By means of this spell, the Cleric calls to him a vast cloud of insects and sends them where he will, within the spell range. They will obscure vision and drive creatures with less than three hit dice off in rout. The dimensions of the Insect Plague are 36 square inches. Duration: 1 game day. Range: 48\". (Note: This spell is effective only above ground.)",
    ],
  },
  "mm:cl:create-food": {
    book: "Men & Magic",
    page: "34",
    title: "Create Food",
    blocks: [
      "A spell with which the Cleric creates sustenance sufficient for a party of a dozen for one game day. The quantity doubles for every level above the 8th the Cleric has attained.",
    ],
  },
  "mt:webs": {
    book: "Monsters & Treasure",
    page: "35",
    title: "Staff of Wizardry (webs)",
    blocks: [
      "Webs are great sticky masses of strands which are difficult to sever but subject to flame. The Staff will generate sufficient webs to cover a 1\" x 1\" x 2\" area in any turn. Giants and similarly powerful creatures can break through them in two turns, and lesser creatures will take proportionately longer. A Flaming Sword will slash through them in one turn.",
    ],
  },
  "ww:mu:charm-person": {
    book: "Woundwort's Warren",
    page: "25",
    title: "Charm Person",
    blocks: [
      "In cases where multiple victims are charmed by a single magic-user, the caster's ability to \"manage his subjects\" may become strained. The referee should devise a secret system for determining the maximum number of individuals that can be safely managed under the spell simultaneously. When this maximum is exceeded, some or perhaps all of the victims should be allowed additional saving throws to throw off the charm.",
    ],
  },
  "ww:mu:detect-magic": {
    book: "Woundwort's Warren",
    page: "25",
    title: "Detect Magic",
    blocks: [
      "This spell will not reveal persons or objects that are magically invisible.",
    ],
  },
  "ww:mu:floating-disc": {
    book: "Woundwort's Warren",
    page: "25",
    title: "Floating Disc",
    blocks: [
      "This spell functions as described on page B17 of the Moldvay edition of the D&D Basic Rulebook.",
    ],
  },
  "ww:mu:hold-portal": {
    book: "Woundwort's Warren",
    page: "25",
    title: "Hold Portal",
    blocks: [
      "This spell functions as described on page 23 of D&D, Volume 1, Men & Magic except that the duration is reckoned in \"rounds,\" not \"turns.\"",
    ],
  },
  "ww:mu:light": {
    book: "Woundwort's Warren",
    page: "25",
    title: "Light",
    blocks: [
      "The light summoned by this spell is equivalent to torch light. The spell may be centered upon an object (e.g. a stone, a statue, a sword, etc.), causing the item to glow. If cast upon the eyes of a person or creature, the target must make a saving throw versus magic or suffer partial blindness (-2 to all rolls) for the duration of the spell.",
    ],
  },
  "ww:mu:magic-missile": {
    book: "Woundwort's Warren",
    page: "25",
    title: "Magic Missile",
    blocks: [
      "There is no measurable duration for this spell. Upon casting, the effect is immediate. No saving throw against this spell is allowed. Otherwise, this spell functions as described on page B16 of the Moldvay edition of the D&D basic rules.",
    ],
  },
  "ww:mu:protection-from-chaos": {
    book: "Woundwort's Warren",
    page: "25",
    title: "Protection from Chaos",
    blocks: [
      "This spell is the same as the spell Protection from Evil on page 23 of Dungeons & Dragons, Volume 1, Men & Magic except that it is effective against attacks and opponents aligned with \"Chaos\" rather than \"evil.\" The spell blocks all attack forms initiated by enchanted creatures, including melee, missile attacks, spell-like powers, and mind attacks. Beings that are conjured, created, gated, or summoned are considered enchanted for purposes of this spell. The spell may be cast in reverse, thus providing protection from \"Law.\"",
    ],
  },
  "ww:mu:sleep": {
    book: "Woundwort's Warren",
    page: "25",
    title: "Sleep",
    blocks: [
      "The caster may specify the target(s) of this spell, thus allowing it to be cast at an enemy without the danger of catching comrades within its effect. If the target is a group of creatures, those to be affected must be generally described (i.e. \"all hostile opponents,\" \"the orc archers,\" etc.). Alternatively, the caster may narrow the spell's effect to select a single stated target. Any target that rolls a successful save versus magic will completely avoid the affects of this spell.",
    ],
  },
  "ww:mu:continual-light": {
    book: "Woundwort's Warren",
    page: "26",
    title: "Continual Light",
    blocks: [
      "The illumination summoned extends for 60 feet. Otherwise, this spell has the same effects limitations as the first level magic-user spell, light, but will continue until dispelled by the caster (or by a dispel magic spell).",
    ],
  },
  "ww:mu:detect-chaos": {
    book: "Woundwort's Warren",
    page: "26",
    title: "Detect Chaos",
    blocks: [
      "This spell is the same as the spell Detect Evil on page 24 of Men & Magic except that it detects objects, intentions, and creatures aligned with \"Chaos\" rather than \"evil.\" The spell may be cast in reverse allowing detection of the forces of \"Law.\"",
    ],
  },
  "ww:mu:levitate": {
    book: "Woundwort's Warren",
    page: "26",
    title: "Levitate",
    blocks: [
      "The speed at which the caster may rise or descend is 60' per round, or 1' per second. Otherwise, this spell functions as described on page 24 of Men & Magic.",
    ],
  },
  "ww:mu:locate-object": {
    book: "Woundwort's Warren",
    page: "26",
    title: "Locate Object",
    blocks: [
      "This spell functions as described on page 24 of Men & Magic, except that the phrase \"[w]ell known objects\" should be replaced with \"[c]ommon features.\"",
    ],
  },
  "ww:mu:mirror-image": {
    book: "Woundwort's Warren",
    page: "26",
    title: "Mirror Image",
    blocks: [
      "With this spell 1d4+1 mirror images of the caster are created. Otherwise, the spell functions as described on page B17 of the Moldvay edition of the D&D basic rules.",
    ],
  },
  "ww:mu:web": {
    book: "Woundwort's Warren",
    page: "26",
    title: "Web",
    blocks: [
      "This spell is similar in most respects to the \"webs\" effect of the Staff of Wizardry found on page 35 of D&D, Volume 2, Monsters & Treasure. Powerful creatures such as giants can break through a web spell in 2 combat rounds. Normal men and lesser creatures will take a minimum of 2 turns to escape. The duration of the spell is 8 hours. The range is 30' per level of the caster.",
    ],
  },
  "ww:mu:wizard-lock": {
    book: "Woundwort's Warren",
    page: "26",
    title: "Wizard Lock",
    blocks: [
      "If so desired the caster of this spell may incorporate a pass-phrase, hand-sign, or similar device that will open the held door or object. The magic-user who placed the spell may freely pass through the held portal at any time.",
    ],
  },
  "ww:mu:clairaudience": {
    book: "Woundwort's Warren",
    page: "27",
    title: "Clairaudience",
    blocks: [
      "Use of this spell is subject to the same limitations and range as ESP. There must be some person or creature present in the target location, through whose ears the caster may listen. This spell may be cast into/through a crystal ball.",
    ],
  },
  "ww:mu:clairvoyance": {
    book: "Woundwort's Warren",
    page: "27",
    title: "Clairvoyance",
    blocks: [
      "Use of this spell is subject to the same limitations and range as ESP. To be effective, there must be some person or creature present, through whose eyes the caster may view the target location.",
    ],
  },
  "ww:mu:field-of-force": {
    book: "Woundwort's Warren",
    page: "27",
    title: "Field of Force",
    blocks: [
      "A shimmering force field is created and will persist for 1 round per level of the caster. The field is one inch thick and will cover an area up to 20' x 20'. The field will block passages, doorways, or even cover pits. It is impervious to normal physical force, but hits by large creatures of 6 or more HD will reduce the duration by 1-4 rounds per strike. Magic (and possibly magical creatures) may pass through the field, but spells of 3rd level or below will be reduced to half strength.",
    ],
  },
  "ww:mu:fireball": {
    book: "Woundwort's Warren",
    page: "27",
    title: "Fireball",
    blocks: [
      "The duration of this spell is 1 round, after which the magical fire dissipates. Combustible items ignited by the blast, however, may continue to burn.",
    ],
  },
  "ww:mu:haste": {
    book: "Woundwort's Warren",
    page: "27",
    title: "Haste",
    blocks: [
      "The duration of this spell is 1 round per level of the caster. The spell may be targeted at a specific creature or group of creatures in the same manner as a sleep spell (above). Targeted creatures of less than 4 hit dice receive no saving throw against the spell's effects. The area of effect is a 60' diameter circle. The movement rate of affected creatures becomes doubled. In combat a group or individual affected by the spell will gain a +3 bonus to all initiative dice and is allowed double the normal number of attacks each round, with the second attack coming at the end of the round. The spell does not allow for increased rate of spell casting. This spell may be used to counter or negate the effects of a slow spell. Multiple castings of this spell will not have a cumulative effect, unless used to negate multiple castings of a slow spell.",
    ],
  },
  "ww:mu:hold-person": {
    book: "Woundwort's Warren",
    page: "27",
    title: "Hold Person",
    blocks: [
      "Held persons immediately enter a trance-like state and remain stationary until some instruction is given by the caster, which they will carry out in a automaton-like manner. Any command will be obeyed, unless the order is obvious self-destruction; in which case another saving throw at +4 is allowed. If this roll fails the instruction will be carried out regardless, even if the victim is ordered to fall upon his own sword.",
    ],
  },
  "ww:mu:protection-from-normal-missiles": {
    book: "Woundwort's Warren",
    page: "27",
    title: "Protection from Normal Missiles",
    blocks: [
      "The term \"normal men\" in the spell description (Men & Magic, p. 26) is construed as including men, humanoids, and non-enchanted creatures of 3 HD or less.",
    ],
  },
  "ww:mu:slow": {
    book: "Woundwort's Warren",
    page: "27-28",
    title: "Slow",
    blocks: [
      "The duration of this spell 1 round per level of the caster. The spell may be targeted at a specific creature or group of creatures in the same manner as a sleep spell (above). Targeted creatures of less than 4 hit dice receive no saving throw against the spell's effects. The area of effect is a 60' diameter circle. The movement rate of affected creatures is halved. In combat a group or individual affected by the spell will suffer an automatic loss of initiative rolls, and may only attack once every other round. The effects of this spell will slow spell casters so that the minimum casting time of any spell becomes two rounds. Additional castings of this spell upon a group or individual already affected will multiply the spell's effects. This spell may be used to negate the effects of a haste spell.",
    ],
  },
  "ww:mu:charm-monster": {
    book: "Woundwort's Warren",
    page: "28",
    title: "Charm Monster",
    blocks: [
      "The referee may regulate this spell in the same manner as the charm person spell above, by limiting the number of charmed creatures that the caster is able to successfully \"handle.\"",
    ],
  },
  "ww:mu:confusion": {
    book: "Woundwort's Warren",
    page: "28",
    title: "Confusion",
    blocks: [
      "This spell functions as described on page 26 of D&D, Volume 1, Men & Magic except that all occurrences of the word \"turn\" should be replaced with \"round.\"",
    ],
  },
  "ww:mu:massmorph": {
    book: "Woundwort's Warren",
    page: "28",
    title: "Massmorph",
    blocks: [
      "In addition to \"trees,\" this spell may be used to transform a party in to any common, natural terrain feature large enough to conceal the body of men in question (e.g. large boulders, stalagmites, giant mushrooms, snow drifts, sand dunes, etc.).",
    ],
  },
  "ww:mu:polymorph-other": {
    book: "Woundwort's Warren",
    page: "28",
    title: "Polymorph Other",
    blocks: [
      "For a player character (or NPC) transformed by this spell, the DM may allow a secondary saving throw in order for the affected individual to maintain their original \"mentality.\" Polymorphed creatures retain their original hit point total after the transformation. Thus a goblin with 4 hit points transformed into a dragon would acquire all of the dragon's regular abilities abilities, including a breath weapon capable of inflicting damage appropriate to that type/age of dragon. However, he will still possess only 4 hit points. Likewise, a troll with 25 hit points that is transformed into a snail would retain it's original 25 hit points, making it impossible to kill by simply stepping upon it. If used to transform an individual into a non-intelligent or inanimate object (e.g. a tree or a boulder), the duration of the effect will be random, from 1 to 100 days, to be secretly determined by the referee.",
    ],
  },
  "ww:mu:growth-of-plants": {
    book: "Woundwort's Warren",
    page: "28",
    title: "Growth of Plants",
    blocks: [
      "This spell functions as described on page 27 of Dungeons & Dragons, Volume 1, Men & Magic except that occurrences of the word \"inches\" should be read as \"feet\" (in the dungeon) or \"yards\" (in the wilderness).",
    ],
  },
  "ww:mu:feeblemind": {
    book: "Woundwort's Warren",
    page: "28",
    title: "Feeblemind",
    blocks: [
      "A magic-user affected by this spell becomes a helpless idiot, unable to cast spells or solve any sort of problem requiring intelligence or reasoning. An elf will succumb to this spell only whilst he is operating as a magic-user. Once affected all acquired spell knowledge is utterly erased from the elf's mind, and he may not switch to fighting-man until the feeblemind is dispelled, as the effects of the spell will totally inhibit the meditations necessary for transition to the other class.",
    ],
  },
  "ww:mu:lower-water": {
    book: "Woundwort's Warren",
    page: "29",
    title: "Lower Water",
    blocks: [
      "The maximum surface area to be affected is 10,000 square feet.",
    ],
  },
  "ww:cl:cure-light-wounds": {
    book: "Woundwort's Warren",
    page: "30",
    title: "Cure Light Wounds",
    blocks: [
      "Under most circumstances this spell may not be utilized during combat as the time required to perform the necessary ritual is \"one full turn.\" (See Dungeons & Dragons, Volume 1, Men & Magic, p. 31.)",
    ],
  },
  "ww:cl:detect-chaos": {
    book: "Woundwort's Warren",
    page: "30",
    title: "Detect Chaos",
    blocks: [
      "This spell is the same as the spell Detect Evil on pages 24 and 31 of Dungeons & Dragons, Volume 1, Men & Magic except that it detects objects, intentions, and creatures aligned with \"Chaos\" rather than \"evil.\" The spell may be cast in reverse allowing detection of the forces of \"Law.\"",
    ],
  },
  "ww:cl:light": {
    book: "Woundwort's Warren",
    page: "30",
    title: "Light",
    blocks: [
      "The light summoned by this spell is equivalent to torch light. The spell may be centered upon an object (e.g. a stone, a statue, a sword, etc.), causing the item to glow. If cast upon the eyes of a person or creature, the target must make a saving throw versus magic or suffer partial blindness (-2 to all rolls) for the duration of the spell. Priests of Chaos will employ a reversed version of the spell which dispels light and causes darkness. Note, however, the amount of light this spell may summon is equal only to torch light, not full daylight; likewise, the darkness caused by reversing the spell will not be total.",
    ],
  },
  "ww:cl:protection-from-chaos": {
    book: "Woundwort's Warren",
    page: "30",
    title: "Protection from Chaos",
    blocks: [
      "This spell is the same as the spell Protection from Evil on page 31 of Dungeons & Dragons, Volume 1, Men & Magic except that it is effective against attacks and opponents aligned with \"Chaos\" rather than \"evil.\" The spell may be cast in reverse, thus providing protection from \"Law.\"",
    ],
  },
  "ww:cl:hold-person": {
    book: "Woundwort's Warren",
    page: "30",
    title: "Hold Person",
    blocks: [
      "Held persons immediately enter a trance-like state and they remain stationary until some instruction is given by the cleric, which they will carry out in a automaton-like manner. Any command will be obeyed, unless the order is obvious self-destruction; in which case another saving throw at +4 is allowed. If this roll fails the instruction will be carried out regardless, even if the victim is ordered to fall upon his own sword.",
    ],
  },
  "ww:cl:resist-fire": {
    book: "Woundwort's Warren",
    page: "30",
    title: "Resist Fire",
    blocks: [
      "Immunity to fire and intense heat is conveyed for 1 round per level of the cleric.",
    ],
  },
  "ww:cl:silence-15-radius": {
    book: "Woundwort's Warren",
    page: "30",
    title: "Silence 15' Radius",
    blocks: [
      "This spell functions as described on page X11 of the Cook/Marsh edition of the D&D Expert Rulebook.",
    ],
  },
  "ww:cl:continual-light": {
    book: "Woundwort's Warren",
    page: "30-31",
    title: "Continual Light",
    blocks: [
      "Continual light, when cast by a cleric, is the only version of the various light spells capable of producing brightness equal to full daylight. Likewise, the reverse, \"continual dark,\" will create complete darkness. If the referee allows this spell to be cast upon the eyes or visual organs of a creature, it will cause blindness (i.e. -4 to attack dice, saving throws, etc.).",
    ],
  },
  "ww:cl:striking": {
    book: "Woundwort's Warren",
    page: "31",
    title: "Striking",
    blocks: [
      "Any weapon will become magicked for 1 round per level of the cleric, gaining a +1 bonus to combat \"to hit\" rolls and delivering an extra 1-6 hit points of damage.",
    ],
  },
  "ww:cl:neutralize-poison": {
    book: "Woundwort's Warren",
    page: "31",
    title: "Neutralize Poison",
    blocks: [
      "The duration of this spell is permanent, but poisonous creatures, such as snakes, may generate new poison. A character affected by a slow acting poison may be cured as long as this spell is fully cast upon him before he succumbs to the poison and dies.",
    ],
  },
  "ww:cl:tongues": {
    book: "Woundwort's Warren",
    page: "31",
    title: "Tongues",
    blocks: [
      "The cleric may speak and understand unknown languages, including alignment tongues, for 1 turn.",
    ],
  },
  "ww:cl:dispel-chaos": {
    book: "Woundwort's Warren",
    page: "31",
    title: "Dispel Chaos",
    blocks: [
      "This spell is the same as the spell Dispel Evil on page 26 of D&D, Volume 1, Men & Magic. However, the phrase \"evil sending\" is replaced with \"chaotic sending.\" The precise definition of the phrase is left to the referee, but generally it is thought to include any spell or magical effect produced by an agent of Chaos, as well as summoned, gated, or magically created creatures of chaotic alignment, including demon-types. Demons and summoned monsters will be banished by this spell back to their home planet or other place of origin. Extremely powerful demons and the like are entitled to a saving throw in opposition to the effects of the spell.",
    ],
  },
  "ww:cl:raise-dead": {
    book: "Woundwort's Warren",
    page: "31",
    title: "Raise Dead",
    blocks: [
      "Characters with a constitution score of 6 or lower are unable to be resurrected by this spell. A raised character who is able to \"survive adversity\" in accordance with his constitution score (See Dungeons & Dragons, Volume 1, Men & Magic, pp. 10-11) may ignore the required recovery time and continue adventuring immediately. Those of average constitution (below 13) who fail a percentile roll based on their \"survive adversity\" percentage must spend the required 2 weeks (or 2 game sessions; whichever is longer in actual time) recovering.",
    ],
  },
  "ww:cl:true-seeing": {
    book: "Woundwort's Warren",
    page: "31",
    title: "True Seeing",
    blocks: [
      "By means of this spell, the cleric will see all things as they truly are. This includes secret doors and passageways, hidden traps, invisible objects, disguised persons, etc. The duration of the spell is one round per experience level.",
    ],
  },
  "ww:casting-time": {
    book: "Woundwort's Warren",
    page: "23",
    title: "Casting Times",
    blocks: [
      "Casting times for spells (including those read from scrolls) fall into two categories: momentary or extended. The casting time for most spells is momentary, requiring about 10 to 30 seconds to perform the needed gestures and incantations. Spells with a momentary casting time may be used during combat. Spells with an extended casting time are those which require a lengthy ritual to complete. Casting time for such spells can be anywhere from 1 turn to several days, perhaps even longer. Spells with an extended casting time include: cure light wounds, bless, cure serious wounds, commune, and contact higher plane.",
    ],
  },
} satisfies Record<string, Passage>;

type PassageId = keyof typeof P;
type Entry = { own: PassageId[]; refs?: PassageId[]; missing?: MissingSource[]; ruling?: string };

const MOLDVAY = "Moldvay D&D Basic Rulebook";
const EXPERT = "Cook/Marsh D&D Expert Rulebook";

/** Which passages each spell on the house lists (WW p. 24) shows, keyed like spells.ts. */
const ENTRIES: Record<string, Entry> = {
  "mu:charm-person": { own: ["mm:charm-person", "ww:mu:charm-person"] },
  "mu:detect-magic": { own: ["mm:detect-magic", "ww:mu:detect-magic"] },
  "mu:floating-disc": { own: ["ww:mu:floating-disc"], missing: [{ book: MOLDVAY, page: "B17" }], ruling: "spell-text-missing" },
  "mu:hold-portal": { own: ["mm:hold-portal", "ww:mu:hold-portal"] },
  "mu:light": { own: ["mm:light", "ww:mu:light"] },
  "mu:magic-missile": { own: ["ww:mu:magic-missile"], missing: [{ book: MOLDVAY, page: "B16" }], ruling: "spell-text-missing" },
  "mu:protection-from-chaos": { own: ["mm:protection-from-evil", "ww:mu:protection-from-chaos"] },
  "mu:read-languages": { own: ["mm:read-languages"], refs: ["mm:read-magic"] },
  "mu:read-magic": { own: ["mm:read-magic"] },
  "mu:sleep": { own: ["mm:sleep", "ww:mu:sleep"] },
  "mu:continual-light": { own: ["mm:continual-light", "ww:mu:continual-light"], refs: ["mm:light", "ww:mu:light"] },
  "mu:detect-chaos": { own: ["mm:detect-evil", "ww:mu:detect-chaos"] },
  "mu:detect-invisibility": { own: ["mm:detect-invisible-objects"] },
  "mu:esp": { own: ["mm:esp"] },
  "mu:invisibility": { own: ["mm:invisibility"] },
  "mu:knock": { own: ["mm:knock"] },
  "mu:levitate": { own: ["mm:levitate", "ww:mu:levitate"] },
  "mu:locate-object": { own: ["mm:locate-object", "ww:mu:locate-object"] },
  "mu:mirror-image": { own: ["ww:mu:mirror-image"], missing: [{ book: MOLDVAY, page: "B17" }], ruling: "spell-text-missing" },
  "mu:phantasmal-force": { own: ["mm:phantasmal-forces"] },
  "mu:web": { own: ["ww:mu:web"], refs: ["mt:webs"] },
  "mu:wizard-lock": { own: ["mm:wizard-lock", "ww:mu:wizard-lock"], refs: ["mm:hold-portal"] },
  "mu:clairaudience": { own: ["mm:clairaudience", "ww:mu:clairaudience"], refs: ["mm:clairvoyance", "mm:esp"] },
  "mu:clairvoyance": { own: ["mm:clairvoyance", "ww:mu:clairvoyance"], refs: ["mm:esp"] },
  "mu:dispel-magic": { own: ["mm:dispel-magic"] },
  "mu:field-of-force": { own: ["ww:mu:field-of-force"] },
  "mu:fireball": { own: ["mm:fire-ball", "ww:mu:fireball"] },
  "mu:fly": { own: ["mm:fly"] },
  "mu:haste": { own: ["mm:haste-spell", "ww:mu:haste"], refs: ["mm:slow-spell", "ww:mu:sleep"] },
  "mu:hold-person": { own: ["mm:hold-person", "ww:mu:hold-person"], refs: ["mm:charm-person"] },
  "mu:infravision": { own: ["mm:infravision"] },
  "mu:invisibility-10-radius": { own: ["mm:invisibility-10-radius"], refs: ["mm:invisibility"] },
  "mu:lightning-bolt": { own: ["mm:lightning-bolt"], refs: ["mm:fire-ball"] },
  "mu:protection-chaos-10-r": { own: ["mm:protection-from-evil-10-radius"], refs: ["mm:protection-from-evil", "ww:mu:protection-from-chaos"] },
  "mu:protection-normal-missiles": { own: ["mm:protection-from-normal-missiles", "ww:mu:protection-from-normal-missiles"] },
  "mu:slow": { own: ["mm:slow-spell", "ww:mu:slow"], refs: ["ww:mu:sleep"] },
  "mu:water-breathing": { own: ["mm:water-breathing"] },
  "mu:charm-monster": { own: ["mm:charm-monster", "ww:mu:charm-monster"], refs: ["mm:charm-person", "ww:mu:charm-person"] },
  "mu:confusion": { own: ["mm:confusion", "ww:mu:confusion"] },
  "mu:dimension-door": { own: ["mm:dimension-door"] },
  "mu:hallucinatory-terrain": { own: ["mm:hallucinatory-terrain"] },
  "mu:massmorph": { own: ["mm:massmorph", "ww:mu:massmorph"] },
  "mu:plant-growth": { own: ["mm:growth-of-plants", "ww:mu:growth-of-plants"] },
  "mu:polymorph-other": { own: ["mm:polymorph-others", "ww:mu:polymorph-other"] },
  "mu:polymorph-self": { own: ["mm:polymorph-self"] },
  "mu:remove-curse": { own: ["mm:remove-curse"] },
  "mu:wall-of-fire": { own: ["mm:wall-of-fire"] },
  "mu:wall-of-ice": { own: ["mm:wall-of-ice"], refs: ["mm:wall-of-fire"] },
  "mu:wizard-eye": { own: ["mm:wizard-eye"] },
  "mu:animate-dead": { own: ["mm:animate-dead"] },
  "mu:cloudkill": { own: ["mm:cloudkill"] },
  "mu:conjure-elemental": { own: ["mm:conjure-elemental"] },
  "mu:contact-higher-plane": { own: ["mm:contact-higher-plane", "ww:casting-time"] },
  "mu:feeblemind": { own: ["mm:feeblemind", "ww:mu:feeblemind"] },
  "mu:growth-of-animals": { own: ["mm:growth-of-animals"] },
  "mu:hold-monster": { own: ["mm:hold-monster"], refs: ["mm:hold-person", "mm:charm-person"] },
  "mu:magic-jar": { own: ["mm:magic-jar"] },
  "mu:passwall": { own: ["mm:passwall"] },
  "mu:telekinesis": { own: ["mm:telekinesis"] },
  "mu:teleport": { own: ["mm:teleport"] },
  "mu:transform-rock-to-mud": { own: ["mm:transmute-rock-to-mud"] },
  "mu:wall-of-iron": { own: ["mm:wall-of-iron"], refs: ["mm:wall-of-stone"] },
  "mu:wall-of-stone": { own: ["mm:wall-of-stone"] },
  "mu:anti-magic-shell": { own: ["mm:anti-magic-shell"] },
  "mu:control-weather": { own: ["mm:control-weather"] },
  "mu:death-spell": { own: ["mm:death-spell"] },
  "mu:disintegrate": { own: ["mm:disintegrate"] },
  "mu:geas": { own: ["mm:geas"] },
  "mu:invisible-stalker": { own: ["mm:invisible-stalker"] },
  "mu:lower-water": { own: ["mm:lower-water", "ww:mu:lower-water"] },
  "mu:move-earth": { own: ["mm:move-earth"] },
  "mu:part-water": { own: ["mm:part-water"] },
  "mu:projected-image": { own: ["mm:projected-image"] },
  "mu:reincarnate": { own: ["mm:reincarnation"] },
  "mu:stone-to-flesh": { own: ["mm:stone-to-flesh"] },
  "cl:cure-light-wounds": { own: ["mm:cl:cure-light-wounds", "ww:cl:cure-light-wounds", "ww:casting-time"] },
  "cl:detect-chaos": { own: ["mm:cl:detect-evil", "mm:detect-evil", "ww:cl:detect-chaos"] },
  "cl:detect-magic": { own: ["mm:cl:detect-magic", "mm:detect-magic"] },
  "cl:light": { own: ["mm:cl:light", "mm:light", "ww:cl:light"] },
  "cl:protection-from-chaos": { own: ["mm:cl:protection-from-evil", "mm:protection-from-evil", "ww:cl:protection-from-chaos"] },
  "cl:purify-food-and-drink": { own: ["mm:cl:purify-food-water"] },
  "cl:bless": { own: ["mm:cl:bless", "ww:casting-time"] },
  "cl:find-traps": { own: ["mm:cl:find-traps"] },
  "cl:hold-person": { own: ["mm:cl:hold-person", "mm:hold-person", "ww:cl:hold-person"], refs: ["mm:charm-person"] },
  "cl:resist-fire": { own: ["ww:cl:resist-fire"] },
  "cl:silence-15-radius": { own: ["ww:cl:silence-15-radius"], missing: [{ book: EXPERT, page: "X11" }], ruling: "spell-text-missing" },
  "cl:speak-with-animals": { own: ["mm:cl:speak-with-animals"] },
  "cl:continual-light": { own: ["mm:cl:continual-light", "mm:continual-light", "ww:cl:continual-light"] },
  "cl:cure-disease": { own: ["mm:cl:cure-disease"] },
  "cl:locate-object": { own: ["mm:cl:locate-object", "mm:locate-object"] },
  "cl:remove-curse": { own: ["mm:cl:remove-curse", "mm:remove-curse"] },
  "cl:speak-with-the-dead": { own: [], ruling: "spell-text-missing" },
  "cl:striking": { own: ["ww:cl:striking"] },
  "cl:cure-serious-wounds": { own: ["mm:cl:cure-serious-wounds", "ww:casting-time"], refs: ["mm:cl:cure-light-wounds"] },
  "cl:neutralize-poison": { own: ["mm:cl:neutralize-poison", "ww:cl:neutralize-poison"] },
  "cl:protection-chaos-10-r": { own: ["mm:cl:protection-from-evil-10-radius", "mm:protection-from-evil-10-radius"], refs: ["mm:protection-from-evil", "ww:cl:protection-from-chaos"] },
  "cl:speak-with-plants": { own: ["mm:cl:speak-with-plants"] },
  "cl:sticks-to-snakes": { own: ["mm:cl:turn-sticks-to-snakes"] },
  "cl:tongues": { own: ["ww:cl:tongues"] },
  "cl:commune": { own: ["mm:cl:commune", "ww:casting-time"] },
  "cl:create-food-and-drink": { own: ["mm:cl:create-food", "mm:cl:create-water"], ruling: "create-food-and-drink" },
  "cl:dispel-chaos": { own: ["mm:cl:dispel-evil", "ww:cl:dispel-chaos"], refs: ["mm:dispel-magic"] },
  "cl:insect-plague": { own: ["mm:cl:insect-plague"] },
  "cl:quest": { own: ["mm:cl:quest"], refs: ["mm:geas"] },
  "cl:raise-dead": { own: ["mm:cl:raise-dead", "ww:cl:raise-dead"] },
  "cl:true-seeing": { own: ["ww:cl:true-seeing"] },
};

/** Every spell key that has an entry, for tests. */
export const SPELL_TEXT_KEYS = Object.keys(ENTRIES);

/** The printed text for a spell on the house lists, or null for an unknown key. */
export function spellText(key: string): SpellText | null {
  const s = spell(key);
  const entry = ENTRIES[key];
  if (!s || !entry) return null;
  return {
    spell: s,
    own: entry.own.map((id) => P[id]),
    refs: (entry.refs ?? []).map((id) => P[id]),
    missing: entry.missing ?? [],
    ruling: entry.ruling ?? null,
  };
}
