import { Panel } from "@/components/ui";
import { SUPPLIES_SOURCE, supplySummary, type SupplyItem } from "@/lib/rules/supplies";

/**
 * The Supplies card on the Gear tab: the food, light, ammunition and other
 * supplies carried, counted from the gear list (WW p. 17 packs). It only reads;
 * each item's Use button is in the gear list. Food always shows, so "none" is
 * plain to see; the vault doesn't judge what counts as running low.
 */
export function SuppliesPanel({ items }: { items: SupplyItem[] }) {
  const groups = supplySummary(items);
  return (
    <Panel title="Supplies" aside={SUPPLIES_SOURCE}>
      <dl className="flex flex-col divide-y divide-rule text-[15px]">
        {groups.map((g) => (
          <div key={g.key} className="flex gap-4 py-2 first:pt-0">
            <dt className="w-12 flex-none text-sm text-subtle">{g.title}</dt>
            <dd className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
              {g.total && <span className={g.total === "none" ? "text-muted" : "font-semibold"}>{g.total}</span>}
              {g.key === "food"
                ? g.lines.length > 0 && <span className="text-sm text-muted">{g.lines.map((l) => l.text).join(", ")}</span>
                : g.lines.map((l, i) => (
                    <span key={l.itemId ?? i}>
                      {l.text}
                      {i < g.lines.length - 1 && <span className="text-subtle"> ·</span>}
                    </span>
                  ))}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-subtle">Carried supplies, counted from the gear list. Use them there.</p>
    </Panel>
  );
}
