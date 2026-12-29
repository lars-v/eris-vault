import { notFound } from "next/navigation";
import { Nav } from "@/components/Nav";
import { getCharacter, listPeople, minionChoices, rulingsByKey, sheetHistory, sheetsForCharacter, statOverrides } from "@/lib/queries";
import { ABILITIES, abilityModifier } from "@/lib/rules/abilities";
import { armorClass } from "@/lib/rules/armor";
import { cappedLevelFor, CLASS_NAMES, countedHpLevel, levelsToRoll, maxLevel } from "@/lib/rules/advancement";
import { CATALOG, catalogItem, classAllows, type Wielder } from "@/lib/rules/equipment";
import { canUndo, describeChange, readDetail } from "@/lib/rules/history";
import { overrideOpen, playStateOpen } from "@/lib/rules/overrides";
import { nextSpellBook, spellBookState } from "@/lib/rules/spell-books";
import { castsSpells } from "@/lib/rules/spells";
import { staffCapacity } from "@/lib/rules/staff";
import { ammoFor, supplyOf } from "@/lib/rules/supplies";
import { amountsFor, bonusScores } from "@/lib/rules/temporary";
import { weaponTable } from "@/lib/rules/weapons";
import { can } from "@/lib/roles";
import { isStaffAccount, requireUser } from "@/lib/session";
import { parseTab, sheetTabs } from "@/lib/sheet-tabs";
import { CombatPanel } from "./CombatPanel";
import type { PriceRow } from "../PriceList";
import { GearPanel, type GearItem } from "./GearPanel";
import { GmToolsPanel } from "./GmToolsPanel";
import { HistoryPanel, type HistoryRow } from "./HistoryPanel";
import { LevelPanel } from "./LevelPanel";
import { hasMinionPanel, MINION_RULINGS, MinionsPanel } from "./MinionsPanel";
import { NotesPanel } from "./NotesPanel";
import { CoinsPanel, EnergyDrainPanel, HitPointsPanel, TemporaryChangesPanel } from "./PlayStatePanels";
import { SheetHeader } from "./SheetHeader";
import { AbilitiesPanel, ELF_RULINGS, EncumbrancePanel, ImportFlagsPanel, RacePanel, RollsPanel, UploadedSheetsPanel } from "./SheetPanels";
import { PhoneTabBar, SheetTabs, TabBar, TabPanel, TabsAnchor } from "./SheetTabs";
import { SPELL_BOOK_RULINGS, SpellBooksPanel } from "./SpellBooksPanel";
import { SpellsPanel } from "./SpellsPanel";
import { SpellStaffPanel, STAFF_RULINGS } from "./SpellStaffPanel";
import { SuppliesPanel } from "./SuppliesPanel";
import type { SupplyTarget } from "./SupplyUse";
import { ArmorVital, MoveVital, SaveVital, XpVital } from "./Vitals";

/**
 * The character sheet. Layout, top to bottom:
 * a band with the header (with Edit and Approve), then the numbers looked at
 * every round (hit points, armor class, saving throw, move, XP) and the tabs,
 * which stay pinned to the top of the screen while the page scrolls. Under
 * them, one tab at a time (src/lib/sheet-tabs.ts):
 * Play (fighting, skills, abilities, race), Spells, Gear and coins, Levels,
 * Notes (with minions and the uploaded sheet), History (the changes, each
 * with Undo, then the rolls), and GM for Jay and admins. On a phone the tabs are a bar at the bottom of the screen.
 */
