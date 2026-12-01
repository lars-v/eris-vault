"use client";

import { useActionState, useId, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { formatLoyalty, LOYALTY_LIMIT, loyaltyBand, type MinionChoice } from "@/lib/rules/minions";
import { assignMinion, releaseMinion, setLoyalty, type MinionResult } from "../minion-actions";
import { SubmitButton } from "./build/forms";

const idle: MinionResult = { error: null, at: 0 };
const field = "min-h-11 min-w-0 rounded-xl border border-line-2 bg-ink px-3 text-sm";

function Problem({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-lg border border-ember-edge bg-ember-wash px-3 py-2 text-sm text-ember">
      {error}
    </p>
  );
}

/**
 * Pairs this character with another (can.assignMinion). `side` says which one
 * this character is: "serve" picks its master, "take" picks a minion for it.
 * The line under the box gives the loyalty the minion would start with
 * (WW p. 15) and, for a master below 4th level, the WW p. 13 note.
 */
export function AssignMinionForm({
  characterId,
  characterName,
  side,
  choices,
  showOwner,
  levelNote,
}: {
  characterId: string;
  characterName: string;
  side: "serve" | "take";
  choices: MinionChoice[];
  /** Jay and admins pick among everyone's characters, so the player's name helps. */
  showOwner: boolean;
  /** The pending ruling minion-master-level, rendered on the server. */
  levelNote: ReactNode;
}) {
  const [state, action] = useActionState(assignMinion, idle);
  const [pick, setPick] = useState("");
  const [seenAt, setSeenAt] = useState(0);
  if (state.at !== seenAt) {
    setSeenAt(state.at);
    if (!state.error) setPick("");
  }
  const id = useId();
  const chosen = choices.find((c) => c.id === pick);
  const masterName = side === "serve" ? chosen?.name : characterName;
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name={side === "serve" ? "minionId" : "masterId"} value={characterId} />
      <label htmlFor={id} className="text-sm font-semibold">
        {side === "serve" ? `Make ${characterName} a minion of` : `Give ${characterName} a minion`}
      </label>
      <div className="flex flex-wrap gap-2">
        <select
          id={id}
          name={side === "serve" ? "masterId" : "minionId"}
          required
          value={pick}
          onChange={(e) => setPick(e.target.value)}
          className={`${field} flex-[1_1_14rem] px-2`}
        >
          <option value="" disabled>
            Choose a character
          </option>
          {choices.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {showOwner && c.ownerName ? ` (${c.ownerName})` : ""}
            </option>
          ))}
        </select>
        <SubmitButton tone="plain" pendingText="Saving…">
          {side === "serve" ? "Assign" : "Add minion"}
        </SubmitButton>
      </div>
      {chosen && (
        <p aria-live="polite" className="text-xs text-muted">
          Loyalty starts at {formatLoyalty(chosen.loyalty)}, {masterName}&apos;s Charisma bonus: {loyaltyBand(chosen.loyalty).fidelity.toLowerCase()} (WW p. 15).
        </p>
      )}
      {chosen?.belowLevel && (
        <div className="flex flex-col gap-0.5 text-xs text-amber">
          <span>Henchmen &quot;will rarely serve a character below 4th level&quot; (WW p. 13). {masterName} is below 4th.</span>
          {levelNote}
        </div>
      )}
      <Problem error={state.error} />
    </form>
  );
}

function ConfirmRelease() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="min-h-11 rounded-lg border border-ember-edge px-3 text-[13px] font-semibold text-ember hover:bg-ember-wash disabled:opacity-60"
    >
      {pending ? "Letting go…" : "Yes, let go"}
    </button>
  );
}

/** Two-step "let go": ends a minion's service, and its loyalty score with it. */
export function ReleaseMinionButton({ minionId, minionName, masterName }: { minionId: string; minionName: string; masterName: string }) {
  const [state, action] = useActionState(releaseMinion, idle);
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        aria-label={`Let ${minionName} go`}
        className="inline-flex min-h-11 items-center rounded-lg border border-line-2 px-3 text-[13px] text-soft hover:border-ember-edge hover:text-ember"
      >
        Let go
      </button>
    );
  }
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="minionId" value={minionId} />
      <span className="text-[13px] text-muted">
        {minionName} stops serving {masterName}. Loyalty is lost.
      </span>
      <ConfirmRelease />
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="min-h-11 rounded-lg border border-line-2 px-3 text-[13px] text-soft hover:border-lime"
      >
        Cancel
      </button>
      <Problem error={state.error} />
    </form>
  );
}

/**
 * Jay's box for a minion's loyalty score (WW p. 15: "awarded by the referee").
 * Mount with key={loyalty} so a saved score resets the box.
 */
export function LoyaltyForm({ minionId, loyalty }: { minionId: string; loyalty: number }) {
  const [state, action] = useActionState(setLoyalty, idle);
  const [value, setValue] = useState(String(loyalty));
  const n = Number(value);
  const valid = value.trim() !== "" && Number.isInteger(n) && Math.abs(n) <= LOYALTY_LIMIT;
  const changed = valid && n !== loyalty;
  return (
    <form action={action} className="flex flex-col gap-1.5">
      <input type="hidden" name="minionId" value={minionId} />
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm text-muted">
          Set loyalty
          <input
            name="loyalty"
            type="number"
            inputMode="numeric"
            min={-LOYALTY_LIMIT}
            max={LOYALTY_LIMIT}
            step={1}
            required
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            className="min-h-11 w-24 rounded-xl border border-line-2 bg-ink px-3 font-mono text-[15px] text-parchment"
          />
        </label>
        {changed && (
          <SubmitButton tone="amber" pendingText="Saving…">
            Save
          </SubmitButton>
        )}
      </div>
      {changed && (
        <p aria-live="polite" className="text-xs text-muted">
          {loyaltyBand(n).fidelity}: {loyaltyBand(n).description}
        </p>
      )}
      <Problem error={state.error} />
    </form>
  );
}
