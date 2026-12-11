import Link from "next/link";
import type { ReactNode } from "react";
import { DiceFaces, PURPOSE_LABEL } from "@/components/Dice";
import { RulingNote, type RulingSummary } from "@/components/RulingNote";
import { rollDarkSightOnSheet } from "../actions";
import { SubmitButton } from "./build/forms";
import { Panel } from "@/components/ui";
import type { getCharacter, sheetsForCharacter } from "@/lib/queries";
import { ABILITIES, ABILITY_NAMES, ABILITY_SOURCE, abilityModifier, canReadAndWrite, formatModifier, surviveAdversity } from "@/lib/rules/abilities";
import { ADVANCEMENT_SOURCE, cappedLevelFor, CLASS_NAMES } from "@/lib/rules/advancement";
import { armorClassWorking, ARMOR_CLASS_SOURCE, type ArmorClass } from "@/lib/rules/armor";
import { bandFor, carriedUnits, ENCUMBRANCE_SOURCE, unknownUnitItems } from "@/lib/rules/encumbrance";
import { isDrainable, type Drainable } from "@/lib/rules/energy-drain";
import { raceFeatures, RACE_SOURCE } from "@/lib/rules/race";
import { againstText, CLASS_SAVE_BONUSES, overlappingForms, RACE_SAVE_BONUSES, saveBonusesFor, totalAgainst } from "@/lib/rules/saves";
import { amountsFor, bonusScores, scoreNow, type ScoreNow } from "@/lib/rules/temporary";

/** Points drained from Strength or Constitution (WW p. 56). */
const drainedOf = (c: { strDrained: number; conDrained: number }, a: Drainable) => (a === "str" ? c.strDrained : c.conDrained);

/**
 * The score as it stands, under the ability's name: changes for a time
 * (src/lib/rules/temporary.ts) and points drained (WW p. 56). Bonuses follow
 * the changes (table decision temporary-scores) but not the drained points
 * (pending drain-modifiers).
 */
function nowText(s: ScoreNow, changed: boolean): string {
  const parts = [...(changed ? [`${formatModifier(s.change)} for a time`] : []), ...(s.drained > 0 ? [`${s.drained} drained`] : [])];
  const notes = [...(s.limited ? ["kept within 3 to 18, Jay's ruling"] : []), ...(s.drained > 0 ? ["WW p. 56"] : [])];
  return `${parts.join(", ")}: ${s.now} now${notes.length > 0 ? ` (${notes.join("; ")})` : ""}`;
}

/** Everything the sheet page loads for one character. */
export type CharacterSheet = NonNullable<Awaited<ReturnType<typeof getCharacter>>>;

const divider = "divide-y divide-rule";

/**
 * The six scores and their modifiers (WW p. 5). A score changed for a time
 * shows its modifier, reading and writing, and survive adversity from the
 * changed score (table decision temporary-scores).
 */
