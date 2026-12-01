"use client";

import { useActionState, useState } from "react";
import { RulingNote, type RulingSummary } from "@/components/RulingNote";
import type { RosterCharacter } from "@/lib/queries";
import { CLASS_NAMES, cappedLevelFor } from "@/lib/rules/advancement";
import { awardCeiling, awardTooBig, levelsGained, ordinal } from "@/lib/rules/levelup";
import {
  awardTotal,
  equalShares,
  formatCenti,
  hitDiceLabel,
  LESS_THAN_ONE_HD,
  MAX_COUNT,
  MAX_EXTRA,
  MAX_LINES,
  MAX_MONSTER_HD,
  MAX_PLUSSES,
  MAX_TREASURE,
  monsterLineXp,
  monsterXp,
  NOTE_MAX,
  plussesCount,
  WHAT_MAX,
  type MonsterLine,
  type Treasure,
} from "@/lib/rules/xp-award";
import { SubmitButton } from "../../characters/[id]/build/forms";
import { awardXp, type AwardResult } from "./actions";

const idle: AwardResult = { error: null, at: 0, done: null, doneAt: 0 };
const fmt = (n: number) => n.toLocaleString("en-US");
const fmtFraction = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const input = "min-h-11 rounded-xl border border-line-2 bg-ink px-3 text-sm text-parchment disabled:opacity-40";
const numberInput = `${input} font-mono text-[15px]`;
const label = "flex flex-col gap-1.5 text-[13px] text-muted";

type Line = { key: number; what: string; count: string; hd: string; plusses: string; extra: string };
type Share = { on: boolean; classId: string; amount: string; capped: boolean };
type TreasureText = Record<keyof Treasure, string>;

/** A typed whole number from `min` to `max`, blank counting as `blank`; NaN when it isn't one. */
function whole(s: string, min: number, max: number, blank = 0): number {
  const n = s.trim() === "" ? blank : Number(s);
  return Number.isInteger(n) && n >= min && n <= max ? n : NaN;
}

function readLine(l: Line): MonsterLine | null {
  const hd = Number(l.hd);
  const m = {
    what: l.what.trim(),
    count: whole(l.count, 1, MAX_COUNT, NaN),
    hd,
    plusses: plussesCount(hd) ? whole(l.plusses, 0, MAX_PLUSSES) : 0,
    extra: whole(l.extra, 0, MAX_EXTRA),
  };
  return Number.isNaN(m.count) || Number.isNaN(m.plusses) || Number.isNaN(m.extra) ? null : m;
}

const TREASURE_FIELDS: { key: keyof Treasure; name: string }[] = [
  { key: "gp", name: "Gold pieces" },
  { key: "sp", name: "Silver pieces" },
  { key: "cp", name: "Copper pieces" },
  { key: "gems", name: "Gems and jewelry (gp)" },
  { key: "magic", name: "Magic items (XP)" },
];

/**
 * Jay's XP award page: what the adventure is worth (WW pp. 11-12, 58), then
 * who gets how much. Remounted after each award so the boxes start empty.
 */
