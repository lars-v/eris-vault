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
const inputCls = "min-h-11 w-32 rounded-xl border border-line-2 bg-ink px-3 font-mono text-[15px] text-parchment";

/**
 * One class's XP on the sheet. Whoever may change it (can.editXp) either types
 * a new total and saves it, or types the XP earned and adds it to the total;
 * everyone else sees the number. Typing in one box resets the other, so one
 * change is sent at a time. The line under the boxes names the new total and
 * the level it reaches. No single award gains more than one level (Jay's
 * ruling one-level-per-adventure, after M&M p. 18): the line says so and the
 * server refuses it. Mount with key={xp} so a saved total resets the boxes.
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
  const [total, setTotal] = useState(String(xp));
  const [earned, setEarned] = useState("");
  const now = cappedLevelFor(race, cls, xp);
  const next = now.nextXp !== null ? `${now.nextTitle} at ${fmt(now.nextXp)}` : noNextLevelText(race, cls);

  if (!canEdit) {
    return (
      <p className="text-sm">
        <span className="font-mono text-base text-parchment">{fmt(xp)}</span> XP
        <span className="text-subtle"> · {next}</span>
      </p>
    );
  }

  // The box being typed in decides the change: XP earned, else a new total.
  const typed =
    earned.trim() !== ""
      ? applyXpChange(xp, { mode: "add", amount: Number(earned) })
      : total.trim() !== ""
        ? applyXpChange(xp, { mode: "set", amount: Number(total) })
        : null;
  const newXp = typeof typed === "number" ? typed : null;
  const changed = newXp !== null && newXp !== xp;
  const gain = changed ? levelsGained(race, cls, xp, newXp - xp) : null;
  const tooBig = changed ? awardTooBig(race, cls, xp, newXp) : null;
  const ready = changed && !tooBig;
  const adding = earned.trim() !== "";

  const hidden = (mode: XpChange["mode"]) => (
    <>
      <input type="hidden" name="id" value={characterId} />
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="mode" value={mode} />
    </>
  );

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <form action={action} className="flex items-center gap-2">
          {hidden("set")}
          <label className="flex items-center gap-2 text-sm text-muted">
            Total XP
            <input
              name="amount"
              type="number"
              inputMode="numeric"
              min={0}
              max={XP_LIMIT}
              step={1}
              required
              value={total}
              onChange={(e) => {
                setTotal(e.target.value);
                setEarned("");
              }}
              onFocus={(e) => e.currentTarget.select()}
              className={inputCls}
            />
          </label>
          {ready && !adding && (
            <SubmitButton tone="amber" pendingText="Saving…">
              Save
            </SubmitButton>
          )}
        </form>
        <form action={action} className="flex items-center gap-2">
          {hidden("add")}
          <label className="flex items-center gap-2 text-sm text-muted">
            XP earned
            <input
              name="amount"
              type="number"
              inputMode="numeric"
              min={1}
              max={XP_LIMIT - xp}
              step={1}
              required
              placeholder="+"
              value={earned}
              onChange={(e) => {
                setEarned(e.target.value);
                setTotal(String(xp));
              }}
              onFocus={(e) => e.currentTarget.select()}
              className={inputCls}
            />
          </label>
          {ready && adding && (
            <SubmitButton tone="amber" pendingText="Adding…">
              Add
            </SubmitButton>
          )}
        </form>
      </div>
      {typeof typed === "string" ? (
        <p aria-live="polite" className="text-sm text-amber">
          {typed}
        </p>
      ) : tooBig ? (
        <p aria-live="polite" className="text-sm text-amber">
          {tooBig}
        </p>
      ) : changed ? (
        <p aria-live="polite" className="text-sm text-muted">
          New total {fmt(newXp)} XP.
          {gain && gain.to !== gain.from && (
            <span className="text-lime">
              {" "}
              {gain.to > gain.from ? "Reaches" : "Drops to"} {ordinal(gain.to)} level.
            </span>
          )}
        </p>
      ) : (
        <p className="text-sm text-subtle">{next}</p>
      )}
      {state.error && (
        <p role="alert" className="rounded-lg border border-ember-edge bg-ember-wash px-3 py-2 text-sm text-ember">
          {state.error}
        </p>
      )}
    </div>
  );
}
