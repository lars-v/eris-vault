"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
// Types only: the book text comes from /api/spells/[key], behind sign-in.
import type { Passage, SpellRulingView, SpellTextView, TextBlock } from "@/lib/rules/spell-text";
import { ordinal } from "@/lib/rules/spells";

/** The look of a spell name in a list of spells: a chip that reads as tappable. */
export const spellChip =
  "cursor-pointer rounded-full border border-line-2 px-2.5 py-0.5 text-sm hover:border-lime hover:text-lime";

// One request per spell per page load. A failed request is dropped so the next tap tries again.
const cache = new Map<string, Promise<SpellTextView>>();

function load(key: string): Promise<SpellTextView> {
  let p = cache.get(key);
  if (!p) {
    p = fetch(`/api/spells/${encodeURIComponent(key)}`).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<SpellTextView>;
    });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

/** The marks a spell carries on the sheet's lists (WW pp. 28-29), shown the way the book shows them. */
export type SpellMarks = {
  /** Starred: a Greyhawk spell, "optionally available". */
  greyhawk?: boolean;
  /** Underlined, for a chaotic cleric: only the reverse can be cast. */
  reversed?: boolean;
};

/** "*Shield", "Bless (reversed)": a spell's name with its marks, for places that only take text. */
export function markedName(name: string, { greyhawk = false, reversed = false }: SpellMarks): string {
  return `${greyhawk ? "*" : ""}${name}${reversed ? " (reversed)" : ""}`;
}

/** A spell name that opens what the book says about the spell (src/lib/rules/spell-text.ts). */
export function SpellName({
  spellKey,
  name,
  className = spellChip,
  greyhawk = false,
  reversed = false,
}: { spellKey: string; name: string; className?: string } & SpellMarks) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={className}>
        <SpellLabel name={name} greyhawk={greyhawk} reversed={reversed} />
      </button>
      {open && <SpellDialog spellKey={spellKey} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

/** A spell's name with its list marks: "*" before a Greyhawk spell, "reversed" after one a chaotic cleric casts reversed. */
export function SpellLabel({ name, greyhawk = false, reversed = false }: { name: string } & SpellMarks) {
  return (
    <>
      {greyhawk && (
        <span title="Greyhawk spell, optionally available (WW pp. 28-29)">
          <span aria-hidden="true">*</span>
          <span className="sr-only">Greyhawk spell: </span>
        </span>
      )}
      {name}
      {reversed && <span className="text-xs text-ember"> reversed</span>}
    </>
  );
}

function SpellDialog({ spellKey, name, onClose }: { spellKey: string; name: string; onClose: () => void }) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement | null>(null);
  const [view, setView] = useState<SpellTextView | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    let live = true;
    load(spellKey).then(
      (v) => live && setView(v),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [spellKey]);

  const close = () => ref.current?.close();

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      // A tap on the backdrop lands on the dialog itself; taps inside land on its content.
      onClick={(e) => e.target === e.currentTarget && close()}
      className="m-auto max-h-[85vh] w-[min(42rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line-2 bg-surface p-0 text-parchment backdrop:bg-ink/75"
    >
      <div className="flex max-h-[85vh] flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-rule px-5 py-4">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-subtle">
              {view ? `${view.spell.cls === "cleric" ? "Cleric" : "Magic-user"} spell · ${ordinal(view.spell.level)} level` : "Spell"}
            </span>
            <h2 id={titleId} className="font-display text-3xl leading-tight text-parchment-2">
              {name}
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
        <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
          {view ? (
            <SpellBody view={view} />
          ) : failed ? (
            <p role="alert" className="rounded-lg border border-ember-edge bg-ember-wash px-3 py-2 text-sm text-ember">
              The spell text didn&apos;t load. Close this and try again.
            </p>
          ) : (
            <p className="text-sm text-muted">Loading the spell text…</p>
          )}
        </div>
      </div>
    </dialog>
  );
}

function SpellBody({ view }: { view: SpellTextView }) {
  return (
    <>
      <PassageView p={view.text} />
      {view.notes.map((p, i) => (
        <PassageView key={i} p={p} note />
      ))}
      {view.rulings.map((r) => (
        <RulingLine key={r.key} ruling={r} staff={view.staff} />
      ))}
      {view.refs.length > 0 && (
        <section className="flex flex-col gap-3 border-t border-rule pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-subtle">Text it is built on</h3>
          {view.refs.map((p, i) => (
            <PassageView key={i} p={p} />
          ))}
        </section>
      )}
      <footer className="flex flex-col gap-1 border-t border-rule pt-3 text-xs text-subtle">
        {view.general.blocks.map((b, i) =>
          typeof b === "string" ? (
            <p key={i}>
              {b} (WW {pageLabel(view.general.page)})
            </p>
          ) : null,
        )}
      </footer>
    </>
  );
}

function pageLabel(page: string): string {
  return page.includes("-") ? `pp. ${page}` : `p. ${page}`;
}

/** A passage from Woundwort's Warren. A note (casting time, list marks) is set smaller, under the spell's own text. */
function PassageView({ p, note = false }: { p: Passage; note?: boolean }) {
  return (
    <article className={`flex flex-col gap-2 border-l-2 pl-3 ${note ? "border-line-2" : "border-lime-edge"}`}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className={`font-semibold text-parchment-2 ${note ? "text-xs" : "text-sm"}`}>{p.title}</span>
        <span className="text-xs text-subtle">Woundwort&apos;s Warren {pageLabel(p.page)}</span>
      </div>
      {p.blocks.map((b, i) => (
        <Block key={i} b={b} small={note} />
      ))}
    </article>
  );
}

function Block({ b, small = false }: { b: TextBlock; small?: boolean }) {
  if (typeof b === "string") return <p className={`leading-relaxed text-soft ${small ? "text-sm" : "text-[15px]"}`}>{b}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-soft">
        {b.head.length > 0 && (
          <thead>
            <tr>
              {b.head.map((h) => (
                <th key={h} scope="col" className="px-2 py-1 text-left text-xs font-semibold text-subtle">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {b.rows.map((r, i) => (
            <tr key={i} className="border-t border-rule">
              {r.map((c, j) => (
                <td key={j} className="whitespace-pre-line px-2 py-1 align-top tabular-nums">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RulingLine({ ruling, staff }: { ruling: SpellRulingView; staff: boolean }) {
  if (ruling.status === "decided" && ruling.answer) {
    return <p className="rounded-xl border border-lime-edge bg-lime-wash px-3 py-2 text-sm text-lime">Jay&apos;s ruling: {ruling.answer}</p>;
  }
  return staff ? (
    <Link href={`/gm/rulings#ruling-${ruling.key}`} className="text-sm text-lime underline-offset-4 hover:underline">
      Open ruling: {ruling.key}
    </Link>
  ) : (
    <p className="text-sm text-subtle">Waiting on Jay&apos;s ruling ({ruling.key}).</p>
  );
}
