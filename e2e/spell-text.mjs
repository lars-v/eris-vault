// Browser check for spell text (src/lib/rules/spell-text.ts): tapping a spell
// name opens what Men & Magic and WW say. Not part of `npm test`.
//
// Runs against a local server with seeded sessions (see CLAUDE.md, "Local
// Postgres for browser testing"): `tok-pat` owns the test characters, `tok-jay`
// is the GM. Never point this at production.
//
//   DATABASE_URL=postgres://...local... BASE_URL=http://localhost:3001 \
//   PLAYWRIGHT=/path/to/node_modules/playwright node e2e/spell-text.mjs
//
// Needs a magic-user and a cleric owned by u-pat (MAGIC_USER, default "Test
// Conjurer"; CLERIC, default "Test Vicar"). Screenshots go to SHOTS if set.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import postgres from "postgres";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT ?? "playwright");
const BASE = process.env.BASE_URL ?? "http://localhost:3001";
const SHOTS = process.env.SHOTS ?? "";
const url = process.env.DATABASE_URL ?? "";
if (!/localhost|127\.0\.0\.1/.test(url)) throw new Error("DATABASE_URL must be a local database.");

const sql = postgres(url, { max: 1 });
const idOf = async (name) => {
  const [c] = await sql`select id from characters where name = ${name} and owner_id = 'u-pat' and deleted_at is null`;
  assert.ok(c, `No character named ${name} owned by u-pat`);
  return c.id;
};
const mu = await idOf(process.env.MAGIC_USER ?? "Test Conjurer");
const cl = await idOf(process.env.CLERIC ?? "Test Vicar");
const [{ n: rollsBefore }] = await sql`select count(*)::int as n from rolls`;

const browser = await chromium.launch();
const as = async (token, viewport) => {
  const ctx = await browser.newContext(viewport ? { viewport } : {});
  // Against `next dev`, headless pages can reload in a loop: each HMR connection
  // gets a rebuild message. NO_HMR=1 keeps the socket (the page needs it to
  // hydrate) but drops the rebuild messages.
  if (process.env.NO_HMR) {
    await ctx.routeWebSocket(/\/_next\/(webpack-)?hmr/, (ws) => {
      const server = ws.connectToServer();
      server.onMessage((m) => !/"(action|type)":"(building|turbopack-message)"/.test(String(m)) && ws.send(m));
      ws.onMessage((m) => server.send(m));
    });
  }
  if (token) await ctx.addCookies([{ name: "authjs.session-token", value: token, url: BASE }]);
  return ctx.newPage();
};
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

/** Opens the full spell list on a character sheet and taps one spell. */
async function open(page, id, spellName) {
  if (!page.url().endsWith(`/characters/${id}`)) await page.goto(`${BASE}/characters/${id}`);
  const list = page.locator("details", { has: page.locator("summary", { hasText: /spells · \d+/ }) });
  await list.waitFor();
  if (!(await list.evaluate((d) => d.open))) await list.locator("summary").click();
  await list.getByRole("button", { name: spellName, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: spellName });
  await dialog.waitFor();
  await dialog.getByText("Loading the spell text").waitFor({ state: "detached" });
  return dialog;
}

