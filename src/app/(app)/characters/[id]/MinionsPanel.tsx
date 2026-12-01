import Link from "next/link";
import { RulingNote, type RulingSummary } from "@/components/RulingNote";
import { Chip, Panel } from "@/components/ui";
import { CLASS_NAMES } from "@/lib/rules/advancement";
import { bandRange, formatLoyalty, LOYALTY_SOURCE, LOYALTY_TABLE, loyaltyBand, MINION_SOURCE, type MinionChoice } from "@/lib/rules/minions";
import { AssignMinionForm, LoyaltyForm, ReleaseMinionButton } from "./MinionForms";
import type { CharacterSheet } from "./SheetPanels";

/** Open questions the panel points at (rulings seed in scripts/migrate.mjs). */
export const MINION_RULINGS = ["minion-limit", "minion-master-level"];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Colors follow the Retainer Loyalty Table (WW p. 15): great and fanatic, loyal, minimal, disloyal and hostile. */
const tone = (score: number) => (score >= 4 ? "lime" : score >= 0 ? "plain" : score >= -3 ? "amber" : "ember") as "lime" | "plain" | "amber" | "ember";
const box = {
  lime: "bg-lime-wash text-lime",
  plain: "bg-surface-2 text-muted",
  amber: "bg-amber-wash text-amber",
  ember: "bg-ember-wash text-ember",
};

function LoyaltyLine({ score }: { score: number }) {
  const band = loyaltyBand(score);
  return (
    <div className="flex items-center gap-3">
      <div className={`min-w-11 rounded-lg px-2 py-1.5 text-center font-mono ${box[tone(score)]}`}>{formatLoyalty(score)}</div>
      <div className="flex flex-col">
        <span className="text-sm font-semibold">Loyalty: {band.fidelity}</span>
        <span className="text-xs text-muted">
          {band.description} ({LOYALTY_SOURCE})
        </span>
      </div>
    </div>
  );
}

