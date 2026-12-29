# Eris Vault

Character keeper for one private OD&D table playing the Planet Eris campaign. Players build and manage characters; the GM (Jay) approves them; Lars is the admin.

Live: https://eris.myconoid.com (also https://web-production-9dfd2.up.railway.app) · Repo: github.com/lars-v/eris-vault (private) · Hosting: Railway project `eris-vault` (web service + Postgres).

@AGENTS.md

## The one rule: follow the books, never invent

Every game mechanic in this app must come from the campaign sources, in this order:

1. **Jay's rulings** (the `rulings` table, seeded in `scripts/migrate.mjs`).
2. **Woundwort's Warren** (WW), the Planet Eris house rules. It wins wherever it covers a topic. Page numbers are the printed ones in the repo's `Planet Eris House Rules - Woundwort's Warren.pdf`, the edition of 28 Nov 2026 (78 PDF pages; printed page = PDF page - 1). Earlier copies number pages differently from p. 17 on, so check a page against that file before citing it.
3. **Men & Magic** (M&M) and the other "brown books" for everything else.
4. **Planet Eris Gazetteer** for setting words only (names, places, gods). It is not a rules source.

- Cite the page in a comment or `*_SOURCE` constant next to every rule (e.g. `// WW p. 6`).
- If the books are silent, ambiguous or optional ("at the referee's discretion"), do not pick an answer. Add a `pending` entry to the rulings seed in `scripts/migrate.mjs` and leave the behavior open for Jay.
- Unknown values stay unknown. Item encumbrance (WW p. 18) is printed as dots that the text copy loses; `CATALOG[].enc` was read from the page image (dot = 1 unit, circle = 0). An imported item with no weight entered keeps `inventory.enc_units = null` and the encumbrance total says it is a floor. Never fill unknowns with guesses.
- Flag conflicts in imported sheets (see `importFlags`) instead of silently correcting them.
- Only the four races with rules: human, dwarf, elf, halfling.

## Commands

```bash
npm run dev          # local dev, needs DATABASE_URL
npm run build
npm test             # vitest, unit tests in tests/
npm run typecheck
npm run lint
npm run db:generate  # drizzle-kit: new SQL migration from src/db/schema.ts
npm run migrate      # apply migrations + seed rulings (also runs on every `npm start`)
```

Local Postgres for browser testing: any Postgres works; set `DATABASE_URL` plus dummy `AUTH_SECRET`, `AUTH_GITHUB_ID/SECRET`, `ADMIN_GITHUB_IDS`, `AUTH_URL=http://localhost:3000`. Seed users and `session` rows directly and set the `authjs.session-token` cookie to sign in as them (Playwright).

## Stack and layout

- Next.js 16 App Router, React 19, TypeScript, Tailwind v4 (`@theme` tokens in `src/app/globals.css`), self-hosted OFL fonts in `src/fonts`.
  - Color schemes: players pick one on `/account` (`profiles.color_scheme`, mirrored to the `eris-scheme` cookie). Eris lives in `@theme`; the others in `src/lib/schemes.ts` replace the same variables via `<html data-scheme>`. Use color tokens, never hex classes (lint blocks them); `tests/schemes.test.ts` checks contrast for every scheme.
  - Next 16: `params`, `searchParams`, `headers()` are Promises; middleware is called "proxy"; no `cacheComponents`. Check `node_modules/next/dist/docs/` before using an API you're unsure of.
- Auth.js v5 (`next-auth@5.0.0-beta.32`, pinned) with the Drizzle adapter and database sessions: `src/auth.ts`.
  - GitHub always; Google when its keys exist. GitHub emails must be verified (checked in the `signIn` callback).
  - The signing secret is generated on first boot by `scripts/migrate.mjs` and stored in `app_settings`; an `AUTH_SECRET` env var overrides it.
