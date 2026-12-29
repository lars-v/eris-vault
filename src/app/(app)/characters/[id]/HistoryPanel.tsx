"use client";

import { useActionState } from "react";
import { Panel } from "@/components/ui";
import { undoChange, type StatResult } from "../stat-actions";

/** One change on the sheet's history, as the server describes it (src/lib/rules/history.ts). */
export type HistoryRow = {
  id: string;
  what: string;
  values: string;
  by: string | null;
  /** ISO time, shown in the reader's own time zone. */
  at: string;
  /** Set on an undo: it took back another change. */
  isUndo: boolean;
  /** Who undid it, when it was undone. */
  undoneBy: string | null;
  undone: boolean;
  canUndo: boolean;
};

const idle: StatResult = { error: null, at: 0 };
const when = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * The sheet's recent changes, newest first, each with Undo for whoever made
 * it and for Jay and admins. An undo takes back what the change did, worked
 * out from the value as it stands now, and goes through the same rules as
 * the change (src/lib/rules/history.ts). Dice rolls and levels aren't here:
 * they stay final.
 */
export function HistoryPanel({ id, rows }: { id: string; rows: HistoryRow[] }) {
  const [state, action, pending] = useActionState(undoChange, idle);
  return (
    <Panel title="Changes" aside="Newest first">
      {rows.length === 0 ? (
        <p className="text-sm text-muted">No changes yet. Hit points, coins, XP, scores, energy drain and supplies used show here, each with Undo.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-rule">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <span className={`flex min-w-0 flex-col ${r.undone ? "opacity-60" : ""}`}>
                <span className="text-sm break-words">
                  <span className={r.undone ? "line-through" : ""}>{r.what}</span>
                  {r.values && <span className="text-soft"> · {r.values}</span>}
                </span>
                <span className="text-xs text-subtle">
                  {r.by ?? "Someone"}, <time dateTime={r.at} suppressHydrationWarning>{when.format(new Date(r.at))}</time>
                  {r.undone && `. Undone${r.undoneBy ? ` by ${r.undoneBy}` : ""}.`}
                </span>
              </span>
              {r.canUndo && (
                <form action={action} className="flex-none">
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="changeId" value={r.id} />
                  <button
                    type="submit"
                    disabled={pending}
                    aria-label={`Undo ${r.what}`}
                    className="min-h-9 rounded-lg border border-line-2 px-3 text-[13px] font-semibold text-soft hover:border-lime disabled:opacity-60"
                  >
                    Undo
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {state.error && (
        <p role="alert" className="text-sm text-ember">
          {state.error}
        </p>
      )}
      <p className="text-xs text-subtle">
        Undo takes back what a change did, from the value as it stands now: undoing 5 damage heals 5. You undo your own changes;
        Jay can undo anyone&apos;s. Dice rolls and levels stay as they are.
      </p>
    </Panel>
  );
}
