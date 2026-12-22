"use client";

import { useActionState, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { maxPieces, pieces, piecesLeft, rowLabel, type Supply } from "@/lib/rules/supplies";
import { setItemLeft, useItem, type GearResult } from "../gear-actions";

/** One supply on the sheet: what the Use window needs to know about the item. */
export type SupplyTarget = { itemId: string; name: string; quantity: number; used: number; supply: Supply };

const idle: GearResult = { error: null, at: 0 };
const plainButton = "min-h-11 rounded-xl border border-line-2 px-4 text-sm font-semibold text-soft hover:border-lime disabled:opacity-40";
const limeButton = "min-h-11 rounded-xl bg-lime px-4 text-sm font-semibold text-lime-ink hover:brightness-110 disabled:opacity-60";
const stepButton = "size-11 border border-line-2 text-lg text-muted hover:text-lime disabled:opacity-30";
const numberInput =
  "h-11 border-y border-line-2 bg-ink text-center font-mono text-[15px] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none";

/**
 * The Use button on a supply (WW p. 17 packs, src/lib/rules/supplies.ts), and
 * the window it opens: use some, put some back, or set what's left. `verb`
 * names the button ("Shoot" on the weapon table).
 */
export function UseButton({ characterId, target, verb = "Use" }: { characterId: string; target: SupplyTarget; verb?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        aria-label={`${verb} ${target.name}`}
        className="min-h-9 flex-none rounded-lg border border-line-2 px-3 text-[13px] font-semibold text-soft hover:border-lime hover:text-lime"
      >
        {verb}
      </button>
      {open && <UseDialog characterId={characterId} target={target} verb={verb} onClose={() => setOpen(false)} />}
    </>
  );
}

function UseDialog({ characterId, target, verb, onClose }: { characterId: string; target: SupplyTarget; verb: string; onClose: () => void }) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement | null>(null);
  const { supply, name } = target;
  const left = piecesLeft(target, supply);
  const [spent, spendAction, spendPending] = useActionState(useItem, idle);
  const [leftState, leftAction, leftPending] = useActionState(setItemLeft, idle);
  const [n, setN] = useState(1);
  const [typed, setTyped] = useState(String(left));

  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  // Close after a change went through; after a problem the window stays open with it.
  useEffect(() => {
    if ((spent.at && !spent.error) || (leftState.at && !leftState.error)) ref.current?.close();
  }, [spent, leftState]);

  const close = () => ref.current?.close();
  const last = `That's the last of ${name}. It comes off your gear.`;
  const error = [spent, leftState].sort((a, b) => b.at - a.at)[0].error;
  const most = maxPieces(supply);
  const count = Math.max(1, Math.min(n, most));

  const confirmUse = (e: FormEvent<HTMLFormElement>) => {
    const back = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "on";
    if (!back && count >= left && !confirm(last)) e.preventDefault();
  };
  const confirmSet = (e: FormEvent<HTMLFormElement>) => {
    if (Number(typed) === 0 && !confirm(last)) e.preventDefault();
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && close()}
      // The dialog sits in a gear row or table cell in the DOM and would inherit its nowrap and alignment.
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl border border-line-2 bg-surface p-0 text-left text-base whitespace-normal text-parchment backdrop:bg-ink/75"
    >
      <div className="flex flex-col gap-4 px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id={titleId} className="font-display text-2xl leading-tight break-words text-parchment-2">
              {name}
            </h2>
            <p className="text-sm text-muted">{rowLabel(target, supply)}</p>
          </div>
          <button
            type="button"
            onClick={close}
            className="min-h-9 shrink-0 rounded-lg border border-line-2 px-3 text-[13px] font-semibold text-soft hover:border-lime"
          >
            Close
          </button>
        </div>

        <form action={spendAction} onSubmit={confirmUse} className="flex flex-col gap-3">
          <input type="hidden" name="id" value={characterId} />
          <input type="hidden" name="itemId" value={target.itemId} />
          <div className="flex items-center">
            <button type="button" onClick={() => setN(Math.max(1, count - 1))} disabled={count <= 1} aria-label="One fewer" className={`${stepButton} rounded-l-xl`}>
              −
            </button>
            <input
              type="number"
              inputMode="numeric"
              name="n"
              min={1}
              max={most}
              value={n}
              onChange={(e) => setN(Number(e.target.value))}
              aria-label="How many"
              className={`${numberInput} w-16`}
            />
            <button type="button" onClick={() => setN(count + 1)} disabled={count >= most} aria-label="One more" className={`${stepButton} rounded-r-xl`}>
              +
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" name="back" value="off" disabled={spendPending || count > left} className={limeButton}>
              {verb} {pieces(supply, count)}
            </button>
            <button type="submit" name="back" value="on" disabled={spendPending || left + count > most} className={plainButton}>
              Got {pieces(supply, count)} back
            </button>
          </div>
        </form>

        <form action={leftAction} onSubmit={confirmSet} className="flex flex-wrap items-center gap-2 border-t border-rule pt-4">
          <input type="hidden" name="id" value={characterId} />
          <input type="hidden" name="itemId" value={target.itemId} />
          <label htmlFor={`${titleId}-left`} className="text-sm text-muted">
            Or set what&apos;s left
          </label>
          <input
            id={`${titleId}-left`}
            type="number"
            inputMode="numeric"
            name="left"
            min={0}
            max={most}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className={`${numberInput} w-20 rounded-xl border-x`}
          />
          <button type="submit" disabled={leftPending || typed === "" || Number(typed) === left} className={plainButton}>
            Save
          </button>
        </form>

        {error && (
          <p role="alert" className="rounded-lg border border-ember-edge bg-ember-wash px-3 py-2 text-sm text-ember">
            {error}
          </p>
        )}
        <p className="text-xs text-subtle">
          The vault never uses anything up by itself: the books don&apos;t say how fast it goes.
          {supply.size > 1 &&
            ` A part-used ${supply.pack[0]} still weighs its full units until it's empty (pending ruling, WW p. 16).`}
        </p>
      </div>
    </dialog>
  );
}
