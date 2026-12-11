"use client";

import { startTransition, useActionState, useOptimistic, useState, type FormEvent, type ReactNode } from "react";
import { Panel } from "@/components/ui";
import { ABILITIES, ABILITY_NAMES, formatModifier, type Ability } from "@/lib/rules/abilities";
import { applyDrain, currentScore, DRAINABLE, DRAINERS, drainedOut, RECOVERY_PER_DAY, type DrainChange, type Drainable } from "@/lib/rules/energy-drain";
import { applyHpChange, COIN_MAX, GP_MIN, HP_LIMIT, HP_MIN, hpCondition, type HpChange } from "@/lib/rules/overrides";
import { amountsFor, scoreNow, TEMP_AMOUNT_MAX, TEMP_REASON_MAX } from "@/lib/rules/temporary";
import { addTemporaryChange, changeDrain, changeHitPoints, endTemporaryChange, setCoins, type StatResult } from "../stat-actions";
import { vitalFigure, vitalLabel, vitalTile } from "./vital-styles";

const idle: StatResult = { error: null, at: 0 };
const inputCls =
  "min-h-11 w-full min-w-0 rounded-xl border border-line-2 bg-ink px-3 font-mono text-[15px] text-parchment";
const editBtn = "min-h-9 rounded-lg border border-line-2 px-3 text-[13px] font-semibold text-soft hover:border-lime";

function Problem({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="rounded-lg border border-ember-edge bg-ember-wash px-3 py-2 text-sm text-ember">
      {text}
    </p>
  );
}

/** Closes the editor after a save that worked; keeps it open after a problem. */
function useCloseOnSuccess(state: StatResult, close: () => void) {
  const [seenAt, setSeenAt] = useState(0);
  if (state.at !== seenAt) {
    setSeenAt(state.at);
    if (!state.error) close();
  }
}

