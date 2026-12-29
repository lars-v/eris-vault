/**
 * The tabs of the character sheet. The numbers looked at every round (hit
 * points, armor class, saving throw, move, XP) stay above them; each tab holds
 * one part of the rest. Display only: no game rule depends on them.
 */
export const TAB_IDS = ["play", "spells", "gear", "levels", "notes", "rolls", "gm"] as const;
export type TabId = (typeof TAB_IDS)[number];

export type SheetTab = {
  id: TabId;
  /** On the tab bar of a wide screen. */
  label: string;
  /** Under the icon on a phone. */
  short: string;
  /** A count or a word after the label: "13", "1 flag", "Level up". */
  note?: string;
  /** Set when the note asks for attention. */
  tone?: "amber";
};

/** What the page knows about the character and the viewer that decides the tabs. */
export type SheetTabFacts = {
  /** The character casts spells or has a spell staff. */
  spells: boolean;
  /** The levels panel shows: a class is chosen and the character has left draft. */
  levels: boolean;
  /** A class has a new level whose hit points wait to be rolled. */
  levelUp: boolean;
  /** Spellbooks or prayer scrolls still to buy for the levels of spells reached (WW p. 25). */
  booksOwed: number;
  /** A cleric's are prayer scrolls, a magic-user's spellbooks. */
  scrolls: boolean;
  /** Notes, minions, an uploaded sheet or import flags to show under Notes. */
  notes: boolean;
  /** The minions panel shows, so the tab names it. */
  minions: boolean;
  /** Jay and admins. */
  gm: boolean;
  items: number;
  /** Import flags waiting for Jay. Counted on the GM tab. */
  flags: number;
};

/** The tabs this sheet has, in order. Play, gear and history are always there. */
export function sheetTabs(f: SheetTabFacts): SheetTab[] {
  const tabs: (SheetTab | false)[] = [
    { id: "play", label: "Play", short: "Play" },
    f.spells && {
      id: "spells",
      label: "Spells",
      short: "Spells",
      ...(f.booksOwed > 0
        ? { note: `${f.booksOwed > 1 ? `${f.booksOwed} ` : ""}${f.scrolls ? "scroll" : "book"}${f.booksOwed > 1 ? "s" : ""} to buy`, tone: "amber" as const }
        : {}),
    },
    { id: "gear", label: "Gear and coins", short: "Gear", note: String(f.items) },
    f.levels && { id: "levels", label: "Levels", short: "Levels", ...(f.levelUp ? { note: "Level up", tone: "amber" as const } : {}) },
    f.notes && { id: "notes", label: f.minions ? "Notes and minions" : "Notes", short: "Notes" },
    // The sheet's changes, each with Undo, then the dice rolls. The id stays "rolls" so old links still open it.
    { id: "rolls", label: "History", short: "History" },
    f.gm && {
      id: "gm",
      label: "GM",
      short: "GM",
      ...(f.flags > 0 ? { note: `${f.flags} flag${f.flags === 1 ? "" : "s"}`, tone: "amber" as const } : {}),
    },
  ];
  return tabs.filter((t): t is SheetTab => t !== false);
}

/** The tab a `?tab=` value names, or the first tab when it names none this sheet has. */
export function parseTab(value: string | undefined, tabs: SheetTab[]): TabId {
  return tabs.find((t) => t.id === value)?.id ?? tabs[0].id;
}

/** How many buttons fit on a phone's tab bar. */
export const PHONE_BAR = 5;

/**
 * A phone's tab bar: every tab when they fit, else the first four and a "More"
 * button for the rest, whose panels then show together.
 */
export function phoneBar(tabs: SheetTab[]): { bar: SheetTab[]; more: SheetTab[] } {
  if (tabs.length <= PHONE_BAR) return { bar: tabs, more: [] };
  return { bar: tabs.slice(0, PHONE_BAR - 1), more: tabs.slice(PHONE_BAR - 1) };
}
