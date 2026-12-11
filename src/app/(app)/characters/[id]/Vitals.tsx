import type { ReactNode } from "react";
import type { CharacterClass, Race } from "@/db/schema";
import { formatModifier } from "@/lib/rules/abilities";
import { ADVANCEMENT_SOURCE, cappedLevelFor, CLASS_NAMES, noNextLevelText } from "@/lib/rules/advancement";
import { ARMOR_CLASS_SOURCE, type ArmorClass } from "@/lib/rules/armor";
import { bandFor, carriedUnits, ENCUMBRANCE_SOURCE, unknownUnitItems } from "@/lib/rules/encumbrance";
import { againstText, saveBonusesFor, totalAgainst, type SaveForm } from "@/lib/rules/saves";
import { ArmorClassPanel, SavingThrowPanel, type CharacterSheet } from "./SheetPanels";
import { TabJump, VitalWindow } from "./SheetTabs";
import { vitalFigure, vitalLabel, vitalTile } from "./vital-styles";

/** "Woundwort's Warren p. 19" as "WW p. 19": a tile has no room for the long name. */
const ww = (source: string) => source.replace("Woundwort's Warren", "WW");

/**
 * What a tile shows: a name, a figure, and from `lg` a few lines under it,
 * ending with the page the figure comes from. Below `lg` only the name and
 * figure fit, and an amber dot says the lines hold a warning. Spans
 * throughout, because the tile is usually a button.
 */
function Vital({
  label,
  short,
  figure,
  source,
  alert = false,
  children,
}: {
  label: string;
  /** The name on a narrow tile: "AC" for "Armor class". */
  short?: string;
  figure: ReactNode;
  source?: string;
  alert?: boolean;
  children?: ReactNode;
}) {
  return (
    <span className="flex h-full flex-col gap-1 lg:gap-2">
      <span className={vitalLabel}>
        {short ? (
          <>
            <span className="lg:hidden">{short}</span>
            <span className="hidden lg:inline">{label}</span>
          </>
        ) : (
          label
        )}
        {alert && <span aria-hidden="true" className="ml-1.5 inline-block size-1.5 rounded-full bg-amber align-middle lg:hidden" />}
      </span>
      <span className={vitalFigure}>{figure}</span>
      <span className="hidden flex-col gap-0.5 text-xs text-muted lg:flex">
        {children}
        {source && <span className="text-subtle">{ww(source)}</span>}
      </span>
    </span>
  );
}

/** Armor class (WW p. 19). Opens the working: table value, Dexterity, magic, and every note. */
export function ArmorVital({ ac }: { ac: ArmorClass }) {
  const warnings = ac.notes.filter((n) => n.tone === "amber");
  return (
    <VitalWindow
      label={`Armor class ${ac.ac}`}
      className={vitalTile}
      tile={
        <Vital label="Armor class" short="AC" figure={ac.ac} source={ARMOR_CLASS_SOURCE} alert={warnings.length > 0}>
          <span>{ac.wearing}</span>
          {warnings.map((n) => (
            <span key={n.text} className="text-amber">
              {n.text}
            </span>
          ))}
        </Vital>
      }
    >
      <ArmorClassPanel ac={ac} />
    </VitalWindow>
  );
}

/**
 * The whole bonus against each attack form for one class and race, forms with
 * the same bonus named together: "+3 vs death and poison, +4 vs magic".
 * Class and race bonuses add (Jay's ruling save-bonus-stacking).
 */
function saveLine(cls: CharacterClass, race: Race | null): string {
  const bonuses = saveBonusesFor(cls, race);
  const byTotal = new Map<number, SaveForm[]>();
  for (const form of new Set(bonuses.flatMap((b) => b.against))) {
    const total = totalAgainst(bonuses, form);
    byTotal.set(total, [...(byTotal.get(total) ?? []), form]);
  }
  return [...byTotal]
    .sort(([a], [b]) => a - b)
    .map(([total, forms]) => `${formatModifier(total)} vs ${againstText(forms)}`)
    .join(", ");
}