/** Submits through a transition, keeping the clicked button's name and value. */
const submitWith = (action: (fd: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const submitter = (e.nativeEvent as SubmitEvent).submitter;
  const fd = new FormData(e.currentTarget, submitter instanceof HTMLButtonElement ? submitter : null);
  startTransition(() => action(fd));
};


/** The value before and after the latest change, so a slip can be undone. */
type LastChange = { from: number; to: number };

const quickBtn =
  "min-h-11 min-w-11 rounded-xl border px-3 font-mono text-base font-semibold disabled:opacity-40";

/** How full the bar is and its color: lime above half, amber above 0, ember at 0 or less. */
function HpBar({ current, max }: { current: number; max: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (current / max) * 100)) : 0;
  const color = current <= 0 ? "bg-ember" : current * 2 > max ? "bg-lime" : "bg-amber";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden>
      <div className={`h-full rounded-full transition-[width] duration-300 ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/**
 * Hit points, the first tile above the sheet's tabs. The player tracks damage
 * and healing on an approved character; Jay and admins on submitted ones too.
 * The number moves as soon as a button is pressed; the server checks every
 * change. Tapping the number opens the editor for any amount. Below `lg` the
 * tile is compact: the lines that can wait show while the editor is open,
 * when the tile takes the whole row.
 */
export function HitPointsPanel({
  id,
  current,
  max,
  level,
  canEdit,
  staff,
  handSet,
  playing = null,
  others = [],
}: {
  id: string;
  current: number | null;
  max: number | null;
  /** The level that sets how far below 0 the character lives (WW p. 6); null if unknown. */
  level: number | null;
  canEdit: boolean;
  staff: boolean;
  /** A line saying who set maximum hit points by hand, if anyone did. */
  handSet: ReactNode;
  /** For an elf, the class these hit points belong to (WW p. 10). */
  playing?: string | null;
  /** For an elf, the other class's own hit points, kept apart until it switches (WW p. 10). */
  others?: { label: string; current: number | null; max: number | null }[];
}) {
  const [state, action] = useActionState(changeHitPoints, idle);
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState("");
  const [last, setLast] = useState<LastChange | null>(null);
  const [seenAt, setSeenAt] = useState(0);
  const [shown, addOptimistic] = useOptimistic(current, (cur: number | null, next: number) => (cur === null ? cur : next));

  // A refused change drops the undo line; a change that worked closes the editor.
  if (state.at !== seenAt) {
    setSeenAt(state.at);
    if (state.error) setLast(null);
    else {
      setEditing(false);
      setAmount("");
    }
  }

  const heading = (
    <h2 className={vitalLabel}>
      <span className="sm:hidden">HP</span>
      <span className="hidden sm:inline">Hit points</span>
    </h2>
  );

  if (max === null || current === null || shown === null) {
    return (
      <section aria-label="Hit points" className={`${vitalTile} flex flex-col gap-1 lg:gap-2`}>
        {heading}
        <div className="text-sm text-subtle">Not rolled yet</div>
        {handSet}
      </section>
    );
  }

  const now = shown;
  const preview = (change: HpChange) => applyHpChange({ current: now, max }, change, staff);

  function send(change: HpChange) {
    const next = preview(change);
    if (typeof next === "number") {
      if (next === now) return;
      setLast((l) => (l && l.to === now ? { from: l.from, to: next } : { from: now, to: next }));
    }
    const fd = new FormData();
    fd.set("id", id);
    fd.set("mode", change.mode);
    fd.set("amount", String(change.amount));
    startTransition(() => {
      if (typeof next === "number") addOptimistic(next);
      action(fd);
    });
  }

  const typed = amount.trim() === "" ? NaN : Number(amount);
  const label = (mode: HpChange["mode"], word: string) => {
    if (Number.isNaN(typed)) return word;
    const next = preview({ mode, amount: typed });
    return typeof next === "number" ? `${word} → ${next}` : word;
  };
  const healNoop = shown >= max;

  const condition = hpCondition(shown, level);
  // The number. Where it may be changed, a tap opens the editor.
  const figure = (extra: string) => {
    const cls = `${vitalFigure} ${shown <= 0 ? "text-ember" : ""} ${extra}`;
    const text = (
      <span aria-live="polite">
        {shown}
        <span className="text-base text-subtle lg:text-lg"> / {max}</span>
      </span>
    );
    return canEdit && !editing ? (
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label={`${shown} of ${max} hit points. Change`}
        title="Change hit points"
        className={`${cls} cursor-pointer underline decoration-line-2 decoration-dotted underline-offset-4 hover:decoration-lime`}
      >
        {text}
      </button>
    ) : (
      <span className={cls}>{text}</span>
    );
  };
  // Lines that can wait: always from `lg`, and on smaller screens while the editor is open.
  const more = editing ? "" : "max-lg:hidden";

  return (
    <section
      aria-label="Hit points"
      className={`${vitalTile} flex flex-col gap-1 lg:gap-2 ${editing ? "max-lg:col-span-full" : ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        {heading}
        {/* A phone has the number up here and the two buttons under it, so two-digit hit points fit. */}
        {figure("sm:hidden")}
        {canEdit && !editing && (
          <button type="button" onClick={() => setEditing(true)} className={`${editBtn} max-lg:hidden`}>
            Change
          </button>
        )}
      </div>
      <div className={`items-center gap-2 ${canEdit ? "flex" : "hidden sm:flex"}`}>
        {canEdit && (
          <button
            type="button"
            onClick={() => send({ mode: "damage", amount: 1 })}
            disabled={shown <= HP_MIN}
            aria-label="Take 1 damage"
            title="Take 1 damage"
            className={`${quickBtn} border-ember-edge text-ember hover:bg-ember-wash max-sm:flex-1`}
          >
            −1
          </button>
        )}
        <div className={`max-sm:hidden ${canEdit ? "flex-1 text-center" : ""}`}>{figure("")}</div>
        {canEdit && (
          <button
            type="button"
            onClick={() => send({ mode: "heal", amount: 1 })}
            disabled={healNoop}
            aria-label="Heal 1"
            title="Heal 1"
            className={`${quickBtn} border-line-2 text-lime hover:border-lime max-sm:flex-1`}
          >
            +1
          </button>
        )}
      </div>
      <div className={more}>
        <HpBar current={shown} max={max} />
      </div>
      {playing && <div className={`text-xs text-subtle ${more}`}>{playing}&apos;s hit points.</div>}
      {shown > max && <div className="text-xs text-amber">Above the maximum.</div>}
      {condition === "unconscious" && (
        <div className="text-sm text-amber">
          Unconscious. Loses 1 hit point a round until healed to 1 or more{level !== null ? `, and dies below −${level}` : ""} (WW p. 6;
          Jay&apos;s ruling).
        </div>
      )}
      {condition === "dead" && (
        <div className="text-sm text-ember">Dead: below −{level}, one point per level (WW p. 6). A raise dead spell or the like can revive.</div>
      )}
      {others.length > 0 && (
        <ul className={`flex flex-col gap-0.5 border-t border-rule pt-2 text-xs text-muted ${more}`}>
          {others.map((o) => (
            <li key={o.label}>
              {o.label}: <span className="font-mono">{o.max === null ? "not rolled" : `${o.current ?? o.max} / ${o.max}`}</span>
              <span className="text-subtle"> kept apart until the elf switches (WW p. 10)</span>
            </li>
          ))}
        </ul>
      )}
      {canEdit && last && last.from !== last.to && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>
            {last.to < last.from ? `Took ${last.from - last.to} damage` : `Healed ${last.to - last.from}`}: {last.from} → {last.to}.
          </span>
          <button
            type="button"
            onClick={() => send({ mode: "set", amount: last.from })}
            className="font-semibold text-parchment underline underline-offset-4 hover:text-lime"
          >
            Undo
          </button>
        </div>
      )}
      {handSet && <div className={more}>{handSet}</div>}
      {!editing && <Problem text={state.error} />}
      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const submitter = (e.nativeEvent as SubmitEvent).submitter;
            const mode = (submitter instanceof HTMLButtonElement ? submitter.value : "damage") as HpChange["mode"];
            send({ mode, amount: typed });
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditing(false);
          }}
          className="flex flex-col gap-2 border-t border-rule pt-3"
        >
          <label htmlFor={`hp-amount-${id}`} className="text-[13px] text-muted">
            How many hit points?
          </label>
          <input
            id={`hp-amount-${id}`}
            name="amount"
            type="number"
            inputMode="numeric"
            required
            step={1}
            min={HP_MIN}
            max={HP_LIMIT}
            autoFocus
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={inputCls}
          />
          <div className="grid grid-cols-3 gap-2">
            <button type="submit" value="damage" className="min-h-11 rounded-xl border border-ember-edge px-1 text-sm font-semibold text-ember hover:bg-ember-wash">
              {label("damage", "Damage")}
            </button>
            <button type="submit" value="heal" disabled={healNoop} className="min-h-11 rounded-xl bg-lime px-1 text-sm font-semibold text-lime-ink hover:brightness-110 disabled:opacity-40">
              {label("heal", "Heal")}
            </button>
            <button type="submit" value="set" className="min-h-11 rounded-xl border border-line-2 px-1 text-sm font-semibold text-soft hover:border-lime">
              {Number.isNaN(typed) ? "Set to" : `Set to ${typed}`}
            </button>
          </div>
          {!healNoop && (
            <button
              type="button"
              onClick={() => send({ mode: "heal", amount: max - shown })}
              className="min-h-11 rounded-xl border border-line-2 text-sm font-semibold text-lime hover:border-lime"
            >
              Heal to full ({max})
            </button>
          )}
          <p className="text-xs text-subtle">
            Enter takes damage. Healing stops at the maximum.{staff ? " Jay and admins can set current hit points above it." : ""}
          </p>
          <Problem text={state.error} />
          <button type="button" onClick={() => setEditing(false)} className="self-start text-sm text-muted underline-offset-4 hover:underline">
            Done
          </button>
        </form>
      )}
    </section>
  );
}

