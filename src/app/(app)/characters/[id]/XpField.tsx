"use client";

import { useActionState, useState } from "react";
import type { CharacterClass, Race } from "@/db/schema";
import { cappedLevelFor, noNextLevelText } from "@/lib/rules/advancement";
import { awardTooBig, levelsGained, ordinal } from "@/lib/rules/levelup";
import { applyXpChange, XP_LIMIT, type XpChange } from "@/lib/rules/overrides";
import { setXp, type StatResult } from "../stat-actions";
import { SubmitButton } from "./build/forms";

const idle: StatResult = { error: null, at: 0 };
const fmt = (n: number) => n.toLocaleString("en-US");

/**
 * One class's XP on the sheet. Whoever may change it (can.editXp) types the
 * XP earned and adds it to the total, or switches to typing a new total;
 * everyone else sees the number. The line under the box names the new total
 * and the level it reaches. No single award gains more than one level (Jay's
 * ruling one-level-per-adventure, after M&M p. 18): the box says so and the
 * server refuses it. Mount with key={xp} so a saved total resets the box.
 */
export function XpField({
  characterId,
  classId,
  race,
  cls,
  xp,
  canEdit,
}: {
  characterId: string;
  classId: string;
  race: Race | null;
  cls: CharacterClass;
  xp: number;
  canEdit: boolean;
}) {
  const [state, action] = useActionState(setXp, idle);
  const [mode, setMode] = useState<XpChange["mode"]>("add");
  const [value, setValue] = useState("");
  const now = cappedLevelFor(race, cls, xp);
  const next = now.nextXp !== null ? `${now.nextTitle} at ${fmt(now.nextXp)}` : noNextLevelText(race, cls);
  const total = (
    <>
      <span className="font-mono text-base text-parchment">{fmt(xp)}</span> XP
      <span className="text-subtle"> · {next}</span>
    </>
  );

  if (!canEdit) return <p className="text-sm">{total}</p>;

  const typed = value.trim() === "" ? null : applyXpChange(xp, { mode, amount: Number(value) });
  const newXp = typeof typed === "number" ? typed : null;
  const changed = newXp !== null && newXp !== xp;
  const gain = changed ? levelsGained(race, cls, xp, newXp - xp) : null;
  const tooBig = changed ? awardTooBig(race, cls, xp, newXp) : null;
  const adding = mode === "add";

  function switchTo(m: XpChange["mode"]) {
    setMode(m);
    setValue(m === "set" ? String(xp) : "");
  }

  return (
    <form action={action} className="flex flex-col gap-1.5">
      <input type="hidden" name="id" value={characterId} />
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="mode" value={mode} />
      <p className="text-sm">{total}</p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm text-muted">
          {adding ? "XP earned" : "New total"}
          <input
            name="amount"
            type="number"
            inputMode="numeric"
            min={adding ? 1 : 0}
            max={adding ? XP_LIMIT - xp : XP_LIMIT}
            step={1}
            required
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            className="min-h-11 w-36 rounded-xl border border-line-2 bg-ink px-3 font-mono text-[15px] text-parchment"
          />
        </label>
        {changed && !tooBig && (
          <SubmitButton tone="amber" pendingText={adding ? "Adding…" : "Saving…"}>
            {adding ? "Add" : "Save"}
          </SubmitButton>
        )}
        <button
          type="button"
          onClick={() => switchTo(adding ? "set" : "add")}
          className="text-sm text-muted underline-offset-4 hover:text-parchment hover:underline"
        >
          {adding ? "Set the total instead" : "Add XP instead"}
        </button>
      </div>
      {typeof typed === "string" ? (
        <p aria-live="polite" className="text-sm text-amber">
          {typed}
        </p>
      ) : tooBig ? (
        <p aria-live="polite" className="text-sm text-amber">
          {tooBig}
        </p>
      ) : (
        changed && (
          <p aria-live="polite" className="text-sm text-muted">
            New total {fmt(newXp)} XP.
            {gain && gain.to !== gain.from && (
              <span className="text-lime">
                {" "}
                {gain.to > gain.from ? "Reaches" : "Drops to"} {ordinal(gain.to)} level.
              </span>
            )}
          </p>
        )
      )}
      {state.error && (
        <p role="alert" className="rounded-lg border border-ember-edge bg-ember-wash px-3 py-2 text-sm text-ember">
          {state.error}
        </p>
      )}
    </form>
  );
}