/** The Retainer Loyalty Table, WW p. 15, as printed. */
function LoyaltyTable() {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-xs text-subtle hover:text-soft">Retainer Loyalty Table ({LOYALTY_SOURCE})</summary>
      <table className="mt-2 w-full text-left text-xs">
        <tbody className="divide-y divide-rule">
          {LOYALTY_TABLE.map((b) => (
            <tr key={b.fidelity}>
              <td className="py-1.5 pr-3 font-mono whitespace-nowrap">{bandRange(b)}</td>
              <td className="py-1.5 pr-3 font-semibold whitespace-nowrap">{b.fidelity}</td>
              <td className="py-1.5 text-muted">{b.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-subtle">
        A new minion starts at its master&apos;s Charisma bonus or penalty. Jay raises or lowers it in play (WW pp. 14-15).
      </p>
    </details>
  );
}

/**
 * Minions (retainers, WW pp. 12-15): whom this character serves, with its
 * loyalty, and who serves it. The forms pair it with another character both
 * ways; `choices` is null when the viewer may not pair this one.
 */
export function MinionsPanel({
  c,
  choices,
  canReleaseSelf,
  releasable,
  canSetLoyalty,
  showOwner,
  rulings,
  staff,
}: {
  c: CharacterSheet;
  choices: Choices;
  /** The viewer may end this character's service to its master. */
  canReleaseSelf: boolean;
  /** Minions of this character the viewer may let go. */
  releasable: ReadonlySet<string>;
  canSetLoyalty: boolean;
  showOwner: boolean;
  rulings: RulingSummary[];
  staff: boolean;
}) {
  const master = c.master;
  const { serve: serveChoices, take: takeChoices } = minionForms(c, choices);
  const levelNote = <RulingNote ruling="minion-master-level" rulings={rulings} staff={staff} />;
  return (
    <Panel title="Minions" aside={`Retainers, ${MINION_SOURCE}`}>
      {master && c.loyalty !== null && (
        <div className="flex flex-col gap-3 rounded-xl border border-line px-4 py-3">
          <p className="text-sm">
            {c.name} serves{" "}
            <Link href={`/characters/${master.id}`} className="font-semibold text-lime underline-offset-4 hover:underline">
              {master.name}
            </Link>
            {master.ownerId !== c.ownerId && master.ownerName ? ` (player: ${master.ownerName})` : ""}.
          </p>
          <LoyaltyLine score={c.loyalty} />
          {(canSetLoyalty || canReleaseSelf) && (
            <div className="flex flex-wrap items-start justify-between gap-3">
              {canSetLoyalty && <LoyaltyForm key={c.loyalty} minionId={c.id} loyalty={c.loyalty} />}
              {canReleaseSelf && <ReleaseMinionButton minionId={c.id} minionName={c.name} masterName={master.name} />}
            </div>
          )}
        </div>
      )}

      {c.minions.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold">Serving {c.name}</h3>
          <ul className="divide-y divide-rule">
            {c.minions.map((m) => {
              const band = loyaltyBand(m.loyalty);
              const what = [m.race ? cap(m.race) : null, ...m.classes.map((k) => `${CLASS_NAMES[k.cls]} ${k.level}`)].filter(Boolean).join(" ");
              return (
                <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
                  <div className="flex min-w-0 flex-[1_1_12rem] flex-col">
                    <Link href={`/characters/${m.id}`} className="font-semibold text-parchment underline-offset-4 hover:text-lime hover:underline">
                      {m.name}
                    </Link>
                    <span className="text-xs text-muted">
                      {what || "Still being built"}
                      {m.ownerId !== c.ownerId && m.ownerName ? ` · Player: ${m.ownerName}` : ""}
                    </span>
                  </div>
                  <span className="font-mono text-sm">{m.hpMax === null ? "HP not rolled" : `HP ${m.hpCurrent} / ${m.hpMax}`}</span>
                  <Chip tone={tone(m.loyalty)}>
                    Loyalty {formatLoyalty(m.loyalty)} · {band.fidelity}
                  </Chip>
                  {m.status !== "approved" && <Chip tone={m.status === "submitted" ? "amber" : "plain"}>{m.status === "submitted" ? "Awaiting Jay" : cap(m.status)}</Chip>}
                  {releasable.has(m.id) && <ReleaseMinionButton minionId={m.id} minionName={m.name} masterName={c.name} />}
                </li>
              );
            })}
          </ul>
          <div className="text-xs text-subtle">
            Charisma changes how many special retainers a character may have, normally 5 (WW pp. 5-6). Whether minions count:
            <RulingNote ruling="minion-limit" rulings={rulings} staff={staff} />
          </div>
        </div>
      )}

      {serveChoices.length > 0 && (
        <AssignMinionForm characterId={c.id} characterName={c.name} side="serve" choices={serveChoices} showOwner={showOwner} levelNote={levelNote} />
      )}
      {takeChoices.length > 0 && (
        <AssignMinionForm characterId={c.id} characterName={c.name} side="take" choices={takeChoices} showOwner={showOwner} levelNote={levelNote} />
      )}

      {(master || c.minions.length > 0) && <LoyaltyTable />}
    </Panel>
  );
}

type Choices = { masters: MinionChoice[]; minions: MinionChoice[] } | null;

/**
 * Which pairing forms a sheet offers. A character serving someone offers
 * neither: it is let go first. One with minions only takes more. Chains are
 * still possible from the other character's sheet.
 */
function minionForms(c: CharacterSheet, choices: Choices) {
  if (!choices || c.master) return { serve: [], take: [] };
  return { serve: c.minions.length > 0 ? [] : choices.masters, take: choices.minions };
}

/** Whether the panel has anything to show. */
export function hasMinionPanel(c: CharacterSheet, choices: Choices) {
  const forms = minionForms(c, choices);
  return Boolean(c.master) || c.minions.length > 0 || forms.serve.length > 0 || forms.take.length > 0;
}
