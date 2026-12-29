/**
 * Example answers for the open rulings (keys from the rulings seed in
 * scripts/migrate.mjs), shown on /gm/rulings so Jay can start from one.
 *
 * These are NOT rules. Nothing in the vault reads them. Picking one only
 * fills Jay's answer box; Jay's recorded answer is what goes on file.
 * `basis` says where an example comes from: a book page, an earlier table
 * ruling, or "What the vault does now" for the behavior already in place.
 */

export type RulingExample = { answer: string; basis?: string };

export const NOW = "What the vault does now";

export const RULING_ANSWER_MAX = 1000;

export const RULING_EXAMPLES: Record<string, RulingExample[]> = {
  "hit-die-floor": [
    { answer: "No. Every hit die adds at least 1 hit point.", basis: "Men & Magic p. 11 sets 1 as the floor for its own Constitution rule" },
    { answer: "Yes. A total below 1 adds nothing for that level.", basis: NOW },
  ],
  "low-int-literacy": [
    { answer: "Yes. A character with Int 4 to 6 can't read or write.", basis: "WW p. 11 lets the referee limit it" },
    { answer: "No. Every character can read and write." },
  ],
  "dwarf-darkvision": [
    { answer: "Yes. Every player dwarf has the 2 in 6 sight in the dark.", basis: "WW p. 10" },
    { answer: "No. Player dwarves don't have it." },
  ],
  "save-bonus-stacking": [
    { answer: "Yes. Class and race saving throw bonuses add together." },
    { answer: "No. Use the larger of the two bonuses." },
  ],
  "wis-vs-mind": [
    { answer: "Yes. Add the Wisdom modifier to saves against charms and illusions.", basis: "WW p. 5 leaves it to the referee" },
    { answer: "No. Wisdom doesn't change those saves." },
  ],
  "survive-adversity": [
    { answer: "Con 1-3 0%, Con 4 10%, Con 5 20%, Con 6 30%, Con 7 40%, Con 8 50%, Con 9 60%, Con 10 70%, Con 11 80%, Con 12 90%, Con 13 and above 100%.", basis: "What the vault does now (table decision, 25 Nov 2026)" },
    { answer: "Use the table on Men & Magic p. 11 as printed.", basis: "Men & Magic p. 11, via WW p. 5" },
    { answer: "Jay rolls it at the table; the vault doesn't need the odds." },
  ],
  "cleric-l1-scroll": [
    { answer: "No longer needed. Every cleric has every spell on the cleric list.", basis: "Table ruling cleric-all-spells, 16 Nov 2026" },
  ],
  "cleric-l1-scroll-spells": [
    { answer: "No longer needed. Every cleric has every spell on the cleric list.", basis: "Table ruling cleric-all-spells, 16 Nov 2026" },
  ],
  "cleric-edged-weapons": [
    { answer: "No. Clerics use non-edged weapons only.", basis: "Men & Magic p. 7" },
    { answer: "Yes. Clerics may use any weapon, since WW doesn't forbid it." },
  ],
  "ashan-patronage": [
    { answer: "Nothing on the sheet. Jay plays it out at the table." },
    { answer: "A blessing Jay names here, for example a bonus to one kind of saving throw." },
  ],
  "elf-second-class-hp": [
    { answer: "When the elf first adventures in the second class." },
    { answer: "At creation, one roll for each class." },
  ],
  "elf-switch-wounds": [
    { answer: "No. Each class keeps its own current hit points.", basis: NOW },
    { answer: "Yes. The damage carries over: the other class starts at its maximum less the damage taken." },
    { answer: "Yes, as a share: the other class keeps the same fraction of its maximum." },
  ],
  "elf-switch-spells": [
    { answer: "Prepared spells stay through a switch, and the staff works in either class.", basis: NOW },
    { answer: "A switch clears prepared spells; the elf prepares again after the next rest as a magic-user. Stored spells stay in the staff, but only a magic-user can loose them." },
    { answer: "A switch clears prepared spells. Stored spells stay and can be loosed in either class." },
  ],
  "elf-unsafe-switch": [
    { answer: "No. An elf switches only at a safe rest.", basis: NOW },
    { answer: "Yes. The switch takes one round and costs 1 Constitution for good; Jay takes it off on the sheet.", basis: "WW p. 10, optional rule" },
  ],
  "name-level-xp": [
    { answer: "Each level after 9th needs 100,000 more XP than the one before." },
    { answer: "Stop at 9th level until a character gets close.", basis: NOW },
  ],
  "level-hp-current": [
    { answer: "Yes. Current hit points rise by the same amount as the maximum." },
    { answer: "No. Only the maximum rises; current hit points heal as usual.", basis: NOW },
  ],
  "prepare-same-spell": [
    { answer: "Yes. A caster may prepare the same spell in several slots." },
    { answer: "No. Each slot holds a different spell." },
  ],
  "cleric-wis-penalty": [
    { answer: "No. A low Wisdom never takes spells away.", basis: "WW p. 5 names only bonuses" },
    { answer: "Yes. A cleric with Wis 3 to 6 has one fewer 1st level spell per day." },
  ],
  "carry-unusable-gear": [
    { answer: "Yes. Anyone may carry anything. Class limits are about using it, not carrying it." },
    { answer: "No. Only Jay adds gear a class can't use, and the sheet flags it.", basis: NOW },
  ],
  "con-change-hp": [
    { answer: "Yes. Recount maximum hit points with the new modifier for every level." },
    { answer: "No. Maximum hit points stay as rolled.", basis: NOW },
  ],
  "ability-range": [
    { answer: "Yes. Magic can take a score below 3 or above 18." },
    { answer: "No. Scores stay between 3 and 18.", basis: NOW },
  ],
  "hp-below-zero": [
    { answer: "Dead at 0 hit points." },
    { answer: "Out of the fight at 0. Jay decides at the table who lives." },
    { answer: "The sheet just shows the number.", basis: NOW },
  ],
  "mu-combat-rows": [
    { answer: "The 4-6 row. The '5-9' row is a misprint for 7-9, since magic-users improve every 3 levels.", basis: "WW p. 19" },
    { answer: "The 5-9 row, as printed." },
  ],
  "neutral-cleric-fourth": [
    { answer: "Yes. Stop the 4th level hit die roll until the cleric chooses Law or Chaos.", basis: "WW p. 8" },
    { answer: "No. Warn on the sheet, but let the roll happen.", basis: NOW },
  ],
  "drain-xp": [
    { answer: "The least XP needed for the new level." },
    { answer: "Halfway between the new level and the next." },
    { answer: "Jay enters the XP each time.", basis: NOW },
  ],
  "drain-hp-current": [
    { answer: "Yes. Current hit points drop by the same amount." },
    { answer: "Only if they are above the new maximum; then they drop to it." },
    { answer: "No. Current hit points stay as they are.", basis: NOW },
  ],
  "regain-drained-level": [
    { answer: "Yes. Roll a new hit die, like any new level.", basis: NOW },
    { answer: "No. The hit die rolled before the drain comes back." },
  ],
  "large-shield-ac": [
    { answer: "No. A large shield counts as a shield.", basis: NOW },
    { answer: "Yes. A large shield gives 1 more point of armor class than a shield." },
  ],
  "magic-armor-ac": [
    { answer: "No. The AC stays as the table gives it. Attackers take the armor's bonus off their roll.", basis: "Monsters & Treasure p. 30" },
    { answer: "Yes. Magic armor lowers armor class by its bonus. A magic shield stays one blow in three." },
    { answer: "Show both numbers and use the lower one at the table.", basis: NOW },
  ],
  "dart-long-range": [
    { answer: "Yes. Dart long range is 31-45 feet.", basis: "The pattern of the other rows on WW p. 21" },
    { answer: "Keep the ranges as printed and settle overlaps at the table.", basis: NOW },
  ],
  "sling-long-range": [
    { answer: "Yes. Sling long range is 81-160 feet.", basis: "The pattern of the other rows on WW p. 21" },
    { answer: "Keep the ranges as printed and settle overlaps at the table.", basis: NOW },
  ],
  "one-level-per-adventure": [
    { answer: "Yes. No single award gains more than one level.", basis: "Men & Magic p. 18" },
    { answer: "No. The form warns, but any award goes through.", basis: NOW },
  ],
  "starting-magic-items": [
    { answer: "No. New characters start with no magic items. Jay adds any found in play.", basis: NOW },
    { answer: "Yes. Each new character starts with two magic items, and Jay picks them." },
    { answer: "Yes. Each new character starts with two magic items the player picks, and Jay approves them." },
  ],
  "starting-xp": [
    { answer: "No. New characters start at 0 XP.", basis: NOW },
    { answer: "Yes. A new character starts with as much XP as the lowest character in the party." },
  ],
  "staff-carry-over-rest": [
    { answer: "Yes. A stored spell stays until it is used, through any amount of rest.", basis: NOW },
    { answer: "No. Stored spells fade when the magic-user rests and prepares the next day's spells." },
  ],
  "staff-same-spell-twice": [
    { answer: "Yes. Both slots may hold the same spell.", basis: NOW },
    { answer: "No. Each slot must hold a different spell." },
  ],
  "staff-loss": [
    { answer: "Yes. If the staff or wand is broken, stolen or dropped, the stored spells are lost." },
    { answer: "Only if it is broken. A stolen or dropped staff keeps its spells until found." },
    { answer: "Jay decides each time and voids the slot when a spell is lost.", basis: NOW },
  ],
  "elf-wand-int": [
    { answer: "Yes. Elves need an Intelligence bonus (15+) like any magic-user.", basis: NOW },
    { answer: "No. Every elf may store one spell in a staff or wand." },
  ],
  "past-tenth-level": [
    {
      answer:
        "Go past 10th. Magic-users and clerics follow WW pp. 26-27 for spells and hit dice. Saving throws stay at the 10th-level number, and fighting-men and thieves add only hit points.",
    },
    { answer: "Stop at 10th level until a character gets close.", basis: NOW },
  ],
  "greyhawk-spells": [
    { answer: "Yes. The starred spells are open like any other spell on the lists.", basis: NOW },
    { answer: "Magic-users may put them in their spellbooks, but a cleric has a starred spell only when Jay allows it." },
    { answer: "No. A starred spell only when Jay allows it, for example from a scroll or a captured spellbook." },
  ],
  "extension-iii-level": [
    { answer: "6th level, as on the list.", basis: NOW },
    { answer: "7th level, where its description is printed.", basis: "WW p. 48" },
  ],
  "drain-modifiers": [
    { answer: "No. Bonuses and penalties keep coming from the full score while the points come back.", basis: NOW },
    { answer: "Yes. While drained, every bonus and penalty follows the lowered score, and a hit die rolled then uses it." },
  ],
  "temporary-scores": [
    { answer: "No. Bonuses and penalties keep coming from the full score, and drain counts from the full score." },
    {
      answer: "Yes. While a score is changed, every bonus and penalty follows the changed score, and a hit die rolled then uses it. Drain counts from the full score.",
      basis: "What the vault does now (table decision, 30 Nov 2026; WW p. 45: Strength raised to 18 by the spell makes the roll for 18 Strength)",
    },
  ],
  "scroll-spell-lists": [
    { answer: "Jay names the druid, illusionist and missing-level spells.", basis: NOW },
    { answer: "Treat druid scrolls as cleric and illusionist scrolls as magic-user, and roll the spells from the WW lists." },
    { answer: "Roll the scroll again." },
  ],
  "misc-magic-table": [
    { answer: "Any of the five, 1 in 5 each.", basis: NOW },
    { answer: "Table III.E.1 only." },
  ],
  "starting-artifact": [
    { answer: "Yes. The roll stands.", basis: NOW },
    { answer: "No. Roll again on the same table." },
    { answer: "Jay decides each time." },
  ],
  "dmg-unrolled-numbers": [
    { answer: "Jay sets each one from the page.", basis: NOW },
    { answer: "Roll evenly across the printed range, for example 19-24 charges as 18 + 1d6." },
    { answer: "Roll evenly across the printed range, and for the Chime of Opening use the 20 + d6 × 10 as printed." },
  ],
  "starting-cursed-item": [
    { answer: "The player sees what was rolled, and Jay picks a cursed scroll's curse when it is read.", basis: NOW },
    { answer: "Only Jay sees a cursed item's nature; the player's sheet shows what it seems to be." },
  ],
  "starting-magic-sword": [
    { answer: "No. A starting +1 sword is a plain +1 sword, with no alignment or intelligence.", basis: NOW },
    { answer: "Yes. Roll its alignment, Intelligence and egoism as for a found sword.", basis: "Monsters & Treasure pp. 27-29" },
    { answer: "It has the character's alignment and no intelligence." },
  ],
  "minion-limit": [
    { answer: "Yes. A character may have 5 minions, plus or minus the Charisma bonus.", basis: "WW pp. 5-6" },
    { answer: "No. The limit is for specialist retainers. A character may have any number of minions.", basis: NOW },
  ],
  "minion-master-level": [
    { answer: "Yes. Only a character of 4th level or higher may take a minion.", basis: "WW p. 13" },
    { answer: "No. Jay decides at the table; the sheet only notes it.", basis: NOW },
  ],
  "staff-int-drop": [
    { answer: "The extra stored spell is lost at once." },
    { answer: "The stored spell stays until it is released, but no new spell can be loaded past the limit.", basis: NOW },
  ],
  "xp-shares": [
    { answer: "Jay sets each share every time. Split equally is only a shortcut.", basis: NOW },
    { answer: "Equal shares. Every character who took part gets the same part of the whole award. Henchmen and mercenaries take none." },
    { answer: "Equal shares, with each henchman counting as half a share. The henchman's XP is kept off the vault." },
    { answer: "Treasure XP follows each character's own share of the treasure. Monster XP is shared equally among those who fought." },
  ],
  "xp-relative-level": [
    { answer: "No. Every character gets the full value from WW p. 12, whatever their level.", basis: NOW },
    {
      answer: "Yes. Each character's share is multiplied by the dungeon level, or the level of the monster guarding the treasure, divided by the character's level, and never more than 1 for 1.",
      basis: "Men & Magic p. 18",
    },
  ],
  "class-kit-lines": [
    { answer: "Leave them as written, weight unknown. Jay changes them by hand when approving a character.", basis: NOW },
    {
      answer:
        "Hemp rope. One score of bolts and one score of iron sling stones (20 each). A wooden holy symbol. A short sword. Paper, reeds & ink is parchment and ink. Incense, glue and surgical tools stay off the price list: surgical tools 2 units, as on the sheet, the others 0.",
      basis: "The numbers on Jay's sheet: Sword (1) weighs what a short sword does (WW p. 18)",
    },
    {
      answer:
        "Hemp rope. Two scores of bolts and two scores of iron sling stones (40 each). A silver holy symbol. A long sword. Paper, reeds & ink is parchment and ink. Incense, glue and surgical tools stay off the price list, 1 unit each.",
    },
  ],
  "monster-xp-hit-dice": [
    { answer: "Plusses count only from 1 to 8 hit dice, as printed. For a minus, Jay picks the row each time.", basis: NOW },
    { answer: "A plus adds 25 XP at any number of hit dice. A minus takes 25 XP off, so a 1-1 goblin is worth 75." },
    { answer: "A plus adds 25 XP at any number of hit dice. A monster at 1-1 counts as less than 1 hit die (50 XP)." },
  ],
  "part-used-pack-weight": [
    { answer: "A pack weighs its full units until its last piece is used.", basis: NOW },
    {
      answer: "A part-used pack weighs its share of the units, rounded up: 2 days of standard rations weigh 1 unit, 5 days 3.",
      basis: "WW p. 18 gives the pack's units; the share is the pieces left out of the pack",
    },
    { answer: "A part-used pack weighs half its units, rounded up, once half or more of it is gone." },
  ],
  "spell-book-before-casting": [
    { answer: "Yes. The book is a reminder only; spells per day still follow WW pp. 7-8.", basis: NOW },
    {
      answer: "No. Spells of a level can't be prepared until its book or prayer scroll is in the gear.",
      basis: "WW p. 25: spells \"require voluminous written formulae\"",
    },
  ],
  "elf-spell-books": [
    { answer: "No. An elf learns new spells by study and pays nothing.", basis: NOW },
    { answer: "Yes. An elf pays the WW p. 25 cost for each new level of magic-user spells, but carries no book.", basis: "WW p. 10: no physical tome" },
    { answer: "Yes. An elf pays and carries a book like any magic-user." },
  ],
  "starting-spell-books": [
    { answer: "They owe them. Every level of spells is paid for, at creation too.", basis: NOW },
    { answer: "New characters start with the books and scrolls for their starting level. Levels gained in play are paid for." },
    {
      answer: "New characters start with the books and scrolls for their starting level, and so does every character for the levels reached before 28 Dec 2026.",
    },
  ],
};

/** Trims Jay's answer and checks it fits. Throws a message the form shows. */
export function cleanRulingAnswer(raw: string): string {
  const answer = raw.replace(/\r\n/g, "\n").trim();
  if (!answer) throw new Error("Write an answer, or pick one of the examples.");
  if (answer.length > RULING_ANSWER_MAX) throw new Error(`Keep the answer to ${RULING_ANSWER_MAX.toLocaleString("en-US")} characters.`);
  return answer;
}
