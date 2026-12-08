"use client";

import { useRef, useState } from "react";
import { bandFor } from "@/lib/rules/encumbrance";
import { setKit } from "../../actions";
import { PickedFields, pickedTotals, PriceListRows, PriceSearch, type PriceRow } from "../../PriceList";
import { SubmitButton } from "./forms";

export type KitRow = PriceRow;

/**
 * The gear dialog: tick everything on the price list in one go, then save.
 * It opens on the current kit and replaces it on save (setKit). `otherUnits`
 * counts carried items the dialog doesn't manage, so the totals stay honest.
 */
export function KitPicker({
  id,
  rows,
  initial,
  otherUnits,
  max,
}: {
  id: string;
  rows: KitRow[];
  initial: Record<string, number>;
  otherUnits: number;
  max: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [qty, setQty] = useState<Record<string, number>>(initial);
  const [filter, setFilter] = useState("");

  const open = () => {
    setQty(initial);
    setFilter("");
    dialog.current?.showModal();
  };

  const { picked, units: kitUnits, gp, gpOpen } = pickedTotals(rows, qty);
  const units = otherUnits + kitUnits;
  const band = bandFor(units);

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="min-h-11 rounded-xl bg-lime px-4 text-sm font-semibold text-lime-ink hover:brightness-110"
      >
        Choose gear
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="kit-title"
        className="m-0 h-dvh max-h-none w-full max-w-none bg-surface text-parchment backdrop:bg-black/70 sm:m-auto sm:h-[85dvh] sm:max-w-[760px] sm:rounded-2xl sm:border sm:border-line"
      >
        <form action={setKit} onSubmit={() => dialog.current?.close()} className="flex h-full flex-col">
          <input type="hidden" name="id" value={id} />
          <PickedFields picked={picked} qty={qty} />

          <div className="flex flex-col gap-3 border-b border-line px-5 pb-4 pt-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="kit-title" className="font-display text-3xl text-parchment-2">
                Choose gear
              </h2>
              <span className="text-xs text-subtle">Woundwort&apos;s Warren pp. 17, 18</span>
            </div>
            <p className="text-sm text-muted">
              Tick everything you want and set how many. Saving replaces your kit. Weight is in units (p. 18).
            </p>
            <PriceSearch value={filter} onChange={setFilter} />
          </div>

          <div className="flex-1 overflow-y-auto px-5 pb-3">
            <PriceListRows rows={rows} filter={filter} qty={qty} max={max} onQty={(key, n) => setQty((q) => ({ ...q, [key]: n }))} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-2 px-5 py-4">
            <div className="text-sm" aria-live="polite">
              <div>
                {picked.length} item{picked.length === 1 ? "" : "s"} · <span className="font-mono">{units}</span> units ·{" "}
                {band.name}
                {band.move ? `, move ${band.move}` : ""}
              </div>
              <div className="text-xs text-subtle">
                Price list total {gp} gp{gpOpen ? " plus items priced by Jay" : ""}. Not taken from your gold (campaign ruling).
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => dialog.current?.close()}
                className="min-h-11 rounded-xl border border-line-2 px-4 text-sm text-soft hover:border-lime"
              >
                Cancel
              </button>
              <SubmitButton pendingText="Saving…">Save kit</SubmitButton>
            </div>
          </div>
        </form>
      </dialog>
    </>
  );
}
