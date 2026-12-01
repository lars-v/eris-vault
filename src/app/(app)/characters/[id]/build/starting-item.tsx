"use client";

import { useState } from "react";
import { STARTING_CHOICES, type StartingChoice } from "@/lib/rules/starting-items";
import { pickStartingItem } from "../../actions";
import { SubmitButton } from "./forms";

export type PickOption = { key: string; name: string };

/**
 * Step 6 of the wizard: the one starting magic item (Jay's rulings
 * starting-magic-items and starting-magic-item-list) or none (table decision
 * starting-magic-item-opt-out). Choosing only fills the form; Take saves it.
 * It opens on the saved pick (`current`, and `currentKey` for the weapon or
 * armor). The build page remounts it when the saved pick changes, so the form
 * reset after a save can't leave it showing something else. `missing`: the
 * picked item was removed from the gear list, so taking it again is a change.
 * `shut` holds a reason for each choice that can't be taken now.
 */
export function StartingItemPicker({
  id,
  current,
  currentKey,
  missing,
  weapons,
  armor,
  shut,
}: {
  id: string;
  current: StartingChoice | null;
  currentKey: string | null;
  missing: boolean;
  weapons: PickOption[];
  armor: PickOption[];
  shut: Partial<Record<StartingChoice, string>>;
}) {
  const [choice, setChoice] = useState<StartingChoice | null>(current);
  const [weapon, setWeapon] = useState((current === "weapon" && currentKey) || weapons[0]?.key || "");
  const [armorKey, setArmorKey] = useState((current === "armor" && currentKey) || armor[0]?.key || "");
  const options = { weapon: weapons, armor };
  const picked = choice ? STARTING_CHOICES.find((c) => c.key === choice)! : null;
  const key = choice === "weapon" ? weapon : choice === "armor" ? armorKey : "";
  const unchanged = choice !== null && choice === current && !missing && (key === "" || key === currentKey);
  const nameOf = (list: PickOption[], k: string) => list.find((o) => o.key === k)?.name ?? "";

  const label =
    choice === "none"
      ? "Take no magic item"
      : picked?.rolled
        ? "Roll it"
        : choice === "weapon"
          ? `Take ${nameOf(weapons, weapon)} +1`
          : choice === "armor"
            ? `Take ${nameOf(armor, armorKey)} +1`
            : choice === "shield"
              ? "Take Shield +1"
              : "Take the treasure map";

  return (
    <form
      action={pickStartingItem}
      onSubmit={(e) => {
        if (picked?.rolled && !confirm(`${picked.label}: roll now? The result is final.`)) e.preventDefault();
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="id" value={id} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm text-muted">{current ? "Change the pick:" : "Pick one:"}</legend>
        {STARTING_CHOICES.map((c) => {
          const why = shut[c.key];
          const list = c.key === "weapon" || c.key === "armor" ? options[c.key] : null;
          return (
            <label
              key={c.key}
              className={`flex flex-col gap-2 rounded-xl border px-3 py-2.5 ${
                why ? "border-line text-subtle" : "cursor-pointer border-line-2 has-[:checked]:border-lime-edge has-[:checked]:bg-lime-wash"
              }`}
            >
              <span className="flex items-start gap-3">
                <input
                  type="radio"
                  name="choice"
                  value={c.key}
                  disabled={Boolean(why)}
                  checked={choice === c.key}
                  onChange={() => setChoice(c.key)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="mt-1 size-4 flex-none rounded-full border-2 border-line-2 peer-checked:border-[5px] peer-checked:border-lime peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-lime"
                />
                <span className="flex flex-col">
                  <span className="text-[15px]">
                    {c.label}
                    {current === c.key && <span className="ml-2 text-xs text-lime">your pick now</span>}
                  </span>
                  {why ? (
                    <span className="text-xs">{why}</span>
                  ) : c.rolled ? (
                    <span className="text-xs text-subtle">The server rolls. The result is final and goes in the roll log.</span>
                  ) : null}
                </span>
              </span>
              {list && choice === c.key && (
                <select
                  name="key"
                  aria-label={c.key === "weapon" ? "Which weapon" : "Which armor"}
                  value={c.key === "weapon" ? weapon : armorKey}
                  onChange={(e) => (c.key === "weapon" ? setWeapon : setArmorKey)(e.target.value)}
                  className="ml-7 min-h-11 max-w-xs rounded-xl border border-line-2 bg-ink px-2 text-sm"
                >
                  {list.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.name} +1
                    </option>
                  ))}
                </select>
              )}
            </label>
          );
        })}
      </fieldset>
      {key === "" && <input type="hidden" name="key" value="" />}
      <div>
        {choice === null ? (
          <button type="button" disabled className="min-h-11 rounded-xl border border-line-2 px-4 text-sm font-semibold text-muted">
            Pick one first
          </button>
        ) : (
          <SubmitButton pendingText={picked?.rolled ? "Rolling…" : "Saving…"} saved={unchanged}>
            {label}
          </SubmitButton>
        )}
      </div>
    </form>
  );
}