/** Coins on the sheet: the player on an approved character; Jay and admins on submitted ones too. */
export function CoinsPanel({ id, gp, sp, cp, canEdit }: { id: string; gp: number; sp: number; cp: number; canEdit: boolean }) {
  const [state, action, pending] = useActionState(setCoins, idle);
  const [editing, setEditing] = useState(false);
  useCloseOnSuccess(state, () => setEditing(false));

  const coins = [
    { key: "gp", label: "gold", value: gp, min: GP_MIN },
    { key: "sp", label: "silver", value: sp, min: 0 },
    { key: "cp", label: "copper", value: cp, min: 0 },
  ] as const;

  return (
    <Panel
      title="Coins"
      aside={
        canEdit &&
        !editing && (
          <button type="button" onClick={() => setEditing(true)} className={editBtn}>
            Change
          </button>
        )
      }
    >
      {editing ? (
        <form onSubmit={submitWith(action)} className="flex flex-col gap-3">
          <input type="hidden" name="id" value={id} />
          <div className="grid grid-cols-3 gap-2">
            {coins.map((c) => (
              <label key={c.key} className="flex flex-col gap-1.5 text-center text-xs text-muted">
                <input
                  name={c.key}
                  type="number"
                  inputMode="numeric"
                  required
                  step={1}
                  min={c.min}
                  max={COIN_MAX}
                  defaultValue={c.value}
                  className={`${inputCls} text-center`}
                />
                {c.label}
              </label>
            ))}
          </div>
          <p className="text-xs text-subtle">Gold can go below 0 for a debt. Silver and copper can&apos;t.</p>
          <Problem text={state.error} />
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={pending} onClick={() => setEditing(false)} className="min-h-11 rounded-xl border border-line-2 px-4 text-sm text-soft hover:border-lime disabled:opacity-60">
              Cancel
            </button>
            <button type="submit" disabled={pending} className="min-h-11 rounded-xl bg-lime px-4 text-sm font-semibold text-lime-ink hover:brightness-110 disabled:opacity-60">
              {pending ? "Saving…" : "Save coins"}
            </button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-3 gap-2 text-center">
          {coins.map((c) => (
            <div key={c.key} className={`rounded-lg p-2 ${c.value < 0 ? "bg-ember-wash text-ember" : "bg-surface-2"}`}>
              <div className="font-mono text-xl">{c.value}</div>
              <div className="text-xs text-muted">{c.label}</div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

/**
 * Energy drain (WW p. 56): points of Strength and Constitution drained by
 * undead, kept beside the scores and recovered 1 a day. Who may change them
 * follows hit points: the player on an approved character; Jay and admins on
 * submitted ones too.
 */
export function EnergyDrainPanel({
  id,
  scores,
  drained,
  changed,
  canEdit,
}: {
  id: string;
  scores: Record<Drainable, number | null>;
  drained: Record<Drainable, number>;
  /** Changes for a time in force on each score (src/lib/rules/temporary.ts), so "now" matches the abilities panel. */
  changed: Record<Drainable, number[]>;
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState(changeDrain, idle);
  const [editing, setEditing] = useState(false);
  const [ability, setAbility] = useState<Drainable>("con");
  const [amount, setAmount] = useState("");
  useCloseOnSuccess(state, () => {
    setEditing(false);
    setAmount("");
  });

  const any = DRAINABLE.some((a) => drained[a] > 0);
  const typed = amount.trim() === "" ? NaN : Number(amount);
  const label = (mode: DrainChange["mode"], word: string) => {
    if (Number.isNaN(typed)) return word;
    const next = applyDrain(scores[ability], drained[ability], { ability, mode, amount: typed });
    const score = scores[ability];
    return typeof next === "number" && score !== null ? `${word}: ${currentScore(score, next)} left` : word;
  };

  return (
    <Panel
      title="Energy drain"
      aside={
        canEdit && !editing ? (
          <button type="button" onClick={() => setEditing(true)} className={editBtn}>
            Change
          </button>
        ) : (
          "WW p. 56"
        )
      }
    >
      {any ? (
        <ul className="flex flex-col gap-1.5">
          {DRAINABLE.filter((a) => drained[a] > 0).map((a) => {
            const score = scores[a];
            return (
              <li key={a} className="flex flex-col gap-0.5">
                <span className="text-sm">
                  {ABILITY_NAMES[a]} {score ?? "?"}, <span className="text-ember">{drained[a]} drained</span>
                  {score !== null && (
                    <>
                      : <span className="font-mono">{scoreNow(score, changed[a], drained[a]).now}</span> now
                    </>
                  )}
                </span>
                {drainedOut(score, drained[a]) && (
                  <span role="alert" className="text-sm text-ember">
                    Drained to 0: &quot;A character drained to 0 in a score is lost, and becomes an undead of the given type.&quot;
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted">Nothing drained.</p>
      )}
      {any && (
        <p className="text-xs text-subtle">
          Scores recover at a rate of {RECOVERY_PER_DAY} per day. Bonuses and penalties still come from the full score until Jay rules (drain-modifiers).
        </p>
      )}
      {!editing && <Problem text={state.error} />}
      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const submitter = (e.nativeEvent as SubmitEvent).submitter;
            const fd = new FormData(e.currentTarget, submitter instanceof HTMLButtonElement ? submitter : null);
            startTransition(() => action(fd));
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditing(false);
          }}
          className="flex flex-col gap-2 border-t border-rule pt-3"
        >
          <input type="hidden" name="id" value={id} />
          <fieldset className="flex flex-col gap-1.5">
            <legend className="text-[13px] text-muted">Which score?</legend>
            <div className="grid grid-cols-2 gap-2">
              {DRAINABLE.map((a) => (
                <label
                  key={a}
                  className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-2 text-sm font-semibold ${
                    ability === a ? "border-lime text-lime" : "border-line-2 text-soft"
                  }`}
                >
                  <input type="radio" name="ability" value={a} checked={ability === a} onChange={() => setAbility(a)} className="sr-only" />
                  {ABILITY_NAMES[a]}
                </label>
              ))}
            </div>
          </fieldset>
          <label htmlFor={`drain-amount-${id}`} className="text-[13px] text-muted">
            How many points?
          </label>
          <input
            id={`drain-amount-${id}`}
            name="amount"
            type="number"
            inputMode="numeric"
            required
            step={1}
            min={1}
            max={18}
            autoFocus
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={inputCls}
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="submit"
              name="mode"
              value="drain"
              disabled={pending}
              className="min-h-11 rounded-xl border border-ember-edge px-1 text-sm font-semibold text-ember hover:bg-ember-wash disabled:opacity-60"
            >
              {label("drain", "Drain")}
            </button>
            <button
              type="submit"
              name="mode"
              value="recover"
              disabled={pending || drained[ability] === 0}
              className="min-h-11 rounded-xl bg-lime px-1 text-sm font-semibold text-lime-ink hover:brightness-110 disabled:opacity-40"
            >
              {label("recover", "Recover")}
            </button>
          </div>
          <Problem text={state.error} />
          <button type="button" onClick={() => setEditing(false)} className="self-start text-sm text-muted underline-offset-4 hover:underline">
            Done
          </button>
        </form>
      )}
      <details className="text-xs text-subtle">
        <summary className="cursor-pointer">What drains what (WW p. 56)</summary>
        <ul className="mt-2 flex flex-col gap-1">
          {DRAINERS.map((d) => (
            <li key={d.who}>
              {d.who} drain {d.dice} {ABILITY_NAMES[d.ability]}.
            </li>
          ))}
          <li>Scores recover at a rate of {RECOVERY_PER_DAY} per day.</li>
          <li>A character drained to 0 in a score is lost, and becomes an undead of the given type.</li>
          <li>Jay&apos;s ruling: no level drain, only this. A wight&apos;s hit takes as many hit points as the Constitution it drains (drain-hp-current).</li>
        </ul>
      </details>
    </Panel>
  );
}

/** One change in force, as the sheet shows it. `added` is the day it was added (YYYY-MM-DD). */
export type TempRow = { id: string; ability: Ability; amount: number; reason: string; added: string; addedByName: string | null };

/**
 * Scores changed for a time (src/lib/rules/temporary.ts): a Strength spell
 * (WW p. 45), a curse, a disease. The player adds and ends changes once Jay
 * approves the character; Jay and admins once it is submitted. The score
 * itself stays as it is, and every change shows in Jay's log. Bonuses and
 * penalties follow the changed score (table decision temporary-scores).
 */
export function TemporaryChangesPanel({
  id,
  scores,
  drained,
  changes,
  canEdit,
}: {
  id: string;
  scores: Record<Ability, number | null>;
  drained: Record<Ability, number>;
  changes: TempRow[];
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState(addTemporaryChange, idle);
  const [endState, endAction, ending] = useActionState(endTemporaryChange, idle);
  const [editing, setEditing] = useState(false);
  const [ability, setAbility] = useState<Ability>("str");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  useCloseOnSuccess(state, () => {
    setEditing(false);
    setAmount("");
    setReason("");
  });

  const score = scores[ability];
  const typed = amount.trim() === "" ? NaN : Number(amount);
  // The button shows the score the change would leave, as the server works it out.
  const label = (mode: "raise" | "lower", word: string) => {
    if (score === null || !Number.isInteger(typed) || typed < 1 || typed > TEMP_AMOUNT_MAX) return word;
    const s = scoreNow(score, [...amountsFor(changes, ability), mode === "raise" ? typed : -typed], drained[ability]);
    return `${word}: ${s.now} now`;
  };

  return (
    <Panel
      title="Temporary changes"
      aside={
        canEdit && !editing ? (
          <button type="button" onClick={() => setEditing(true)} className={editBtn}>
            Add
          </button>
        ) : undefined
      }
    >
      {changes.length === 0 ? (
        <p className="text-sm text-muted">No scores changed for now.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-rule">
          {changes.map((ch) => (
            <li key={ch.id} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <span className="flex min-w-0 flex-col">
                <span className="text-sm">
                  <span className={`font-mono ${ch.amount > 0 ? "text-lime" : "text-ember"}`}>{formatModifier(ch.amount)}</span>{" "}
                  {ABILITY_NAMES[ch.ability]} <span className="break-words text-soft">· {ch.reason}</span>
                </span>
                <span className="text-xs text-subtle">
                  Added by {ch.addedByName ?? "someone"} on {ch.added}
                </span>
              </span>
              {canEdit && (
                <form action={endAction} className="flex-none">
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="changeId" value={ch.id} />
                  <button
                    type="submit"
                    disabled={ending}
                    aria-label={`End ${formatModifier(ch.amount)} ${ABILITY_NAMES[ch.ability]}, ${ch.reason}`}
                    className={`${editBtn} disabled:opacity-60`}
                  >
                    End
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      <Problem text={endState.error} />
      {!editing && <Problem text={state.error} />}
      {editing && (
        <form
          onSubmit={submitWith(action)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditing(false);
          }}
          className="flex flex-col gap-2 border-t border-rule pt-3"
        >
          <input type="hidden" name="id" value={id} />
          <fieldset className="flex flex-col gap-1.5">
            <legend className="text-[13px] text-muted">Which score?</legend>
            <div className="grid grid-cols-2 gap-2">
              {ABILITIES.map((a) => (
                <label
                  key={a}
                  className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-2 text-sm font-semibold has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40 ${
                    ability === a ? "border-lime text-lime" : "border-line-2 text-soft"
                  }`}
                >
                  <input
                    type="radio"
                    name="ability"
                    value={a}
                    checked={ability === a}
                    disabled={scores[a] === null}
                    onChange={() => setAbility(a)}
                    className="sr-only"
                  />
                  {ABILITY_NAMES[a]}
                </label>
              ))}
            </div>
          </fieldset>
          <label htmlFor={`temp-amount-${id}`} className="text-[13px] text-muted">
            How many points?
          </label>
          <input
            id={`temp-amount-${id}`}
            name="amount"
            type="number"
            inputMode="numeric"
            required
            step={1}
            min={1}
            max={TEMP_AMOUNT_MAX}
            autoFocus
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={inputCls}
          />
          <label htmlFor={`temp-reason-${id}`} className="text-[13px] text-muted">
            What causes it?
          </label>
          <input
            id={`temp-reason-${id}`}
            name="reason"
            required
            maxLength={TEMP_REASON_MAX}
            placeholder="Strength spell, 8 game hours"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={`${inputCls} font-sans text-sm`}
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="submit"
              name="mode"
              value="raise"
              disabled={pending}
              className="min-h-11 rounded-xl bg-lime px-1 text-sm font-semibold text-lime-ink hover:brightness-110 disabled:opacity-60"
            >
              {label("raise", "Raise")}
            </button>
            <button
              type="submit"
              name="mode"
              value="lower"
              disabled={pending}
              className="min-h-11 rounded-xl border border-ember-edge px-1 text-sm font-semibold text-ember hover:bg-ember-wash disabled:opacity-60"
            >
              {label("lower", "Lower")}
            </button>
          </div>
          <Problem text={state.error} />
          <button type="button" onClick={() => setEditing(false)} className="self-start text-sm text-muted underline-offset-4 hover:underline">
            Done
          </button>
        </form>
      )}
      <p className="text-xs text-subtle">
        A change lasts until it is ended here. The score itself stays as it is, and the changed score stays between 3 and 18
        (Jay&apos;s ruling ability-range). Each change shows in Jay&apos;s log.
      </p>
      <p className="text-xs text-subtle">
        While a score is changed, its bonuses and penalties follow the changed score, and a hit die rolled then uses it. Energy
        drain still counts from the full score (table decision, 30 Nov 2026).
      </p>
    </Panel>
  );
}
