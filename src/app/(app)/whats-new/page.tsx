import { Nav } from "@/components/Nav";
import { PageHeader, Panel } from "@/components/ui";
import { CHANGELOG } from "@/lib/changelog";
import { requireUser } from "@/lib/session";

export const metadata = { title: "What's new" };

const longDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** What's new on the vault, newest first (src/lib/changelog.ts). */
export default async function WhatsNewPage() {
  const viewer = await requireUser();
  return (
    <>
      <Nav viewer={viewer} active="news" />
      <main className="mx-auto flex max-w-[860px] flex-col gap-6 px-4 py-6 sm:px-8 sm:py-10">
        <PageHeader eyebrow="Changes to the vault" title="What's new" />
        {CHANGELOG.map((entry) => (
          <Panel key={`${entry.date}-${entry.title}`} title={entry.title} aside={<time dateTime={entry.date}>{longDate.format(new Date(entry.date))}</time>}>
            <div className="flex flex-col gap-4 text-[15px] leading-relaxed">
              {entry.sections.map((s, i) => (
                <section key={i} className="flex flex-col gap-2">
                  {s.heading && <h3 className="font-semibold text-parchment-2">{s.heading}</h3>}
                  {s.text?.map((t) => (
                    <p key={t} className="text-soft">
                      {t}
                    </p>
                  ))}
                  {s.points && (
                    <ul className="flex list-disc flex-col gap-1.5 pl-5 text-soft">
                      {s.points.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
              {entry.footer && <p className="text-muted">{entry.footer}</p>}
            </div>
          </Panel>
        ))}
      </main>
    </>
  );
}
