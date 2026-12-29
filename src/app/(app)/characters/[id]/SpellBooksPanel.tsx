"use client";

import { startTransition, useActionState, useState } from "react";
import { Panel } from "@/components/ui";
import { RulingNote, type RulingSummary } from "@/components/RulingNote";
import { ordinal } from "@/lib/rules/levelup";
import { bookWord, spellBookName, spellBookSeller, SPELL_BOOK_UNITS, type SpellBookState } from "@/lib/rules/spell-books";
import type { SpellClass } from "@/lib/rules/spells";
import { buySpellBook, type SpellBookResult } from "../spell-book-actions";

/** The rulings the panel names. */
export const SPELL_BOOK_RULINGS = ["spell-book-before-casting", "elf-spell-books", "starting-spell-books"];

const idle: SpellBookResult = { error: null, at: 0 };
const gpText = (n: number) => `${n.toLocaleString("en-US")} gp`;

/**
 * Spellbooks or prayer scrolls (WW p. 25, Jay's ruling spell-book-costs):
 * which levels of spells the character has a book for, what the rest cost,
 * and a button that pays for one out of the gold and puts it in the gear.
 */
export function SpellBooksPanel({
  id,
  cls,
  isElf,
  state,
  next,
  gp,
  canBuy,
  staff,
  rulings,
}: {
  id: string;
  cls: SpellClass;
  isElf: boolean;
  state: SpellBookState;
  next: { atLevel: number; spellLevel: number; costGp: number | null } | null;
  gp: number;
  /** The player once approved, Jay and admins once submitted (like coins). */
  canBuy: boolean;
  staff: boolean;
  rulings: RulingSummary[];
}) {
  const [result, action, pending] = useActionState(buySpellBook, idle);
  // The level waiting for "yes, pay" after its button was pressed.
  const [asking, setAsking] = useState<number | null>(null);
  const mu = cls === "magic-user";
  const send = (spellLevel: number, free: boolean) => {
    const fd = new FormData();
    fd.set("id", id);
    fd.set("spellLevel", String(spellLevel));
    if (free) fd.set("free", "1");
    setAsking(null);
    startTransition(() => action(fd));
  };

  if (isElf) {
    return (
      <Panel title="Spellbooks" aside="Woundwort's Warren pp. 10, 25">
        <p className="text-sm text-soft">
          An elf needs no tome. It learns new spells into its mental book by studying scrolls or tomes, or from another elf
          (WW p. 10).
        </p>
        <RulingNote ruling="elf-spell-books" rulings={rulings} staff={staff} />
      </Panel>
    );
  }

  return (
    <Panel title={mu ? "Spellbooks" : "Prayer scrolls"} aside="Woundwort's Warren p. 25">
      {state.owed.length > 0 && (
        <p className="rounded-xl border border-amber-edge bg-amber-wash px-4 py-3 text-sm text-amber">
          {state.owed.length === 1 ? `The ${state.owed[0].name.toLowerCase()} is` : `${state.owed.length} ${mu ? "books are" : "scrolls are"}`} still
          to buy{state.owedGp > 0 ? `: ${gpText(state.owedGp)}` : ""}. {spellBookSeller(cls)}
        </p>
      )}
      <ul className="flex flex-col divide-y divide-rule">
        {mu ? (
          <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm">
            <span className="text-soft">{spellBookName(cls, 1)}</span>
            <span className="text-xs text-subtle">Comes with the class (WW p. 25)</span>
          </li>
        ) : (
          state.lines.length === 0 && (
            <li className="py-2 text-sm text-soft">
              A 1st-level cleric with Wisdom 15 or more is given a limited prayer scroll. The complete 1st-level scroll is bought on
              reaching 2nd level (WW p. 25).
            </li>
          )
        )}
        {state.lines.map((l) => (
          <li key={l.spellLevel} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2 text-sm">
            <span className={l.owned ? "text-soft" : "text-parchment"}>
              {l.name} <span className="font-mono text-xs text-subtle">{l.costGp === null ? "no price printed" : gpText(l.costGp)}</span>
            </span>
            {l.owned ? (
              <span className="text-xs text-lime">In the gear</span>
            ) : canBuy && l.costGp !== null ? (
              asking === l.spellLevel ? (
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-soft">Take {gpText(l.costGp)} from the gold?</span>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => send(l.spellLevel, false)}
                    className="min-h-9 rounded-lg bg-lime px-3 text-[13px] font-semibold text-lime-ink hover:brightness-110 disabled:opacity-60"
                  >
                    Pay
                  </button>
                  <button
                    type="button"
                    onClick={() => setAsking(null)}
                    className="min-h-9 rounded-lg border border-line-2 px-3 text-[13px] text-soft hover:border-lime"
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <span className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => setAsking(l.spellLevel)}
                    className="min-h-9 rounded-lg border border-line-2 px-3 text-[13px] font-semibold text-soft hover:border-lime disabled:opacity-60"
                  >
                    {pending ? "Saving…" : `Pay ${gpText(l.costGp)}`}
                  </button>
                  {staff && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => send(l.spellLevel, true)}
                      className="min-h-9 rounded-lg border border-line-2 px-3 text-[13px] text-soft hover:border-lime disabled:opacity-60"
                    >
                      Add without payment
                    </button>
                  )}
                </span>
              )
            ) : (
              <span className="text-xs text-amber">To buy</span>
            )}
          </li>
        ))}
      </ul>
      {result.error && (
        <p role="alert" className="rounded-lg border border-ember-edge bg-ember-wash px-3 py-2 text-sm text-ember">
          {result.error}
        </p>
      )}
      <div className="flex flex-col gap-1 text-xs text-subtle">
        <span>
          Gold on hand: <span className="font-mono">{gpText(gp)}</span>.{" "}
          {mu ? `Each spellbook weighs ${SPELL_BOOK_UNITS["magic-user"]} unit` : "Prayer scrolls weigh nothing"} (Jay&apos;s ruling).
          {next &&
            ` The next, for ${ordinal(next.spellLevel)} level spells, comes at ${ordinal(next.atLevel)} level${next.costGp === null ? "" : ` and costs ${gpText(next.costGp)}`}.`}
        </span>
        {canBuy && staff && <span>Add without payment is for a {bookWord(cls).toLowerCase()} found, or an offering made in treasure.</span>}
        <RulingNote ruling="spell-book-before-casting" rulings={rulings} staff={staff} />
        <RulingNote ruling="starting-spell-books" rulings={rulings} staff={staff} />
      </div>
    </Panel>
  );
}
