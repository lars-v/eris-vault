"use client";

import { Fragment, useEffect, useId, useRef, useState } from "react";
import { formatModifier } from "@/lib/rules/abilities";
// Types only: the figures are worked out on the server by weaponTable (src/lib/rules/weapons.ts).
import type { RangeBand, RollPart, WeaponRow, WeaponView } from "@/lib/rules/weapons";

/** The look of a weapon name that opens its window: plain text with a dotted underline. */
const weaponLink =
  "cursor-pointer text-left underline decoration-line-2 decoration-dotted underline-offset-4 hover:text-lime hover:decoration-lime";

const USE_TITLE = { melee: "Melee", hurled: "Thrown", missile: "Missile" } as const;

/**
 * A carried weapon's name. Tapping it opens the weapon window: to hit and
 * damage for every way the weapon is used, each with the parts that make it up
 * and the page that says so (WW pp. 5, 10, 21; Monsters & Treasure pp. 30-31).
 */
export function WeaponName({ weapon, className = "" }: { weapon: WeaponView; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={`${weaponLink} ${className}`}>
        {weapon.name}
      </button>
      {open && <WeaponDialog weapon={weapon} onClose={() => setOpen(false)} />}
    </>
  );
}

function WeaponDialog({ weapon, onClose }: { weapon: WeaponView; onClose: () => void }) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);

  const close = () => ref.current?.close();

  // A dagger's melee and thrown rows carry the same notes about the item: show each once.
  const seen = new Set<string>();
  const notes = weapon.rows.flatMap((r) => r.notes).filter((n) => !seen.has(n.text) && seen.add(n.text));
  const warnings = notes.filter((n) => n.tone === "amber");
  const plain = notes.filter((n) => n.tone === "plain");

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      // A tap on the backdrop lands on the dialog itself; taps inside land on its content.
      onClick={(e) => e.target === e.currentTarget && close()}
      // The dialog sits in a table cell or gear row in the DOM and would inherit its nowrap and alignment.
      className="m-auto max-h-[85vh] w-[min(40rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line-2 bg-surface p-0 text-left text-base whitespace-normal text-parchment backdrop:bg-ink/75"
    >
      <div className="flex max-h-[85vh] flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-rule px-5 py-4">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-subtle">{weapon.kind} · WW p. 21</span>
            <h2 id={titleId} className="font-display text-3xl leading-tight break-words text-parchment-2">
              {weapon.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={close}
            className="min-h-9 shrink-0 rounded-lg border border-line-2 px-3 text-[13px] font-semibold text-soft hover:border-lime"
          >
            Close
          </button>
        </div>
        <div className="flex flex-col gap-5 overflow-y-auto px-5 py-4">
          {warnings.map((n) => (
            <p key={n.text} className="rounded-lg border border-amber-edge bg-amber-wash px-3 py-2 text-sm text-amber">
              {n.text}
            </p>
          ))}
          {weapon.rows.map((r) => (
            <UseSection key={r.use} row={r} />
          ))}
          <footer className="flex flex-col gap-1 border-t border-rule pt-3 text-xs text-subtle">
            {[...plain.map((n) => n.text), ...weapon.notes].map((t) => (
              <p key={t}>{t}</p>
            ))}
            <p>
              Add the to-hit bonus to the d20 roll. The roll needed for each armor class is on the Play tab, under Roll to
              hit on d20 (WW p. 20).
            </p>
          </footer>
        </div>
      </div>
    </dialog>
  );
}

function UseSection({ row: r }: { row: WeaponRow }) {
  return (
    <section aria-label={USE_TITLE[r.use]} className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-subtle">{USE_TITLE[r.use]}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <Figure title="To hit" total={formatModifier(r.toHit)} parts={r.hitParts} />
        <Figure title="Damage" total={r.damage} parts={r.damageParts} die />
      </div>
      {r.bands && <Bands bands={r.bands} />}
    </section>
  );
}

/** A total and the parts that make it up. `die` starts the list with the 1d6 every weapon rolls (WW p. 21). */
function Figure({ title, total, parts, die = false }: { title: string; total: string; parts: RollPart[]; die?: boolean }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line px-3 py-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold text-muted">{title}</span>
        <span className="font-mono text-2xl text-parchment-2">{total}</span>
      </div>
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 border-t border-rule pt-2 text-sm">
        {die && <Part label="Die" source="WW p. 21" value="1d6" />}
        {parts.map((p) => (
          <Part key={p.label} label={p.label} source={p.source} value={p.value === null ? "-" : formatModifier(p.value)} />
        ))}
      </dl>
    </div>
  );
}

function Part({ label, source, value }: { label: string; source: string; value: string }) {
  return (
    <Fragment>
      <dt className="min-w-0 text-soft">
        {label} <span className="text-xs whitespace-nowrap text-subtle">{source}</span>
      </dt>
      <dd className="text-right font-mono">{value}</dd>
    </Fragment>
  );
}

function Bands({ bands }: { bands: RangeBand[] }) {
  const th = "px-2 py-1 font-normal";
  return (
    <div className="flex flex-col gap-1">
      <table className="text-sm">
        <thead>
          <tr className="text-left text-xs text-subtle">
            <th className={th}>Range</th>
            <th className={th}>Feet</th>
            <th className={`${th} text-right`}>To hit</th>
          </tr>
        </thead>
        <tbody>
          {bands.map((b) => (
            <tr key={b.name} className="border-t border-rule">
              <td className="px-2 py-1">{b.name}</td>
              <td className="px-2 py-1 font-mono">{b.feet}</td>
              <td className="px-2 py-1 text-right font-mono">{formatModifier(b.toHit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-subtle">Short range is +0 to hit, medium -1, long -2 (WW p. 21).</p>
    </div>
  );
}