/**
 * The saving throw of the class being played (WW p. 23), with its bonuses
 * added up; an elf's other class has a line of its own. Opens the full panel.
 */
export function SaveVital({ c }: { c: CharacterSheet }) {
  const active = c.classes.find((k) => k.active) ?? c.classes[0];
  const save = active ? cappedLevelFor(c.race, active.class, active.xp).save : null;
  const source = active ? `${ADVANCEMENT_SOURCE[active.class].replace(" p. ", " pp. ")}, 23` : "Woundwort's Warren p. 23";
  const others = c.classes.filter((k) => k.id !== active?.id);
  const mine = active ? saveLine(active.class, c.race) : "";
  return (
    <VitalWindow
      label={`Saving throw ${save ?? "not known yet"}`}
      className={vitalTile}
      tile={
        <Vital label="Saving throw" short="Save" figure={save ?? "?"} source={source}>
          {active && (
            <span>
              {others.length > 0 && `${CLASS_NAMES[active.class]}${mine ? ": " : ""}`}
              {mine}
            </span>
          )}
          {others.map((k) => {
            const line = saveLine(k.class, c.race);
            return (
              <span key={k.id}>
                {CLASS_NAMES[k.class]} <span className="font-mono text-parchment">{cappedLevelFor(c.race, k.class, k.xp).save}</span>
                {line ? `: ${line}` : ""}
              </span>
            );
          })}
        </Vital>
      }
    >
      <SavingThrowPanel c={c} />
    </VitalWindow>
  );
}

/** Move from the weight carried (WW pp. 16, 60). Opens the gear tab, where the weight is. */
export function MoveVital({ items }: { items: CharacterSheet["items"] }) {
  const units = carriedUnits(items);
  const band = bandFor(units);
  const unknown = unknownUnitItems(items);
  return (
    <TabJump to="gear" label={`Move ${band.move ?? "none"}, ${band.name}. Open gear and coins`} className={vitalTile}>
      <Vital label="Move" figure={band.move ?? "–"} source={ENCUMBRANCE_SOURCE} alert={unknown > 0 || band.move === null}>
        <span className={band.move === null ? "text-amber" : undefined}>
          {band.name}: {units} of 25 units{band.move === null ? ". Can't move." : ""}
        </span>
        {unknown > 0 && (
          <span className="text-amber">
            {unknown} item{unknown === 1 ? "" : "s"} with no weight entered, so the total is a floor.
          </span>
        )}
      </Vital>
    </TabJump>
  );
}

/**
 * XP of the class being played and how far the next level is (WW pp. 7-10).
 * Opens the levels tab, where XP is entered and new levels are rolled. Shown
 * from `lg`; below that the header carries the same bar.
 */
export function XpVital({
  race,
  cls,
  xp,
  named,
  levelUp,
}: {
  race: Race | null;
  cls: CharacterClass;
  xp: number;
  /** An elf has XP per class (WW p. 10), so the tile names the class. */
  named: boolean;
  /** A new level's hit points wait to be rolled. */
  levelUp: boolean;
}) {
  const lvl = cappedLevelFor(race, cls, xp);
  const pct = lvl.nextXp ? Math.round(((xp - lvl.startXp) / (lvl.nextXp - lvl.startXp)) * 100) : 100;
  const figure = xp.toLocaleString("en-US");
  return (
    <TabJump to="levels" label={`${figure} XP. Open levels`} className={`${vitalTile} hidden lg:block`}>
      <Vital label="Experience" figure={<span className="text-2xl">{figure}</span>}>
        <span aria-hidden="true" className="my-0.5 block h-1.5 overflow-hidden rounded-full bg-rule">
          <span className="block h-full bg-lime" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
        </span>
        {named && <span>{CLASS_NAMES[cls]}&apos;s experience.</span>}
        <span>{lvl.nextTitle && lvl.nextXp ? `${lvl.nextTitle} at ${lvl.nextXp.toLocaleString("en-US")}` : noNextLevelText(race, cls)}</span>
        {levelUp && <span className="font-semibold text-amber">A new level to roll for</span>}
      </Vital>
    </TabJump>
  );
}
