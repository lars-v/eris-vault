"use client";

/**
 * The price list (WW p. 17, weights p. 18) as a list to tick, with how many of
 * each. Shared by the wizard's Choose gear dialog (build/kit.tsx) and the
 * sheet's Add from price list dialog (GearPanel.tsx), so both work the same.
 */

export type PriceRow = {
  key: string;
  name: string;
  category: "weapon" | "armor" | "gear";
  cost: string;
  costGp: number | null;
  enc: number;
  /** Set when the class can't use it (classAllows). It may still be carried (Jay's ruling carry-unusable-gear). */
  why: string | null;
};

const SECTIONS = [
  { category: "weapon", title: "Weapons" },
  { category: "armor", title: "Armor" },
  { category: "gear", title: "Dungeon gear" },
] as const;

export const unitsText = (n: number) => (n === 0 ? "no weight" : `${n} unit${n === 1 ? "" : "s"}`);

/** What the ticked rows add up to: weight in units, and the price where it's a fixed number. */
export function pickedTotals(rows: PriceRow[], qty: Record<string, number>) {
  const picked = rows.filter((r) => (qty[r.key] ?? 0) > 0);
  return {
    picked,
    units: picked.reduce((s, r) => s + r.enc * qty[r.key], 0),
    gp: picked.reduce((s, r) => s + (r.costGp ?? 0) * qty[r.key], 0),
    gpOpen: picked.some((r) => r.costGp === null),
  };
}

/** One hidden `qty:<key>` field per ticked row, for the form that saves them. */
export function PickedFields({ picked, qty }: { picked: PriceRow[]; qty: Record<string, number> }) {
  return picked.map((r) => <input key={r.key} type="hidden" name={`qty:${r.key}`} value={qty[r.key]} />);
}

export function PriceSearch({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Find an item"
      aria-label="Find an item"
      className="min-h-11 rounded-xl border border-line-2 bg-ink px-3 text-[15px] text-parchment"
    />
  );
}

/**
 * The rows, in sections, narrowed by `filter`. Ticking a row sets it to 1;
 * a number box then sets how many, from 0 (unticks) to `max`.
 */
export function PriceListRows({
  rows,
  filter,
  qty,
  max,
  onQty,
}: {
  rows: PriceRow[];
  filter: string;
  qty: Record<string, number>;
  max: number;
  onQty: (key: string, n: number) => void;
}) {
  const f = filter.trim().toLowerCase();
  const shown = f ? rows.filter((r) => r.name.toLowerCase().includes(f)) : rows;
  const set = (key: string, n: number) => onQty(key, Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0);

  return (
    <>
      {SECTIONS.map(({ category, title }) => {
        const list = shown.filter((r) => r.category === category);
        if (list.length === 0) return null;
        return (
          <fieldset key={category} className="mb-4">
            <legend className="sticky top-0 z-10 w-full bg-surface py-2 text-[13px] font-semibold uppercase tracking-[0.14em] text-subtle">
              {title}
            </legend>
            <ul className="flex flex-col divide-y divide-rule">
              {list.map((r) => {
                const n = qty[r.key] ?? 0;
                return (
                  <li key={r.key} className="flex items-center gap-3 py-1.5">
                    <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        checked={n > 0}
                        onChange={(e) => set(r.key, e.target.checked ? Math.max(1, n) : 0)}
                        className="size-5 flex-none accent-lime"
                      />
                      <span className="flex flex-col">
                        <span className="text-[15px]">{r.name}</span>
                        <span className="text-xs text-subtle">
                          {r.cost} · {unitsText(r.enc)}
                          {r.why && <span className="text-amber"> · Can carry, can&apos;t use. {r.why}</span>}
                        </span>
                      </span>
                    </label>
                    {n > 0 && (
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={max}
                        value={n}
                        onChange={(e) => set(r.key, Number(e.target.value))}
                        aria-label={`How many ${r.name}`}
                        className="min-h-11 w-16 rounded-xl border border-line-2 bg-ink px-2 text-center font-mono text-[15px]"
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </fieldset>
        );
      })}
      {shown.length === 0 && <p className="py-6 text-sm text-subtle">Nothing on the price list matches.</p>}
    </>
  );
}