- Drizzle ORM + `postgres` driver: schema `src/db/schema.ts`, migrations `drizzle/`.
- `src/lib/session.ts`: the only place pages and actions learn who is asking (`requireUser`, `requireStaff`, `requireAdmin`).
- `src/lib/roles.ts`: the permission matrix (`can.*`). Admins come from `ADMIN_GITHUB_IDS` (GitHub numeric IDs) on Railway and can't be changed in the app.
- `src/lib/rules/`: pure rules modules, each citing its source. Keep them pure and tested.
  - `abilities.ts` (WW p. 5), `advancement.ts` (WW pp. 7-10), `encumbrance.ts` (WW pp. 16, 60), `dice.ts` (WW pp. 5-6, M&M p. 10), `equipment.ts` (WW p. 17 price list; class limits WW p. 9, M&M pp. 6, 8), `spells.ts` (spells per day WW pp. 5, 7-8, with pp. 26-27 past 10th; lists WW pp. 28-29, where starred Greyhawk spells are marked, pending greyhawk-spells, and a chaotic cleric casts the underlined ones reversed; clerics have the whole list, magic-users prepare from `characters.spellbook`, which players edit freely, rulings cleric-all-spells and magic-user-spellbook), `combat.ts` (to hit WW pp. 19-20), `weapons.ts` (the weapon table, WW p. 21, with Strength and Dexterity WW p. 5, halflings p. 10, magic weapons M&T pp. 30-31; every row lists the parts of its to hit and damage for the weapon window, `characters/[id]/WeaponWindow.tsx`, which a weapon's name opens in the table and the gear list), `armor.ts` (armor class WW pp. 5, 9, 17, 19; magic armor M&T p. 30), `thief.ts` (thief skills WW p. 9), `turning.ts` (affecting undead WW p. 8), `levelup.ts` (what a new level changes, built from the others), `xp-award.ts` (what an adventure is worth for Jay's award page: monsters and treasure WW pp. 11-12, coins p. 58, in hundredths of an XP; pending xp-shares, xp-relative-level, monster-xp-hit-dice), `drain.ts` (Jay takes back levels given by mistake; the campaign has no level drain, Jay's ruling), `energy-drain.ts` (undead drain Strength and Constitution, WW p. 56; kept in `characters.str_drained` and `con_drained` beside the scores, entered like hit points; pending drain-modifiers), `temporary.ts` (a score changed for a time, like a Strength spell, WW p. 45: rows in `temporary_changes` beside the score, added and ended on the sheet, every change audited, the player's too; the changed score stays within 3 to 18, Jay's ruling ability-range; table decision temporary-scores: every bonus and penalty follows the changed score, so the sheet, party page and actions read `bonusScores`, and a hit die rolled meanwhile uses it, while drain still counts from the full score), `staff.ts` (spells stored in a magic-user's staff or wand, WW pp. 5, 7; events in the insert-only `stored_spell_events`), `spell-text.ts` (spell descriptions as printed, WW pp. 30-54, with the notes from pp. 25, 28-29 and 47, served by `/api/spells/[key]` to signed-in players and opened by tapping a spell name; client code imports only its types), `creation.ts`, `names.ts` (Gazetteer word lists for random buttons).
  - `supplies.ts` (gear used up in play, counted by the piece from the WW p. 17 packs: rations 7 days, torches 6, arrows 20 and so on, in `SUPPLIES`; `inventory.quantity` still counts packs and `inventory.used` the pieces taken from the opened one, so encumbrance is unchanged and a part-used pack weighs in full, pending part-used-pack-weight; items off the price list count one piece each when `inventory.consumable` is set. The books never say how fast anything goes, so the vault only records what the player says was used. The Use window is `characters/[id]/SupplyUse.tsx` (`useItem`, `setItemLeft` in `gear-actions.ts`; using the last piece removes the item), shown in the gear list's Supplies group, beside a bow's arrows on the weapon table, and summed on the Gear tab's Supplies card and as food on `/party`). `e2e/supplies.mjs` checks it in the browser.
  - `spell-books.ts` (the spellbook or prayer scroll for each new level of spells, WW p. 25: 2,000 gp for 1st level spells, doubling to 64,000 for 6th; a magic-user's 1st-level book comes with the class, a cleric's limited scroll at 1st level is given and the complete 1st-level scroll is bought at 2nd; Jay's ruling spell-book-costs: a spellbook weighs 1 unit, a prayer scroll nothing. A bought book is an `inventory` row with `spell_book_level` set. The Spells tab's card `characters/[id]/SpellBooksPanel.tsx` lists what is still to buy (the tab says so in amber), and Pay (`buySpellBook` in `characters/spell-book-actions.ts`, like coins: the player once approved, Jay once submitted) takes the gold and adds the book; Jay can add one without payment; every purchase is audited, the player's too. The level-up box names each new book. Nothing waits for a book yet: pending spell-book-before-casting, elf-spell-books, starting-spell-books). `e2e/spell-books.mjs` checks it in the browser.
  - `elf.ts` (an elf's two class records, the XP split and switching, WW p. 10; Jay's ruling elf-second-class-hp, table decision elf-starting-xp; pending elf-switch-wounds, elf-switch-spells, elf-unsafe-switch), `race.ts` (racial features in words for the sheet's race panel, WW pp. 9-10, 60, M&M p. 7).
  - `minions.ts` (one character serving another, a retainer in WW pp. 12-15: `characters.master_id` and `loyalty`; loyalty starts at the master's Charisma bonus, WW pp. 6, 14-15, and the Retainer Loyalty Table names it; pending minion-limit, minion-master-level). The sheet's Minions panel and `characters/minion-actions.ts`.
  - `starting-items.ts` (a new character's one magic item, step 6 of the wizard: a +1 weapon, armor or shield the class may use, a treasure map, a roll on the DMG scrolls or miscellaneous magic table, or none; Jay's rulings starting-magic-items and starting-magic-item-list, table decision starting-magic-item-opt-out; kept in `characters.starting_item`, `starting_item_roll_id` and `starting_item_inventory_id`; pending starting-magic-sword). `dmg-tables.ts` holds the DMG tables it rolls on (Scrolls p. 121, Miscellaneous Magic III.E.1-5 and Special pp. 122-124, and in `VARIANTS` the type rolls from the item descriptions, pp. 137-155; `JAY_SETS` names items whose counts or charges have no die, which Jay sets), transcribed from the page images of `AD&D Dungeon Masters Guide.pdf` in the repo root (gitignored like the other books; printed page = PDF page - 1). `starting-rolls.ts` rolls them server-side, one `rolls` row per pick (pending scroll-spell-lists, misc-magic-table, starting-artifact, starting-cursed-item).
  - `class-kits.ts` (Jay's class kits of 10 Dec 2026, one per class, transcribed from Jay's sheet: step 5 of the wizard has a button for each class the character has, so an elf has two, and `takeClassKit` checks the class. Like Random basic kit, a kit replaces the price-list items and an earlier kit's lines. A line that isn't plainly one price-list item goes on as written with its weight unknown, pending class-kit-lines; `inventory.class_kit` marks the rows a kit added so the next kit replaces them). `e2e/class-kits.mjs` checks it in the browser.
- `src/app/(app)/characters/actions.ts`: creation wizard and GM server actions. Player-facing actions go through `guard()`, which sends rule errors back to the build page as `?error=`.
- The sheet (`characters/[id]/page.tsx`) is a header, a strip of tiles, and tabs.
  - The strip stays on top while the page scrolls: hit points (`HitPointsPanel`), then armor class, saving throw, move and XP (`characters/[id]/Vitals.tsx`). Armor class and saving throw open their full panel in a window. Move opens the gear tab and XP the levels tab. Below `lg` the tiles show the figure only, and the XP bar sits in the header.
  - `src/lib/sheet-tabs.ts` (pure, tested) decides which tabs a sheet has: Play (weapons, roll to hit, thief skills, turning, race, abilities, energy drain, temporary changes), Spells (prepared spells beside the spellbook or cleric list, then the spell staff), Gear and coins, Levels, Notes and minions (with uploaded sheets), Rolls, and GM for Jay and admins.
  - `characters/[id]/SheetTabs.tsx` is the client side. Every tab's panels are rendered and the closed ones hidden, so forms keep what was typed. The open tab is kept in the address as `?tab=`. On a phone the tabs are the bottom bar (`<Nav tabbar={false}>` leaves the app's own bar out); past five tabs the last ones share More.
  - Check staff-only panels on the server (`{staff && ...}`), not only in `TabPanel`: what a client component is handed reaches the browser even when it shows none of it.
  - The Gear and coins tab has Coins, Encumbrance and Supplies side by side, then the Gear panel (`characters/[id]/GearPanel.tsx`, actions in `characters/gear-actions.ts`). It lists items grouped by `src/lib/gear-groups.ts`, each group with its carried units, flowing into two or three columns as the screen widens. Its Add gear dialog adds several price-list items at once (`addCatalogItems`, all or none); it and the wizard's Choose gear dialog share `characters/PriceList.tsx`.
- `e2e/`: browser checks run by hand against a local build with seeded sessions, never in `npm test` (for example `e2e/spell-staff.mjs`, `e2e/rulings-17-nov.mjs`). A panel in a closed tab is hidden, so a script opens the sheet with `?tab=` or clicks the tab first.
- `src/lib/sheets.ts` reads uploaded sheets (fillable Planet Eris or OD&D PDF) into a draft; `src/lib/rules/import.ts` checks an imported character and returns `importFlags`. Uploads live in `sheet_uploads` (file kept for Jay, served by `/api/sheets/[id]` to the owner and staff). Imports go straight to "submitted" with `source = 'sheet-import'`, write no rolls, and players can't open the build wizard on them.
- Pages: `/party`, `/characters/new`, `/characters/import`, `/characters/import/[uploadId]`, `/characters/[id]`, `/characters/[id]/build`, `/rolls`, `/account`, `/gm`, `/gm/xp`, `/admin`, `/claim`, `/privacy`.

## Invariants (don't break these)

- **The server rolls every die** (`node:crypto` `randomInt`), and every roll is written to `rolls` before it touches a character. `rolls`, `audit_log` and `stored_spell_events` are insert-only, enforced by database triggers (`drizzle/0001_insert_only_tables.sql`, `drizzle/0013_spell_staff.sql`). Never update or delete them, and never add a code path that lets a client choose a result.
- One ability set per character. Re-rolls only through a GM/admin grant (`roll_grants`); the replaced roll stays in the log.
- Random buttons for player choices (name, race, class, alignment, patron, arrangement, kit) only fill the form, must respect the rules for the choices already made, and are not logged as rolls.
- A starting item that isn't rolled can be changed while the character is in the wizard (the item it added comes off the gear list). A rolled one is final; Jay changes the gear by hand.
- Players use the build wizard on their own characters until Jay approves them (draft or submitted, `can.editCoreStats`); Jay and admins on any. Once a character has left draft, each wizard change writes `character.edited` to `audit_log` so Jay sees it.
- Abilities, race and class lock once hit points are rolled. The one exception: Jay or an admin can set abilities, maximum hit points, XP, name, alignment and patron by hand on a submitted or approved character (`overrideStats` in `src/app/(app)/characters/stat-actions.ts`). It needs a reason, writes `character.override` to `audit_log`, leaves the rolls alone, and marks hand-set abilities and maximum hit points in `characters.manual_fields`. Race and class still can't change.
- Players track current hit points, coins, energy drain, scores changed for a time and XP on approved characters; Jay and admins on submitted ones too (`changeHitPoints`, `setCoins`, `changeDrain`, `addTemporaryChange` and `endTemporaryChange`, `setXp` via `can.editXp`: the XP earned added to the total, or a new total typed on the sheet). Every XP change and every change to a score for a time is audited, the player's too. Taking levels away stays GM-only. Jay and admins also award an adventure's XP to several characters at once on `/gm/xp` (`awardXp`): all or nothing, never more than the adventure is worth or more than one level per award (ruling one-level-per-adventure), audited as `character.xp_awarded` for each character and `xp.award` for the whole, which the page lists. Drafts belong to the wizard.
- Hit points belong to a class: `character_classes.hp_max`, `hp_current` and `hp_roll_id` (an elf keeps them per class, WW p. 10). A database trigger (`drizzle/0018_class_hit_points.sql`) copies the active class's three values to `characters`, so lists read one row. Write the class row, never `characters.hp_*`.
- An elf has two `character_classes` rows, fighting-man and magic-user, with exactly one `active` (unique index). An elf imported from a sheet, or made before 27 Nov 2026, has one until the second is added at step 2 of the wizard. Each class rolls its own 1st-level hit points. The player shares the 5,000 starting XP at step 2. Switching is `switchClass` on the sheet (the player once approved, Jay and admins once submitted) and always writes `character.class_switched` to `audit_log`.
- Nothing that references users is hard-deleted: characters are soft-deleted (`deleted_at`); duplicate accounts are merged (`profiles.status = 'merged'`).
- Minions: a player pairs two of their own characters, Jay and admins any two (`can.assignMinion`); the player of either side, Jay or an admin lets one go; only Jay and admins change loyalty afterwards. Every change writes `minion.*` to `audit_log`, the player's too. No loops (checked under an advisory lock), a character serving someone is let go before it serves another, and deleting a master lets its minions go.
- Every GM and admin action writes `audit_log` via `writeAudit`; Jay can read it.

## Deploying

Push to `main` on GitHub and Railway deploys automatically; migrations run at start. Check with `railway deployment list --service web` and `/api/health`. Railway variables: `DATABASE_URL`, `PORT=3000`, `ADMIN_GITHUB_IDS`, `AUTH_URL` (the public https URL; GitHub sign-in fails without it), `AUTH_GITHUB_ID/SECRET`, `AUTH_GOOGLE_ID/SECRET`.

Secrets are pasted by Lars, never by an agent. Don't print, log or commit them.

## Writing style for UI copy and docs

Plain, short sentences. No em dashes or double dashes. Name the source page when a screen states a rule.