export default async function CharacterPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; tab?: string }>;
}) {
  const viewer = await requireUser();
  const { id } = await params;
  const { error, tab } = await searchParams;
  const c = await getCharacter(id);
  if (!c) notFound();

  const active = c.classes.find((k) => k.active) ?? c.classes[0];
  // The scores bonuses and penalties come from: with changes for a time (table decision temporary-scores).
  const b = bonusScores(c, c.tempChanges);
  const lvl = active ? cappedLevelFor(c.race, active.class, active.xp) : null;
  const staff = can.approve(viewer);
  const isOwner = c.ownerId === viewer.userId;
  // Imported characters have no app rolls, so only Jay and admins open the build page for them.
  const imported = c.source !== "app";
  const canBuild = can.editCoreStats(viewer, c) && (!imported || staff);
  // Hit points and coins: the player once approved, Jay and admins once submitted.
  const canPlay = can.editPlayState(viewer, c) && playStateOpen(c.status, staff);
  const canNotes = can.editPlayState(viewer, c);
  const canOverride = can.overrideStats(viewer) && overrideOpen(c.status);

  // The spell staff or wand (WW pp. 5, 7): shown while the character can store
  // spells, has a staff set, or has ever stored one.
  const staffCap = staffCapacity(c.classes.map((k) => k.class), b.int);
  const showStaff = staffCap > 0 || c.items.some((i) => i.isSpellFocus) || c.staffEvents.length > 0;

  // Scores changed for a time (src/lib/rules/temporary.ts): tracked like energy drain.
  const inPlay = c.status === "submitted" || c.status === "approved";
  const showTemp = inPlay && c.tempChanges.length > 0;

  // Spellbooks and prayer scrolls for each level of spells (WW p. 25, Jay's ruling spell-book-costs).
  const casterClass = active && lvl && castsSpells(active.class) ? active.class : null;
  const books =
    casterClass && lvl ? spellBookState(c.race, casterClass, lvl.level, b.wis, c.items.map((i) => i.spellBookLevel)) : null;
  const nextBook = casterClass && lvl ? nextSpellBook(c.race, casterClass, lvl.level, b.wis, maxLevel(c.race, casterClass)) : null;

  // Minions (WW pp. 12-15): a player pairs their own characters, Jay and admins any two (can.assignMinion).
  const canPair = staff || isOwner;
  const [sheets, overrides, staffRulings, elfRulings, choices, bookRulings, history, ownerIsStaff, people] = await Promise.all([
    staff || isOwner ? sheetsForCharacter(c.id) : [],
    // Who set abilities or maximum hit points by hand. The reason shows to the player and staff.
    c.manualFields.length > 0 ? statOverrides(c.id) : [],
    showStaff ? rulingsByKey(STAFF_RULINGS) : [],
    c.race === "elf" ? rulingsByKey(ELF_RULINGS) : [],
    canPair ? minionChoices(c, { userId: viewer.userId, staff }) : null,
    books ? rulingsByKey(SPELL_BOOK_RULINGS) : [],
    sheetHistory(c.id),
    // A character on Jay's or an admin's account is free for a player to take (owner-actions.ts).
    isStaffAccount(c.ownerId),
    staff ? listPeople() : [],
  ]);
  const accounts = people
    .filter((p) => p.status === "active")
    .map((p) => ({ userId: p.userId, name: p.name, role: p.role }));
  // The sheet's changes, each with Undo for whoever made it and for Jay (src/lib/rules/history.ts).
  const canChange = can.editPlayState(viewer, c) || can.editGear(viewer, c);
  const historyRows: HistoryRow[] = history.map((h) => {
    const own = describeChange(readDetail(h.kind, h.detail));
    const first = h.originalKind && h.originalDetail ? describeChange(readDetail(h.originalKind, h.originalDetail)) : null;
    return {
      id: h.id,
      what: h.undoes ? `Undid: ${first?.what ?? own.what}` : own.what,
      values: own.values,
      by: h.userName,
      at: h.createdAt.toISOString(),
      isUndo: h.undoes !== null,
      undone: h.undoneBy !== null,
      undoneBy: h.undoneByName,
      canUndo: canChange && canUndo(h, { userId: viewer.userId, staff }),
    };
  });
  const showMinions = hasMinionPanel(c, choices);
  const minionRulings = showMinions ? await rulingsByKey(MINION_RULINGS) : [];
  // An elf keeps hit points per class (WW p. 10): the panel shows the class played, and the other's below.
  const elfClasses = c.classes.length > 1;
  const handSetNote = (fields: readonly string[]) => {
    const o = overrides.find((x) => x.fields.some((f) => fields.includes(f)));
    if (!o) return null;
    return (
      <p className="text-xs text-amber">
        Set by hand by {o.actorName ?? "Jay"} on {o.createdAt.toISOString().slice(0, 10)}
        {(staff || isOwner) && o.reason ? `: ${o.reason}` : "."}
      </p>
    );
  };

  // Class limits on price-list gear (WW p. 9, M&M pp. 6, 8), shown on the item and in the add list.
  const wielder: Wielder | null = active ? { cls: active.class, race: c.race, int: b.int } : null;
  const limitFor = (key: string | null) => {
    const entry = key ? catalogItem(key) : undefined;
    if (!entry || !wielder) return null;
    const allowed = classAllows(wielder, entry);
    return allowed.ok ? null : allowed.why;
  };
  // Carried weapons with to hit and damage (WW pp. 5, 21): the Weapons card on the Play tab, and the window a weapon's name opens.
  const weapons = weaponTable(c.items, { str: b.str, dex: b.dex, race: c.race, wielder });
  const gearItems: GearItem[] = c.items.map((i) => ({
    id: i.id,
    name: i.name,
    kind: i.kind,
    quantity: i.quantity,
    encUnits: i.encUnits,
    isMagic: i.isMagic,
    location: i.location,
    isSpellFocus: i.isSpellFocus === true,
    warn: i.isMagic ? null : limitFor(i.catalogKey),
    notes: i.notes,
    starting: i.id === c.startingItemInventoryId,
    weapon: weapons.weapons.find((w) => w.itemId === i.id) ?? null,
    supply: supplyOf(i),
    used: i.used,
    offList: i.catalogKey === null,
  }));
  // What each carried weapon shoots or throws, with what's left (WW pp. 17, 21): a bow's arrows, a set of darts itself.
  const supplyTarget = (i: (typeof c.items)[number]): SupplyTarget[] => {
    const supply = supplyOf(i);
    return supply ? [{ itemId: i.id, name: i.name, quantity: i.quantity, used: i.used, supply }] : [];
  };
  const ammo: Record<string, SupplyTarget[]> = {};
  for (const w of weapons.weapons) {
    const item = c.items.find((i) => i.id === w.itemId);
    const key = w.rows[0]?.key;
    if (!item || !key) continue;
    ammo[item.id] = [...supplyTarget(item), ...ammoFor(key, c.items).flatMap(supplyTarget)];
  }
  const gearCatalog: PriceRow[] = CATALOG.map((i) => ({
    key: i.key,
    name: i.name,
    category: i.category,
    cost: i.cost,
    costGp: i.costGp,
    enc: i.enc,
    why: limitFor(i.key),
  }));

  const bookPanel =
    casterClass && books ? (
      <SpellBooksPanel
        id={c.id}
        cls={casterClass}
        isElf={c.race === "elf"}
        state={books}
        next={nextBook}
        gp={c.coinsGp}
        canBuy={canPlay}
        staff={staff}
        rulings={bookRulings}
      />
    ) : null;
  const booksFirst = Boolean(books && books.owed.length > 0);

  // Import flags are for Jay's review: at the top of Play for him and the player while the
  // character waits on him. Jay always has them on his own tab; everyone else under Notes otherwise.
  const flags = c.importFlags.length > 0 ? <ImportFlagsPanel flags={c.importFlags} /> : null;
  const flagsFirst = c.status === "submitted" && (staff || isOwner);
  const flagsInNotes = flags !== null && !staff && !flagsFirst;

  // Which tabs this sheet has (src/lib/sheet-tabs.ts).
  const casts = Boolean(active && lvl && castsSpells(active.class));
  const showSpells = Boolean(active) && (casts || showStaff);
  const showLevels = Boolean(active) && inPlay;
  // A class with a new level whose hit points wait to be rolled, worked out as the levels panel does.
  const levelUp =
    showLevels &&
    c.classes.some((k) => {
      const rolled = c.levelDice.filter((d) => d.class === k.class && !d.lostAt).map((d) => d.level);
      return levelsToRoll(c.race, k.class, k.xp, countedHpLevel(k.hpMax !== null, k.baseHpLevel, rolled)).length > 0;
    });
  const showNotes = Boolean(c.notes) || canNotes;
  // What the race brings: under the fighting cards, whose column is the shorter one. Humans have no panel.
  const race = (
    <RacePanel c={c} canRollDarkSight={can.editPlayState(viewer, c) && c.status !== "draft"} rulings={elfRulings} staff={staff} />
  );
  const tabs = sheetTabs({
    spells: showSpells,
    levels: showLevels,
    levelUp,
    // Books still to buy, while the character is in play (the panel's Pay button opens then too).
    booksOwed: inPlay ? (books?.owed.length ?? 0) : 0,
    scrolls: casterClass === "cleric",
    notes: showNotes || showMinions || sheets.length > 0 || flagsInNotes,
    minions: showMinions,
    gm: staff,
    items: c.items.length,
    flags: c.importFlags.length,
  });

  return (
    <>
      {/* On a phone the sheet's tabs take the bottom bar. The top bar still leads to the party and the account. */}
      <Nav viewer={viewer} active="party" tabbar={false} />
      <SheetTabs tabs={tabs} initial={parseTab(tab, tabs)}>
        <div className="bg-ink-2">
          <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 pt-5 pb-4 sm:px-8 sm:pt-7">
            <SheetHeader
              c={c}
              lvl={lvl}
              imported={imported}
              canEditPortrait={can.editPortrait(viewer, c)}
              canBuild={canBuild}
              staff={staff}
              showGrants={staff || isOwner}
              canSwitch={canPlay}
              ownerIsStaff={ownerIsStaff}
              canTake={can.takeCharacter(viewer, { ownerId: c.ownerId, ownerIsStaff })}
            />

            {error && (
              <div role="alert" className="rounded-xl border border-ember-edge bg-ember-wash px-4 py-3 text-sm text-ember">
                {error}
              </div>
            )}
          </div>
        </div>

        {/*
          The numbers looked at every round, then the tabs. Pinned to the top while the page scrolls,
          except on a wide but short screen, where they would leave too little room under them.
          Taller than the screen (the hit point editor open on a small phone), the bar scrolls inside itself.
        */}
        <TabsAnchor />
        <div className="sticky top-0 z-30 max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-b border-rule bg-ink-2 sm:max-h-dvh sm:[@media(max-height:43.9rem)]:static sm:[@media(max-height:43.9rem)]:max-h-none">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 pt-1 pb-2 sm:px-8 sm:pb-0 lg:gap-3">
            {/* Tiles of one height, until the hit point editor opens: then only its tile grows. */}
            <div className="grid grid-cols-[minmax(0,2.6fr)_repeat(3,minmax(0,1fr))] items-stretch gap-2 has-[form]:items-start lg:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))] lg:gap-3">
              <HitPointsPanel
                id={c.id}
                current={c.hpCurrent}
                max={c.hpMax}
                level={lvl?.level ?? null}
                canEdit={canPlay}
                staff={staff}
                handSet={c.manualFields.includes("hpMax") ? handSetNote(["hpMax"]) : null}
                playing={elfClasses && active ? CLASS_NAMES[active.class] : null}
                others={c.classes
                  .filter((k) => elfClasses && k.id !== active?.id)
                  .map((k) => ({ label: CLASS_NAMES[k.class], current: k.hpCurrent, max: k.hpMax }))}
              />
              <ArmorVital ac={armorClass(c.items, b.dex, wielder)} />
              <SaveVital c={c} />
              <MoveVital items={c.items} />
              {active && <XpVital race={c.race} cls={active.class} xp={active.xp} named={elfClasses} levelUp={levelUp} />}
            </div>
            <TabBar />
          </div>
        </div>

        <main className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-5 sm:px-8 sm:py-6">
          <TabPanel id="play">
            {flagsFirst && flags}

            {/* Fighting and the race on the left, the scores on the right. With no class chosen there is nothing to fight with, so the right column spreads out instead. */}
            <div className={`grid items-start gap-5 ${active ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]" : ""}`}>
              {active && (
                <div className="flex min-w-0 flex-col gap-5">
                  <CombatPanel
                    race={c.race}
                    alignment={c.alignment}
                    deity={c.deity}
                    str={b.str}
                    dex={b.dex}
                    classes={c.classes}
                    weapons={weapons}
                    ammo={ammo}
                    characterId={c.id}
                    canUse={can.editGear(viewer, c)}
                  />
                  {race}
                </div>
              )}
              <div className={active ? "flex min-w-0 flex-col gap-5" : "grid items-start gap-5 md:grid-cols-2"}>
                <AbilitiesPanel c={c} handSet={handSetNote(ABILITIES.filter((a) => c.manualFields.includes(a)))} canEdit={canPlay} />
                {inPlay && (canPlay || c.strDrained > 0 || c.conDrained > 0) && (
                  <EnergyDrainPanel
                    id={c.id}
                    scores={{ str: c.str, con: c.con }}
                    drained={{ str: c.strDrained, con: c.conDrained }}
                    changed={{ str: amountsFor(c.tempChanges, "str"), con: amountsFor(c.tempChanges, "con") }}
                    canEdit={canPlay}
                  />
                )}
                {showTemp && (
                  <TemporaryChangesPanel
                    id={c.id}
                    changes={c.tempChanges.map((t) => ({
                      id: t.id,
                      ability: t.ability,
                      amount: t.amount,
                      reason: t.reason,
                      added: t.createdAt.toISOString().slice(0, 10),
                      addedByName: t.addedByName,
                    }))}
                    canEdit={canPlay}
                  />
                )}
                {!active && race}
              </div>
            </div>
          </TabPanel>

          {/* The day's spells beside the spellbook or list, then the spell staff. */}
          <TabPanel id="spells">
            {/* Books still to buy come first, so the player sees what is owed. */}
            {booksFirst && bookPanel}
            {active && lvl && castsSpells(active.class) && (
              <SpellsPanel
                id={c.id}
                cls={active.class}
                level={lvl.level}
                wis={b.wis}
                prepared={c.spellsPrepared}
                canPrepare={can.editSpells(viewer, c)}
                spellbook={c.spellbook}
                alignment={c.alignment}
              />
            )}
            {!booksFirst && bookPanel}
            {showStaff && (
              <SpellStaffPanel
                id={c.id}
                capacity={staffCap}
                int={b.int}
                isElf={c.race === "elf"}
                items={c.items}
                events={c.staffEvents}
                spellbook={c.spellbook}
                rulings={staffRulings}
                canUse={can.useSpellStaff(viewer, c) && playStateOpen(c.status, staff)}
                canVoid={can.voidStoredSpell(viewer)}
                canFocus={can.editGear(viewer, c)}
                staff={staff}
              />
            )}
          </TabPanel>

          {/* What the character carries: coins, the weight carried and the supplies side by side, then the gear, whose groups flow into columns. */}
          <TabPanel id="gear">
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              <CoinsPanel id={c.id} gp={c.coinsGp} sp={c.coinsSp} cp={c.coinsCp} canEdit={canPlay} />
              <EncumbrancePanel items={c.items} />
              <div className="min-w-0 md:col-span-2 xl:col-span-1">
                <SuppliesPanel items={c.items} />
              </div>
              <div className="min-w-0 md:col-span-2 xl:col-span-3">
                <GearPanel id={c.id} items={gearItems} catalog={gearCatalog} canEdit={can.editGear(viewer, c)} staff={staff} />
              </div>
            </div>
          </TabPanel>

          {showLevels && (
            <TabPanel id="levels">
              <LevelPanel
                characterId={c.id}
                race={c.race}
                alignment={c.alignment}
                wis={b.wis}
                classes={c.classes}
                conModifier={b.con === null ? 0 : abilityModifier(b.con)}
                levelDice={c.levelDice}
                canRoll={can.editPlayState(viewer, c)}
                canEditXp={can.editXp(viewer, c)}
                canDrain={can.drainLevels(viewer)}
              />
            </TabPanel>
          )}

          <TabPanel id="notes">
            {showNotes && <NotesPanel id={c.id} notes={c.notes} canEdit={canNotes} />}
            {showMinions && (
              <MinionsPanel
                c={c}
                choices={choices}
                canReleaseSelf={c.master !== null && can.releaseMinion(viewer, c, c.master)}
                releasable={new Set(c.minions.filter((m) => can.releaseMinion(viewer, m, c)).map((m) => m.id))}
                canSetLoyalty={can.setLoyalty(viewer)}
                showOwner={staff}
                rulings={minionRulings}
                staff={staff}
              />
            )}
            {sheets.length > 0 && <UploadedSheetsPanel sheets={sheets} />}
            {flagsInNotes && flags}
          </TabPanel>

          <TabPanel id="rolls">
            <HistoryPanel id={c.id} rows={historyRows} />
            <RollsPanel c={c} imported={imported} />
          </TabPanel>

          {/* Checked here, not only in TabPanel: what a client component is handed reaches the browser even when it shows none of it. */}
          {staff && (
            <TabPanel id="gm">
              {flags}
              <GmToolsPanel c={c} canOverride={canOverride} ownerIsStaff={ownerIsStaff} accounts={accounts} />
            </TabPanel>
          )}
        </main>
        <PhoneTabBar />
      </SheetTabs>
    </>
  );
}
