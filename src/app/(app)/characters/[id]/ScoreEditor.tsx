"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import type { CharacterClass } from "@/db/schema";
import { ABILITY_NAMES, abilityModifier, formatModifier, type Ability } from "@/lib/rules/abilities";
import { knockOn } from "@/lib/rules/knock-on";
import { ABILITY_MAX, ABILITY_MIN, REASON_MAX } from "@/lib/rules/overrides";
import { scoreNow, TEMP_AMOUNT_MAX, TEMP_REASON_MAX, type ScoreNow } from "@/lib/rules/temporary";
import { addTemporaryChange, changeScore, type StatResult } from "../stat-actions";

/** One ability tile: the full score, the changes for a time in force on it, and points drained (WW p. 56). */
export type AbilityTile = {
  a: Ability;
  score: number | null;
  amounts: number[];
  drained: number;
  handSet: boolean;
};

const idle: StatResult = { error: null, at: 0 };
const stepButton = "size-12 border border-line-2 text-xl text-muted hover:text-lime disabled:opacity-30";
const limeButton = "min-h-11 rounded-xl bg-lime px-4 text-sm font-semibold text-lime-ink hover:brightness-110 disabled:opacity-60";

/**
 * The six scores (WW p. 5), three across. When the viewer can change them, a
 * tile opens the score editor: raise or lower the score for a time (a
 * Strength spell, WW p. 45) or for good (table decision permanent-scores),
 * with what the new score changes listed before it is saved.
 */