export function XpAwardForm({ roster, rulings }: { roster: RosterCharacter[]; rulings: RulingSummary[] }) {
  const [state, action] = useActionState(awardXp, idle);
  return (
    <>
      {state.done && (
        <div role="status" className="flex flex-col gap-1 rounded-2xl border border-lime-edge bg-lime-wash px-5 py-4">
          <p className="font-semibold text-lime">Awarded: {state.done.note}</p>
          <ul className="text-sm text-soft">
            {state.done.shares.map((s) => (
              <li key={s.characterId}>
                {s.name} ({CLASS_NAMES[s.class]}) +{fmt(s.amount)} XP, now {fmt(s.xpAfter)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <AwardEditor key={state.doneAt} roster={roster} rulings={rulings} action={action} error={state.error} />
    </>
  );
}

function AwardEditor({
  roster,
  rulings,
  action,
  error,
}: {
  roster: RosterCharacter[];
  rulings: RulingSummary[];
  action: (fd: FormData) => void;
  error: string | null;
}) {
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [nextKey, setNextKey] = useState(1);
  const [treasure, setTreasure] = useState<TreasureText>({ gp: "", sp: "", cp: "", gems: "", magic: "" });
  const [shares, setShares] = useState<Record<string, Share>>(() =>
    Object.fromEntries(roster.map((c) => [c.id, { on: false, classId: c.classes[0]?.id ?? "", amount: "", capped: false }])),
  );

  const readLines = lines.map(readLine);
  const monsters = readLines.filter((l): l is MonsterLine => l !== null);
  const t: Treasure = {
    gp: whole(treasure.gp, 0, MAX_TREASURE),
    sp: whole(treasure.sp, 0, MAX_TREASURE),
    cp: whole(treasure.cp, 0, MAX_TREASURE),
    gems: whole(treasure.gems, 0, MAX_TREASURE),
    magic: whole(treasure.magic, 0, MAX_TREASURE),
  };
  const treasureOk = Object.values(t).every((v) => !Number.isNaN(v));
  const linesOk = readLines.every((l) => l !== null);
  const totals = linesOk && treasureOk ? awardTotal({ monsters, treasure: t }) : null;

  // Each ticked character: the class the share goes to, the typed share, and where it leaves them.
  const picked = roster
    .filter((c) => shares[c.id]?.on)
    .map((c) => {
      const s = shares[c.id];
      const k = c.classes.find((x) => x.id === s.classId) ?? c.classes[0];
      const amount = whole(s.amount, 1, MAX_TREASURE, NaN);
      const tooBig = Number.isNaN(amount) ? null : awardTooBig(c.race, k.cls, k.xp, k.xp + amount);
      return { c, k, s, amount, tooBig };
    });
  const given = picked.reduce((sum, p) => sum + (Number.isNaN(p.amount) ? 0 : p.amount), 0);
  const over = totals !== null && given * 100 > totals.total;
  const split = totals && picked.length > 0 ? equalShares(totals.total, picked.length) : null;

  const blockers = [
    !note.trim() && "Say what the award is for.",
    !linesOk && "Fix the monster lines marked below.",
    !treasureOk && "Treasure takes whole numbers from 0.",
    totals?.total === 0 && "Add the monsters defeated or the treasure found.",
    picked.length === 0 && "Tick the characters who get XP.",
    picked.some((p) => Number.isNaN(p.amount)) && "Type a share of 1 XP or more for every ticked character, or untick them.",
    picked.some((p) => p.tooBig) && "Lower the shares marked below: no single award gains more than one level.",
    over && "The shares come to more than the adventure is worth.",
  ].filter((b): b is string => typeof b === "string");

  const payload = JSON.stringify({
    note: note.trim(),
    monsters,
    treasure: t,
    shares: picked.map((p) => ({ characterId: p.c.id, classId: p.k.id, amount: p.amount })),
  });

  const setShare = (id: string, change: Partial<Share>) => setShares((all) => ({ ...all, [id]: { ...all[id], ...change } }));
  const setLine = (key: number, change: Partial<Line>) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...change } : l)));

  function splitEqually() {
    if (!split) return;
    setShares((all) => {
      const next = { ...all };
      for (const p of picked) {
        // Never past what one award can bring (Jay's ruling one-level-per-adventure).
        const ceiling = awardCeiling(p.c.race, p.k.cls, p.k.xp);
        const room = ceiling === null ? split.each : Math.max(0, ceiling - p.k.xp);
        next[p.c.id] = { ...next[p.c.id], amount: String(Math.min(split.each, room)), capped: room < split.each };
      }
      return next;
    });
  }

  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="award" value={payload} />

      <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
        <label className={label}>
          What is the award for?
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={NOTE_MAX}
            placeholder="Session 14, the sunken temple"
            className={input}
          />
        </label>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-subtle">Monsters defeated</h2>
          <span className="text-xs text-subtle">Woundwort&apos;s Warren p. 12</span>
        </div>
        {lines.length === 0 && <p className="text-sm text-muted">No monsters yet.</p>}
        <ul className="flex flex-col divide-y divide-rule">
          {lines.map((l, i) => {
            const hd = Number(l.hd);
            const read = readLines[i];
            const base = monsterXp(hd, read && plussesCount(hd) ? read.plusses : 0);
            return (
              <li key={l.key} className="flex flex-col gap-2 py-3">
                <div className="flex flex-wrap items-end gap-2">
                  <label className={`${label} min-w-40 flex-1`}>
                    What
                    <input value={l.what} maxLength={WHAT_MAX} onChange={(e) => setLine(l.key, { what: e.target.value })} placeholder="Orcs" className={input} />
                  </label>
                  <label className={`${label} w-24`}>
                    How many
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={MAX_COUNT}
                      step={1}
                      value={l.count}
                      onChange={(e) => setLine(l.key, { count: e.target.value })}
                      className={numberInput}
                    />
                  </label>
                  <label className={`${label} w-32`}>
                    Hit dice
                    <select value={l.hd} onChange={(e) => setLine(l.key, { hd: e.target.value })} className={`${input} px-2`}>
                      {Array.from({ length: MAX_MONSTER_HD + 1 }, (_, n) => (
                        <option key={n} value={n}>
                          {hitDiceLabel(n)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={`${label} w-24`}>
                    Plusses
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={MAX_PLUSSES}
                      step={1}
                      value={plussesCount(hd) ? l.plusses : ""}
                      disabled={!plussesCount(hd)}
                      onChange={(e) => setLine(l.key, { plusses: e.target.value })}
                      className={numberInput}
                    />
                  </label>
                  <label className={`${label} w-32`}>
                    Extra XP each
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={MAX_EXTRA}
                      step={1}
                      value={l.extra}
                      onChange={(e) => setLine(l.key, { extra: e.target.value })}
                      className={numberInput}
                    />
                  </label>
                  <span className="flex min-h-11 min-w-24 items-center justify-end font-mono text-base text-parchment" aria-live="polite">
                    {read ? `${fmt(monsterLineXp(read))} XP` : "–"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLines((all) => all.filter((x) => x.key !== l.key))}
                    className="min-h-11 rounded-xl border border-line-2 px-3 text-sm text-muted hover:border-ember-edge hover:text-ember"
                  >
                    Remove
                  </button>
                </div>
                <p className="text-xs text-subtle">
                  {hitDiceLabel(hd, read && plussesCount(hd) ? read.plusses : 0)} hit dice: {fmt(base)} XP each. Special abilities, at your
                  discretion: the guide is {fmtFraction(base / 4)} to {fmtFraction((base * 3) / 4)} per ability (25% to 75% of base).
                </p>
                {!plussesCount(hd) && hd !== LESS_THAN_ONE_HD && (
                  <div className="text-xs text-subtle">
                    WW p. 12 counts plusses only up to 8 hit dice. Add any you count as extra XP.
                    <RulingNote ruling="monster-xp-hit-dice" rulings={rulings} staff />
                  </div>
                )}
                {!read && <p className="text-xs text-ember">How many takes a whole number from 1; plusses and extra XP whole numbers from 0.</p>}
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={lines.length >= MAX_LINES}
            onClick={() => {
              setLines((all) => [...all, { key: nextKey, what: "", count: "1", hd: "1", plusses: "", extra: "" }]);
              setNextKey((k) => k + 1);
            }}
            className="min-h-11 rounded-xl border border-line-2 px-4 text-sm font-semibold text-soft hover:border-lime disabled:opacity-40"
          >
            Add monsters
          </button>
          <span className="text-xs text-subtle">
            100 XP per hit die up to 8, and 25 per plus. Above 8, the table on p. 12. A monster with a minus (such as 1-1): pick the row yourself.
          </span>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-subtle">Treasure</h2>
          <span className="text-xs text-subtle">Woundwort&apos;s Warren pp. 12, 58</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {TREASURE_FIELDS.map((f) => (
            <label key={f.key} className={`${label} min-w-36 flex-1`}>
              {f.name}
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={MAX_TREASURE}
                step={1}
                value={treasure[f.key]}
                onChange={(e) => setTreasure((all) => ({ ...all, [f.key]: e.target.value }))}
                className={numberInput}
              />
            </label>
          ))}
        </div>
        <p className="text-xs text-subtle">
          1 XP per gold piece of coins, gems and jewelry (p. 12). 1 gp = 10 sp = 100 cp (p. 58); electrum, platinum and other metals are
          yours to value, so add them to gems and jewelry in gold pieces. Magic items may be valued as in the AD&amp;D Dungeon Masters Guide
          or The Strategic Review vol. 1 no. 2 (p. 12). Neither is in the vault, so type the XP you give them.
        </p>
      </section>

      <section aria-live="polite" className="flex flex-col gap-2 rounded-2xl border border-amber-edge bg-amber-wash px-5 py-4">
        <p className="text-lg">
          {totals ? (
            <>
              This adventure is worth <span className="font-mono text-amber">{formatCenti(totals.total)}</span> XP
              <span className="text-sm text-muted">
                {" "}
                · monsters {formatCenti(totals.monsters)} · treasure {formatCenti(totals.treasure)}
              </span>
            </>
          ) : (
            "Fix the boxes marked above to see the total."
          )}
        </p>
        <p className="text-xs text-muted">
          No bonus or penalty for prime requisites (WW p. 11). Men &amp; Magic p. 18 makes XP relative to the character&apos;s level; the
          vault counts the full value until Jay rules.
        </p>
        <RulingNote ruling="xp-relative-level" rulings={rulings} staff />
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-subtle">Who gets it</h2>
          <button
            type="button"
            onClick={splitEqually}
            disabled={!split || split.each < 1}
            className="min-h-11 rounded-xl border border-line-2 px-4 text-sm font-semibold text-soft hover:border-lime disabled:opacity-40"
          >
            Split equally{split && split.each >= 1 ? `: ${fmt(split.each)} each` : ""}
          </button>
        </div>
        <div className="text-xs text-subtle">
          The books don&apos;t say how a party shares XP. Type each share, or split equally and change any of them.
          <RulingNote ruling="xp-shares" rulings={rulings} staff />
        </div>
        {roster.length === 0 ? (
          <p className="text-sm text-muted">No submitted or approved characters.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-rule">
            {roster.map((c) => {
              const s = shares[c.id];
              const p = picked.find((x) => x.c.id === c.id);
              const k = p?.k ?? c.classes.find((x) => x.id === s.classId) ?? c.classes[0];
              const now = cappedLevelFor(c.race, k.cls, k.xp);
              const gain = p && !Number.isNaN(p.amount) && !p.tooBig ? levelsGained(c.race, k.cls, k.xp, p.amount) : null;
              return (
                <li key={c.id} className="flex flex-col gap-2 py-3">
                  <label className="flex min-h-11 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={s.on}
                      onChange={(e) => setShare(c.id, { on: e.target.checked })}
                      className="size-5 accent-lime"
                    />
                    <span className="flex flex-col">
                      <span className="font-display text-xl">{c.name}</span>
                      <span className="text-xs text-muted">
                        {c.ownerName ?? "unknown"} · {CLASS_NAMES[k.cls]} {ordinal(now.level)} level · {fmt(k.xp)} XP
                        {c.status === "submitted" && " · submitted, not approved yet"}
                      </span>
                    </span>
                  </label>
                  {s.on && (
                    <div className="flex flex-col gap-1.5 pl-8">
                      <div className="flex flex-wrap items-end gap-2">
                        {c.classes.length > 1 && (
                          <label className={label}>
                            XP goes to
                            <select
                              value={s.classId}
                              onChange={(e) => setShare(c.id, { classId: e.target.value, capped: false })}
                              className={`${input} px-2`}
                            >
                              {c.classes.map((x) => (
                                <option key={x.id} value={x.id}>
                                  {CLASS_NAMES[x.cls]}
                                  {x.active ? " (playing now)" : ""}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        <label className={`${label} w-36`}>
                          Share
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={MAX_TREASURE}
                            step={1}
                            value={s.amount}
                            onChange={(e) => setShare(c.id, { amount: e.target.value, capped: false })}
                            onFocus={(e) => e.currentTarget.select()}
                            className={numberInput}
                          />
                        </label>
                        {p && !Number.isNaN(p.amount) && !p.tooBig && (
                          <span className="flex min-h-11 items-center text-sm text-soft">
                            {fmt(k.xp)} → <span className="ml-1 font-mono text-parchment">{fmt(k.xp + p.amount)}</span>
                            {gain && gain.to > gain.from && <span className="ml-2 text-lime">Reaches {ordinal(gain.to)} level</span>}
                          </span>
                        )}
                      </div>
                      {c.classes.length > 1 && (
                        <p className="text-xs text-subtle">An elf&apos;s XP goes to the class it played the adventure as (WW p. 10; table decision elf-starting-xp).</p>
                      )}
                      {p?.tooBig && <p className="text-sm text-amber">{p.tooBig}</p>}
                      {s.capped && !p?.tooBig && (
                        <p className="text-xs text-amber">Held below an equal share: no single award gains more than one level (Jay&apos;s ruling; M&amp;M p. 18).</p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
        {totals && (
          <p className={`text-sm ${over ? "text-ember" : "text-soft"}`} aria-live="polite">
            Giving out <span className="font-mono">{fmt(given)}</span> of {formatCenti(totals.total)} XP
            {!over && totals.total - given * 100 > 0 && <> · {formatCenti(totals.total - given * 100)} XP not given out</>}
            {over && " · more than the adventure is worth"}
          </p>
        )}
        {blockers.length > 0 ? (
          <ul className="flex list-disc flex-col gap-0.5 pl-5 text-sm text-muted">
            {blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton tone="amber" pendingText="Awarding…">
              Award {fmt(given)} XP to {picked.length} {picked.length === 1 ? "character" : "characters"}
            </SubmitButton>
            <span className="text-xs text-subtle">Each change goes in the audit log. Players see the new XP on their sheets.</span>
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-lg border border-ember-edge bg-ember-wash px-3 py-2 text-sm text-ember">
            {error}
          </p>
        )}
      </section>
    </form>
  );
}
