/**
 * What's new on the vault, for the table: the /whats-new page reads this.
 * Newest first. Plain, short sentences, written for players and Jay; name
 * the source page when a line states a rule.
 */
export type ChangelogSection = { heading: string; text?: string[]; points?: string[] };
export type ChangelogEntry = { date: string; title: string; sections: ChangelogSection[]; footer?: string };

export const CHANGELOG: ChangelogEntry[] = [
  {
    date: "2026-12-28",
    title: "Taking a character Jay made",
    sections: [
      {
        heading: "",
        text: [
          "Any character Jay made is free for a player to take. It shows as “Free to take” on the party page and on its sheet.",
        ],
        points: [
          "Open the character and press Take this character. It becomes yours to play, like one you made. No need to ask Jay first.",
          "The first player to take it gets it. Nobody can take it from you after that.",
          "If you took one by mistake, ask Jay. He can give it to someone else.",
        ],
      },
    ],
  },
  {
    date: "2026-12-28",
    title: "Changing scores and undoing changes",
    sections: [
      {
        heading: "Changing a score",
        text: ["On the Play tab, tap any score under Abilities. Use − and + to set the change, then pick one:"],
        points: [
          "For a time: a spell, a curse, a potion. Say what caused it. It stays in force until you end it in the Temporary changes panel.",
          "For good: the score itself changes. Say why. The score is marked “set by hand”, and Jay sees the change in his log.",
        ],
      },
      {
        heading: "",
        text: [
          "Before you save, the window lists what the new score changes, such as your bonus, to hit and damage, or armor class (WW p. 5). Scores stay between 3 and 18. If Constitution changes for good and the bonus moves, maximum hit points are recounted for every level (Jay's ruling). If your character came from an uploaded sheet, ask Jay to make that change.",
        ],
      },
      {
        heading: "Undo",
        text: [
          "The Rolls tab on a character is now History. It lists recent changes to hit points, coins, XP, energy drain, scores and supplies, each with an Undo button.",
        ],
        points: [
          "Undo takes back what the change did, from where things stand now. Undoing 5 damage heals 5, even if you've been hurt since.",
          "You can undo your own changes. Jay can undo anyone's.",
          "A change can be undone once.",
          "Dice rolls and levels stay final. Ask Jay if one of those needs fixing.",
        ],
      },
    ],
    footer: "All of this works on approved characters.",
  },
  {
    date: "2026-12-28",
    title: "Spellbooks and prayer scrolls",
    sections: [
      {
        heading: "",
        text: [
          "Magic-users and clerics pay for the book or prayer scroll of each new level of spells (WW p. 25, Jay's ruling). Magic-users usually buy tomes from a higher level magic-user. Clerics make an offering to their church or temple.",
        ],
        points: [
          "1st level spells: 2,000 gp",
          "2nd level spells: 4,000 gp",
          "3rd level spells: 8,000 gp",
          "4th level spells: 16,000 gp",
          "5th level spells: 32,000 gp",
          "6th level spells: 64,000 gp",
        ],
      },
      {
        heading: "",
        text: [
          "A magic-user starts with the 1st-level spellbook. A cleric buys the complete 1st-level prayer scroll on reaching 2nd level.",
        ],
      },
      {
        heading: "On the sheet",
        points: [
          "The Spells tab says in amber when a book or scroll is still to buy. The card at the top of the tab lists each one and what it costs.",
          "Pay takes the gold and puts the book in your gear. Each spellbook weighs 1 unit. Prayer scrolls weigh nothing (Jay's ruling).",
          "When you reach a new level, the level-up box names any new book and its cost.",
          "Paid in treasure, or found a book? Ask Jay to add it without taking gold.",
        ],
      },
      {
        heading: "Still up to Jay",
        points: [
          "Whether you can cast a level's spells before you have its book. For now it's only a reminder.",
          "Whether elves pay. An elf needs no tome (WW p. 10), so for now elves aren't asked.",
          "Whether books for levels you started with, or reached before today, are owed. For now they are listed.",
        ],
      },
    ],
    footer: "Paying works on approved characters.",
  },
];