export function AbilityTiles({
  id,
  tiles,
  classes,
  canEdit,
}: {
  id: string;
  tiles: AbilityTile[];
  classes: CharacterClass[];
  canEdit: boolean;
}) {
  const [open, setOpen] = useState<Ability | null>(null);
  const editing = tiles.find((t) => t.a === open && t.score !== null);
  return (
    <>
      <ul className="grid grid-cols-3 gap-2">
        {tiles.map((t) => {
          const now = t.score === null ? null : scoreNow(t.score, t.amounts, t.drained);
          const body = <TileBody tile={t} now={now} />;
          const box = `flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-center ${
            t.score === null ? "border border-dashed border-line text-subtle" : "bg-surface-2"
          }`;
          return (
            <li key={t.a} className="flex">
              {canEdit && t.score !== null ? (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-label={`Change ${ABILITY_NAMES[t.a]}, ${t.score}`}
                  onClick={() => setOpen(t.a)}
                  className={`${box} border border-transparent hover:border-lime focus-visible:border-lime`}
                >
                  {body}
                </button>
              ) : (
                <div className={box}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      {canEdit && <p className="text-xs text-subtle">Tap a score to change it for a time or for good.</p>}
      {editing && <ScoreDialog id={id} tile={editing} classes={classes} onClose={() => setOpen(null)} />}
    </>
  );
}

function TileBody({ tile, now }: { tile: AbilityTile; now: ScoreNow | null }) {
  const { a, score } = tile;
  const mod = now === null ? null : abilityModifier(now.changed);
  const changed = tile.amounts.length > 0;
  return (
    <>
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
          {tile.handSet && <span className="text-[11px] text-amber">Set by hand</span>}
          {(changed || now.drained > 0) && (
            <span className={`text-[11px] ${now.now < score ? "text-ember" : now.now > score ? "text-lime" : "text-muted"}`}>{now.now} now</span>
          )}
        </>
      )}
    </>
  );
}

type Lasting = "time" | "good";

function ScoreDialog({ id, tile, classes, onClose }: { id: string; tile: AbilityTile; classes: CharacterClass[]; onClose: () => void }) {
  const titleId = useId();
  const reasonId = useId();
  const ref = useRef<HTMLDialogElement | null>(null);
  const [lasting, setLasting] = useState<Lasting>("time");
  const [step, setStep] = useState(0);
  const [reason, setReason] = useState("");
  const [timeState, timeAction, timePending] = useActionState(addTemporaryChange, idle);
  const [goodState, goodAction, goodPending] = useActionState(changeScore, idle);
  const pending = timePending || goodPending;
  const name = ABILITY_NAMES[tile.a];
  const full = tile.score!;

  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  // Close after a change went through; after a problem the window stays open with it.
  useEffect(() => {
    if ((timeState.at && !timeState.error) || (goodState.at && !goodState.error)) ref.current?.close();
  }, [timeState, goodState]);
  const close = () => ref.current?.close();

  // The score as it stands, and as it would after the change (src/lib/rules/temporary.ts).
  const before = scoreNow(full, tile.amounts, tile.drained);
  const after = lasting === "time" ? scoreNow(full, [...tile.amounts, step], tile.drained) : scoreNow(full + step, tile.amounts, tile.drained);
  // For a time a change moves up to 15 points (temporary.ts); for good the score stays within 3 to 18 (Jay's ruling ability-range).
  const lowest = lasting === "time" ? -TEMP_AMOUNT_MAX : ABILITY_MIN - full;
  const highest = lasting === "time" ? TEMP_AMOUNT_MAX : ABILITY_MAX - full;
  const effects = step === 0 ? [] : knockOn({ ability: tile.a, from: before.changed, to: after.changed, classes, lasting });
  const error = lasting === "time" ? timeState.error : goodState.error;
  const reasonMax = lasting === "time" ? TEMP_REASON_MAX : REASON_MAX;

  const switchTo = (l: Lasting) => {
    setLasting(l);
    setStep(0);
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && close()}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-line-2 bg-surface p-0 text-left text-base text-parchment backdrop:bg-ink/75"
    >
      <form action={lasting === "time" ? timeAction : goodAction} className="flex flex-col gap-4 px-5 py-4">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="ability" value={tile.a} />
        {lasting === "time" ? (
          <>
            <input type="hidden" name="mode" value={step < 0 ? "lower" : "raise"} />
            <input type="hidden" name="amount" value={Math.abs(step)} />
          </>
        ) : (
          <input type="hidden" name="score" value={full + step} />
        )}

        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id={titleId} className="font-display text-2xl leading-tight text-parchment-2">
              Change {name}
            </h2>
            <p className="text-sm text-muted">
              Score {full}
              {before.now !== full ? `, ${before.now} now` : ""}
            </p>
          </div>
          <button type="button" onClick={close} className="min-h-9 shrink-0 rounded-lg border border-line-2 px-3 text-[13px] font-semibold text-soft hover:border-lime">
            Close
          </button>
        </div>

        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="sr-only">How long it lasts</legend>
          {(
            [
              ["time", "For a time", "A spell, a curse. Ends later."],
              ["good", "For good", "The score itself changes."],
            ] as const
          ).map(([value, label, hint]) => (
            <label
              key={value}
              className={`flex min-h-11 cursor-pointer flex-col justify-center rounded-xl border px-3 py-2 ${
                lasting === value ? "border-lime text-lime" : "border-line-2 text-soft"
              }`}
            >
              <input type="radio" name="lasting" value={value} checked={lasting === value} onChange={() => switchTo(value)} className="sr-only" />
              <span className="text-sm font-semibold">{label}</span>
              <span className="text-xs text-muted">{hint}</span>
            </label>
          ))}
        </fieldset>

        <div className="flex items-center justify-center gap-4">
          <div className="flex items-center">
            <button type="button" onClick={() => setStep(step - 1)} disabled={step <= lowest} aria-label={`Lower ${name}`} className={`${stepButton} rounded-l-xl`}>
              −
            </button>
            <output aria-live="polite" className="flex h-12 min-w-24 items-center justify-center border-y border-line-2 px-3 font-mono text-lg">
              {lasting === "time" ? (step === 0 ? "0" : formatModifier(step)) : full + step}
            </output>
            <button type="button" onClick={() => setStep(step + 1)} disabled={step >= highest} aria-label={`Raise ${name}`} className={`${stepButton} rounded-r-xl`}>
              +
            </button>
          </div>
          <p className="font-mono text-sm text-muted">
            {before.now} → <span className={after.now > before.now ? "text-lime" : after.now < before.now ? "text-ember" : ""}>{after.now}</span> now
          </p>
        </div>

        {step !== 0 && (
          <div className="flex flex-col gap-1.5 rounded-xl bg-surface-2 px-3 py-2.5">
            <h3 className="text-[13px] font-semibold text-muted">What changes</h3>
            <ul className="flex list-disc flex-col gap-1 pl-4 text-sm">
              {effects.map((line) => (
                <li key={line}>{line}</li>
              ))}
              {after.limited && <li className="text-amber">Kept within 3 to 18 (Jay&apos;s ruling ability-range).</li>}
            </ul>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor={reasonId} className="text-[13px] text-muted">
            {lasting === "time" ? "What causes it?" : "What changed it for good?"}
          </label>
          <input
            id={reasonId}
            name="reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={reasonMax}
            required
            placeholder={lasting === "time" ? "Strength spell, 8 game hours" : "Why the score changed"}
            className="h-11 rounded-xl border border-line-2 bg-ink px-3 text-[15px]"
          />
          {lasting === "good" && <p className="text-xs text-subtle">The score is marked as set by hand, and Jay sees the change in the log.</p>}
        </div>

        {error && (
          <p role="alert" className="text-sm text-ember">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-subtle">Undo it later on the History tab.</p>
          <button type="submit" disabled={pending || step === 0 || reason.trim() === ""} className={limeButton}>
            {pending ? "Saving…" : lasting === "time" ? "Save for a time" : "Save for good"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
