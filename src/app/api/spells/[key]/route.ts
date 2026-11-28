import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { rulings } from "@/db/schema";
import { can } from "@/lib/roles";
import { SPELL_GENERAL, spellText, type SpellTextView } from "@/lib/rules/spell-text";
import { getCurrentUser } from "@/lib/session";

/**
 * A spell's printed text (Woundwort's Warren pp. 25, 28-54;
 * src/lib/rules/spell-text.ts), for any signed-in player. Served here rather
 * than bundled into the page so the book text stays behind sign-in.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const viewer = await getCurrentUser();
  if (!viewer || !can.useApp(viewer)) return new Response("Sign in first.", { status: 401 });

  const raw = (await params).key;
  let key: string;
  try {
    key = decodeURIComponent(raw);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  const text = /^(mu|cl):[a-z0-9-]+$/.test(key) ? spellText(key) : null;
  if (!text) return new Response("Not found", { status: 404 });

  const rows = text.rulings.length
    ? await db.select({ key: rulings.key, status: rulings.status, answer: rulings.answer }).from(rulings).where(inArray(rulings.key, text.rulings))
    : [];
  const views: SpellTextView["rulings"] = text.rulings.map((k) => {
    const row = rows.find((r) => r.key === k);
    return { key: k, status: row?.status ?? "pending", answer: row?.answer ?? null };
  });

  const body: SpellTextView = { ...text, rulings: views, staff: can.approve(viewer), general: SPELL_GENERAL };
  return Response.json(body, { headers: { "Cache-Control": "private, no-store" } });
}