export function AbilitiesPanel({ c, handSet }: { c: CharacterSheet; handSet: ReactNode }) {
  const b = bonusScores(c, c.tempChanges);
  const rows = ABILITIES.map((a) => {
    const score = c[a];
    const amounts = amountsFor(c.tempChanges, a);
    const now = score === null ? null : scoreNow(score, amounts, isDrainable(a) ? drainedOf(c, a) : 0);
    // The bonus follows a score changed for a time, not points drained (see nowText).
    return { a, score, now, mod: now === null ? null : abilityModifier(now.changed), changed: amounts.length > 0 };
  });
  return (
    <Panel title="Abilities" aside={ABILITY_SOURCE}>
      {/* Six tiles, three across: the score, its bonus or penalty, and a mark when it was set by hand or isn't what it was. */}
      <ul className="grid grid-cols-3 gap-2">
        {rows.map(({ a, score, now, mod, changed }) => (
          <li
            key={a}
            className={`flex flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-center ${
              score === null ? "border border-dashed border-line text-subtle" : "bg-surface-2"
            }`}
          >
            <abbr title={ABILITY_NAMES[a]} className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase no-underline">
              {a}
            </abbr>
            <span className="font-mono text-2xl leading-7">{score ?? "–"}</span>
            {score === null || now === null || mod === null ? (
              <span className="text-[11px]">Not assigned yet</span>
            ) : (
              <>
                <span
                  className={`min-w-9 rounded-md px-1.5 py-0.5 font-mono text-sm ${
                    mod > 0 ? "bg-lime-wash text-lime" : mod < 0 ? "bg-ember-wash text-ember" : "text-muted"
                  }`}
                >
                  {formatModifier(mod)}
                </span>
                {c.manualFields.includes(a) && <span className="text-[11px] text-amber">Set by hand</span>}
                {(changed || now.drained > 0) && (
                  <span className={`text-[11px] ${now.now < score ? "text-ember" : now.now > score ? "text-lime" : "text-muted"}`}>
                    {now.now} now
                  </span>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {/* How a score came to differ, in words: a tile has no room for them. */}
      {rows.map(({ a, score, now, changed }) =>
        score !== null && now !== null && (changed || now.drained > 0) ? (
          <p key={a} className={`text-xs ${now.now < score ? "text-ember" : now.now > score ? "text-lime" : "text-muted"}`}>
            {ABILITY_NAMES[a]} {score}, {nowText(now, changed)}
          </p>
        ) : null,
      )}
      {canReadAndWrite(b.int) === false && (
        <p className="text-sm text-amber">
          Can&apos;t read or write: Intelligence {b.int} (WW p. 11{b.int === 3 ? "" : "; Jay's ruling for 4 to 6"}).
        </p>
      )}
      {b.con !== null && (
        <p className="text-xs text-subtle">
          Survive adversity, Constitution {b.con}: {surviveAdversity(b.con)}% chance (table ruling, 25 Nov 2026).
        </p>
      )}
      {handSet}
    </Panel>
  );
}

/** The open questions about an elf switching class (scripts/migrate.mjs). */
export const ELF_RULINGS = ["elf-switch-wounds", "elf-switch-spells", "elf-unsafe-switch"];

const ELF_QUESTIONS: { key: string; text: string }[] = [
  { key: "elf-switch-wounds", text: "Wounds through a switch. For now each class keeps its own current hit points." },
  { key: "elf-switch-spells", text: "Prepared and stored spells through a switch. For now nothing is cleared." },
  { key: "elf-unsafe-switch", text: "Switching in a dungeon or the wilds in one round, for 1 Constitution (WW p. 10, optional)." },
];

/**
 * What the race brings, as printed (src/lib/rules/race.ts), a dwarf's roll for
 * sight in the dark, and for an elf the open questions about switching class.
 * Humans have no panel.
 */
export function RacePanel({
  c,
  canRollDarkSight,
  rulings,
  staff,
}: {
  c: CharacterSheet;
  canRollDarkSight: boolean;
  rulings: RulingSummary[];
  staff: boolean;
}) {
  if (!c.race || c.race === "human") return null;
  return (
    <Panel title={c.race.charAt(0).toUpperCase() + c.race.slice(1)} aside={RACE_SOURCE[c.race]}>
      <ul className="flex flex-col gap-2 text-sm">
        {raceFeatures(c.race).map((f) => (
          <li key={f.text}>
            {f.text} <span className="text-xs text-subtle">({f.source})</span>
          </li>
        ))}
      </ul>
      {c.race === "dwarf" &&
        (c.darkSightRollId ? (
          <p className="text-sm">
            Sight in the dark: {c.darkSight ? "sees up to 30' in darkness underground" : "no"}{" "}
            <span className="text-xs text-subtle">(WW p. 10; Jay&apos;s ruling)</span>
          </p>
        ) : canRollDarkSight ? (
          <form action={rollDarkSightOnSheet} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="id" value={c.id} />
            <span className="text-sm text-muted">A dwarf rolls 1d6 once for sight in the dark; 1 or 2 sees (WW p. 10; Jay&apos;s ruling).</span>
            <SubmitButton pendingText="Rolling…">Roll for sight in the dark</SubmitButton>
          </form>
        ) : (
          <p className="text-sm text-subtle">Sight in the dark: not rolled yet.</p>
        ))}
      {c.race === "elf" && (
        <div className="flex flex-col gap-1.5 border-t border-rule pt-3">
          <h3 className="text-sm font-semibold">Switching class</h3>
          <p className="text-sm text-muted">
            XP from an adventure goes to the class the elf played it as (table decision). Each switch shows in Jay&apos;s
            log.
          </p>
          <ul className="flex flex-col gap-1.5">
            {ELF_QUESTIONS.map((q) => (
              <li key={q.key} className="text-sm text-soft">
                {q.text}
                <RulingNote ruling={q.key} rulings={rulings} staff={staff} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

/** Armor class from worn armor, shield and Dexterity (WW pp. 5, 9, 19; magic armor M&T p. 30). */
export function ArmorClassPanel({ ac }: { ac: ArmorClass }) {
  return (
    <Panel title="Armor class" aside={ARMOR_CLASS_SOURCE}>
      <div className="flex items-baseline gap-3">
        <span className="font-mono text-4xl">{ac.ac}</span>
        <span className="text-sm text-muted">{ac.wearing}</span>
      </div>
      <p className="text-xs text-subtle">{armorClassWorking(ac)} Lower is better.</p>
      {ac.notes.map((n) => (
        <p key={n.text} className={`text-xs ${n.tone === "amber" ? "text-amber" : "text-subtle"}`}>
          {n.text}
        </p>
      ))}
    </Panel>
  );
}

/** One saving throw number per class, then each class's and the race's bonuses (WW p. 23). */
export function SavingThrowPanel({ c }: { c: CharacterSheet }) {
  const active = c.classes.find((k) => k.active) ?? c.classes[0];
  const bonuses = [...c.classes.flatMap((k) => CLASS_SAVE_BONUSES[k.class]), ...(c.race ? RACE_SAVE_BONUSES[c.race] : [])];
  // Totals are per class: an elf's class bonus belongs to that class's block (WW p. 23).
  const mine = active ? saveBonusesFor(active.class, c.race) : [];
  const overlap = overlappingForms(mine);
  const source = active ? `${ADVANCEMENT_SOURCE[active.class].replace(" p. ", " pp. ")}, 23` : "Woundwort's Warren p. 23";
  return (
    <Panel title="Saving throw" aside={source}>
      {c.classes.length === 0 ? (
        <div className="font-mono text-4xl">?</div>
      ) : (
        // Elves keep a separate saving throw for each class (WW p. 23).
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          {c.classes.map((k) => (
            <span key={k.id} className="flex items-baseline gap-2">
              <span className="font-mono text-4xl">{cappedLevelFor(c.race, k.class, k.xp).save}</span>
              {c.classes.length > 1 && <span className="text-sm text-muted">{CLASS_NAMES[k.class]}</span>}
            </span>
          ))}
        </div>
      )}
      {bonuses.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-sm">
          {bonuses.map((b, i) => (
            <li key={i}>
              <span className="font-mono">{formatModifier(b.bonus)}</span> vs {againstText(b.against)}{" "}
              <span className="text-xs text-subtle">({b.who})</span>
            </li>
          ))}
        </ul>
      )}
      {overlap.length > 0 && (
        <p className="text-sm">
          {c.classes.length > 1 && active ? `${CLASS_NAMES[active.class]} together: ` : "Together: "}
          {overlap.map((f, i) => (
            <span key={f}>
              {i > 0 && ", "}
              <span className="font-mono">{formatModifier(totalAgainst(mine, f))}</span> vs {f}
            </span>
          ))}
          <span className="block text-xs text-subtle">Class and race bonuses add together (Jay&apos;s ruling).</span>
        </p>
      )}
      <p className="text-xs text-subtle">
        One number for every saving throw (WW p. 23). Wisdom doesn&apos;t change saves against charms and illusions (Jay&apos;s ruling).
      </p>
    </Panel>
  );
}

/** Carried units and the movement band (WW pp. 16, 60). */
export function EncumbrancePanel({ items }: { items: CharacterSheet["items"] }) {
  const units = carriedUnits(items);
  const band = bandFor(units);
  const unknown = unknownUnitItems(items);
  return (
    <Panel title="Encumbrance" aside={ENCUMBRANCE_SOURCE}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="font-mono text-4xl">
          {units}
          <span className="text-lg text-subtle"> of 25 units</span>
        </span>
        <span className="text-right">
          <span className="block text-lg font-semibold">{band.name}</span>
          <span className="text-sm text-subtle">{band.move ? `Move ${band.move}` : "Can't move"}</span>
        </span>
      </div>
      <p className="text-xs text-subtle">Magic gear counts 0 (campaign ruling).</p>
      {unknown > 0 && (
        <p className="text-xs text-amber">
          {unknown} item{unknown === 1 ? "" : "s"} with no weight entered, so the total is a floor. Weights are on Woundwort&apos;s Warren p. 18.
        </p>
      )}
    </Panel>
  );
}

/** Every roll made for this character, kept forever, including ones a re-roll replaced. */
export function RollsPanel({ c, imported }: { c: CharacterSheet; imported: boolean }) {
  // Only these rolls can be granted again; each class's 1st-level hit points count (an elf has two, WW p. 10).
  const current = new Set([c.abilityRollId, c.goldRollId, ...c.classes.map((k) => k.hpRollId)]);
  const replaceable = new Set(["abilities", "hp", "gold"]);
  return (
    <Panel
      title={`Rolls · ${c.rolls.length}`}
      aside={
        <>
          Never changed or deleted.{" "}
          <Link href="/rolls" className="text-moon underline-offset-4 hover:underline">
            Roll log
          </Link>
        </>
      }
    >
      {c.rolls.length === 0 ? (
        <p className="text-sm text-muted">
          {imported ? "No rolls recorded for this character (imported from a sheet)." : "No rolls recorded for this character yet."}
        </p>
      ) : (
        <ul className={`flex flex-col ${divider}`}>
          {c.rolls.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <span className="text-sm">
                {PURPOSE_LABEL[r.purpose] ?? r.purpose} <span className="text-subtle">by {r.rollerName ?? "someone"}</span>
                {replaceable.has(r.purpose) && !current.has(r.id) && <span className="ml-2 text-xs text-amber">replaced by a granted re-roll</span>}
              </span>
              <span className="flex flex-wrap items-center gap-3">
                {r.dice.map((set, i) => (
                  <span key={i} className="flex items-center gap-1.5">
                    <DiceFaces faces={set} size="sm" />
                    <span className="font-mono text-sm">= {r.totals[i]}</span>
                  </span>
                ))}
                <time className="text-xs text-subtle" dateTime={r.createdAt.toISOString()}>
                  {r.createdAt.toISOString().replace("T", " ").slice(0, 16)} UTC
                </time>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Sheets uploaded for an import, kept for Jay. Only the player and staff get this list. */
export function UploadedSheetsPanel({ sheets }: { sheets: Awaited<ReturnType<typeof sheetsForCharacter>> }) {
  return (
    <Panel title="Uploaded sheet" aside="Seen by the player, Jay and admins">
      <ul className="flex flex-col gap-1.5">
        {sheets.map((s) => (
          <li key={s.id} className="text-sm">
            <a href={`/api/sheets/${s.id}`} target="_blank" rel="noopener" className="text-moon underline-offset-4 hover:underline">
              {s.filename}
            </a>{" "}
            <span className="text-subtle">
              · uploaded {s.createdAt.toISOString().slice(0, 10)} ·{" "}
              {Object.keys(s.fields).length > 0 ? `${Object.keys(s.fields).length} fields read` : "typed in by hand"}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Conflicts found when a sheet was imported (importFlags), left for Jay to settle. */
export function ImportFlagsPanel({ flags }: { flags: CharacterSheet["importFlags"] }) {
  return (
    <Panel title={`Import flags for Jay · ${flags.length}`} className="border-amber-edge">
      <ul className={`flex flex-col ${divider}`}>
        {flags.map((f) => (
          <li key={f.title} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
            <span className="font-semibold">{f.title}</span>
            <span className="text-sm text-muted">{f.body}</span>
            <span className="font-mono text-xs text-subtle">{f.source}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
