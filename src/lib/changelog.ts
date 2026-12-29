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
];