try {
  // Signed out: the text stays behind sign-in.
  const anon = await as(null);
  assert.equal((await anon.request.get(`${BASE}/api/spells/mu%3Asleep`)).status(), 401);

  const pat = await as("tok-pat");
  assert.equal((await pat.request.get(`${BASE}/api/spells/mu%3Anope`)).status(), 404);
  assert.equal((await pat.request.get(`${BASE}/api/spells/..%2F..%2Fetc`)).status(), 404);

  // Sleep: Men & Magic p. 23, then the WW p. 25 note, then WW p. 23 for every spell.
  let d = await open(pat, mu, "Sleep");
  await d.getByText("Magic-user spell · 1st level").waitFor();
  await d.getByText("A Sleep spell affects from 2-16 1st-level types").waitFor();
  await d.getByText("Men & Magic p. 23").waitFor();
  await d.getByText("Woundwort's Warren p. 25 · house rules").waitFor();
  await d.getByText("The caster may specify the target(s) of this spell").waitFor();
  await d.getByText(/A saving throw versus magic is allowed against any spell/).waitFor();
  await shot(pat, "sleep");
  await d.getByRole("button", { name: "Close" }).click();
  await d.waitFor({ state: "detached" });

  // Lightning Bolt points to Fire Ball for its damage.
  d = await open(pat, mu, "Lightning Bolt");
  await d.getByText("Text it refers to").waitFor();
  await d.getByText("A missile which springs from the finger of the Magic-User.").waitFor();
  await pat.keyboard.press("Escape");
  await d.waitFor({ state: "detached" });

  // Contact Higher Plane: the printed table, and WW's extended casting time.
  d = await open(pat, mu, "Contact Higher Plane");
  await d.getByRole("columnheader", { name: "Chance of Knowing" }).waitFor();
  assert.equal(await d.locator("tbody tr").count(), 10);
  await d.getByText("Casting Times", { exact: true }).waitFor();
  await shot(pat, "contact-higher-plane");
  // A tap on the backdrop closes it.
  await pat.mouse.click(5, 5);
  await d.waitFor({ state: "detached" });

  // Magic Missile: WW points to a book the vault doesn't have; the player waits on Jay.
  d = await open(pat, mu, "Magic Missile");
  await d.getByText("There is no measurable duration for this spell.").waitFor();
  await d.getByText(/sends this spell to\s*Moldvay D&D Basic Rulebook p\. B16/).waitFor();
  await d.getByText("Waiting on Jay's ruling (spell-text-missing).").waitFor();
  await shot(pat, "magic-missile");
  await d.getByRole("button", { name: "Close" }).click();

  // Cleric spells: "same as that for Magic-Users" brings the magic-user text along.
  d = await open(pat, cl, "Light");
  await d.getByText("Cleric spell · 1st level").waitFor();
  await d.getByText("This spell is the same as that for Magic-Users, except that it has a basic duration of 12 turns.").waitFor();
  await d.getByText("A spell to cast light in a circle 3\" in diameter, not equal to full daylight.", { exact: false }).waitFor();
  await d.getByRole("button", { name: "Close" }).click();

  d = await open(pat, cl, "Create Food and Drink");
  await d.getByText("Create Food", { exact: true }).waitFor();
  await d.getByText("Create Water", { exact: true }).waitFor();
  await d.getByText("Waiting on Jay's ruling (create-food-and-drink).").waitFor();
  await d.getByRole("button", { name: "Close" }).click();

  d = await open(pat, cl, "Speak with the Dead");
  await d.getByText("No campaign book in the vault describes this spell.").waitFor();
  await d.getByRole("button", { name: "Close" }).click();

  // Prepared spells open the same text.
  const [{ spells_prepared: prepared }] = await sql`select spells_prepared from characters where id = ${mu}`;
  if (prepared.length > 0) {
    const card = pat.locator("section", { has: pat.getByRole("heading", { name: "Spells" }) });
    const first = card.locator("ul").first().getByRole("button").first();
    const name = (await first.textContent()).trim();
    await first.click();
    await pat.getByRole("dialog", { name }).waitFor();
    await pat.keyboard.press("Escape");
  }

  // Jay gets a link to the open ruling instead.
  const jay = await as("tok-jay");
  d = await open(jay, mu, "Mirror Image");
  await d.getByRole("link", { name: "Open ruling: spell-text-missing" }).waitFor();

  // Phone width: the dialog fits with a gutter and the page doesn't scroll sideways.
  const phone = await as("tok-pat", { width: 375, height: 740 });
  d = await open(phone, mu, "Confusion");
  const box = await d.boundingBox();
  assert.ok(box.x >= 15 && box.x + box.width <= 360, `dialog at ${box.x}..${box.x + box.width}`);
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await shot(phone, "phone-confusion");

  // Reading spells rolls nothing.
  const [{ n: rollsAfter }] = await sql`select count(*)::int as n from rolls`;
  assert.equal(rollsAfter, rollsBefore);
  console.log("spell text: all checks passed");
} finally {
  await browser.close();
  await sql.end();
}
