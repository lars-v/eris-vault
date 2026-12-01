import Link from "next/link";
import { Nav } from "@/components/Nav";
import { PageHeader, Panel } from "@/components/ui";
import { listXpAwards, rulingsByKey, xpRoster } from "@/lib/queries";
import { CLASS_NAMES } from "@/lib/rules/advancement";
import { requireStaff } from "@/lib/session";
import { XpAwardForm } from "./XpAwardForm";

export const metadata = { title: "Award XP" };

const RULINGS = ["xp-shares", "xp-relative-level", "monster-xp-hit-dice"];
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** Jay works out what an adventure is worth and hands it out (src/lib/rules/xp-award.ts). */
export default async function XpAwardPage() {
  const viewer = await requireStaff();
  const [roster, past, rulings] = await Promise.all([xpRoster(), listXpAwards(10), rulingsByKey(RULINGS)]);

  return (
    <>
      <Nav viewer={viewer} active="gm" />
      <main className="mx-auto flex max-w-250 flex-col gap-6 px-4 py-6 sm:px-8 sm:py-10">
        <PageHeader eyebrow="GM tools" title="Award XP" tone="amber">
          <Link href="/gm" className="text-sm text-muted hover:text-lime">
            Back to GM tools
          </Link>
        </PageHeader>

        <p className="text-sm leading-relaxed text-muted">
          Add up what an adventure is worth, then hand it out. XP comes from monsters defeated and treasure found (Woundwort&apos;s Warren p. 12).
          A character who reaches a new level rolls the hit die on the sheet.
        </p>

        <XpAwardForm roster={roster} rulings={rulings} />

        <Panel title="Recent awards">
          {past.length === 0 ? (
            <p className="text-sm text-muted">No awards yet.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-rule">
              {past.map((a) => (
                <li key={a.id} className="flex flex-col gap-1 py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold">{a.note}</span>
                    <time className="text-xs text-subtle" dateTime={a.at.toISOString()}>
                      {a.at.toISOString().slice(0, 10)} · {a.byName ?? "unknown"}
                    </time>
                  </div>
                  <span className="text-sm text-muted">Worth {fmt(a.total)} XP</span>
                  <span className="text-sm text-soft">
                    {a.shares.map((s) => `${s.name} (${CLASS_NAMES[s.class] ?? s.class}) +${fmt(s.amount)}`).join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </main>
    </>
  );
}
