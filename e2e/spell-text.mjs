// Browser check for spell text (src/lib/rules/spell-text.ts): tapping a spell
// name opens what Woundwort's Warren says, and the lists carry the book's marks
// (Greyhawk spells, a chaotic cleric's reversed spells). Not part of `npm test`.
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
// The sheet keeps spells behind its Spells tab (src/lib/sheet-tabs.ts); ?tab=spells opens the sheet on it.
const sheet = (id) => `${BASE}/characters/${id}?tab=spells`;

/**
 * Opens the full spell list on a character sheet and taps one spell. `button`
 * is the chip's accessible name when it differs from the spell's name (a
 * Greyhawk spell reads "Greyhawk spell: Shield", a reversed one "Bless reversed").
 */
async function open(page, id, spellName, button = spellName) {
  if (page.url() !== sheet(id)) await page.goto(sheet(id));
  // A cleric's whole list folds away; a magic-user's sheet shows the spellbook.
  const list = page.locator("details", { has: page.locator("summary", { hasText: /spells · \d+/ }) });
  const book = page.getByRole("region", { name: "Spellbook" });
  const scope = id === cl ? list : book;
  await scope.waitFor();
  if (scope === list && !(await list.evaluate((d) => d.open))) await list.locator("summary").click();
  await scope.getByRole("button", { name: button, exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: spellName });
  await dialog.waitFor();
  await dialog.getByText("Loading the spell text").waitFor({ state: "detached" });
  return dialog;
}
const close = async (d) => {
  await d.getByRole("button", { name: "Close" }).click();
  await d.waitFor({ state: "detached" });
};

const [{ alignment: clericAlignment }] = await sql`select alignment from characters where id = ${cl}`;
// The magic-user's sheet shows only its spellbook, so the spells opened below go in it for the run.
const [{ spellbook: bookBefore }] = await sql`select spellbook from characters where id = ${mu}`;
const BOOK = ["mu:sleep", "mu:magic-missile", "mu:shield", "mu:lightning-bolt", "mu:confusion", "mu:contact-higher-plane", "mu:extension-iii"];
await sql`update characters set spellbook = ${[...new Set([...bookBefore, ...BOOK])]} where id = ${mu}`;

try {
  // Signed out: the text stays behind sign-in.
  const anon = await as(null);
  assert.equal((await anon.request.get(`${BASE}/api/spells/mu%3Asleep`)).status(), 401);

  const pat = await as("tok-pat");
  assert.equal((await pat.request.get(`${BASE}/api/spells/mu%3Anope`)).status(), 404);
  assert.equal((await pat.request.get(`${BASE}/api/spells/..%2F..%2Fetc`)).status(), 404);

  // Sleep: the WW p. 31 description, then WW p. 25 for every spell.
  let d = await open(pat, mu, "Sleep");
  await d.getByText("Magic-user spell · 1st level").waitFor();
  await d.getByText(/^A sleep spell affects from 2-16 1st level types/).waitFor();
  await d.getByText("Woundwort's Warren p. 31").waitFor();
  await d.getByText(/The caster may specify the target\(s\) of this spell/).waitFor();
  await d.getByText(/A saving throw versus magic is allowed against any spell/).waitFor();
  assert.equal(await d.getByText("Men & Magic", { exact: false }).filter({ hasNotText: "Volume 1" }).count(), 0);
  await shot(pat, "sleep");
  await close(d);

  // The magic-user list runs to 9th level now (WW p. 28), Greyhawk spells starred.
  await pat.getByRole("button", { name: "Edit spellbook" }).click();
  await pat.getByText(/^9th level · \d+ of 10$/).waitFor();
  await pat.getByRole("button", { name: "Greyhawk spell: Wish" }).waitFor();
  await shot(pat, "spellbook-edit");
  await pat.getByRole("button", { name: "Done" }).click();

  // Lightning Bolt is built on Fireball.
  d = await open(pat, mu, "Lightning Bolt");
  await d.getByText("Text it is built on").waitFor();
  await d.getByText(/^A missile which springs from the finger of the Magic-User\./).waitFor();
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

  // Magic Missile has its own WW text now, and waits on no ruling.
  d = await open(pat, mu, "Magic Missile");
  await d.getByText(/There is no measurable duration for this spell\./).waitFor();
  assert.equal(await d.getByText(/Waiting on Jay/).count(), 0);
  await close(d);

  // A Greyhawk spell: starred on the list, the footnote, and the pending ruling.
  d = await open(pat, mu, "Shield", "Greyhawk spell: Shield");
  await d.getByText("*: Spells optionally available from Supplement I: Greyhawk.").waitFor();
  await d.getByText("Waiting on Jay's ruling (greyhawk-spells).").waitFor();
  await shot(pat, "shield");
  await close(d);

  // Cleric spells have their own text.
  d = await open(pat, cl, "Light");
  await d.getByText("Cleric spell · 1st level").waitFor();
  await d.getByText(/It lasts for a number of turns equal to 12 \+ the number of levels o the user/).waitFor();
  await d.getByText("Underlined: Chaotic Clerics will only be able to cast the reversed version of this spell.").waitFor();
  await close(d);

  d = await open(pat, cl, "Create Food and Drink");
  await d.getByText(/creates sustenance and drinkable water/).waitFor();
  await close(d);

  d = await open(pat, cl, "Speak with the Dead");
  await d.getByText(/^A spell which allows the user to converse with a dead body/).waitFor();
  await close(d);

  // A chaotic cleric's underlined spells read "reversed" (WW p. 29).
  assert.equal(await pat.getByRole("button", { name: "Bless reversed", exact: true }).count(), 0);
  await sql`update characters set alignment = 'chaotic' where id = ${cl}`;
  await pat.goto(sheet(cl));
  d = await open(pat, cl, "Bless", "Bless reversed");
  await d.getByText(/Priests of Chaos will employ a reversed version of the spell/).waitFor();
  await close(d);
  await pat.getByText(/Reversed: "Chaotic Clerics will only be able to cast the reversed version of this spell"/).waitFor();
  await pat.getByRole("button", { name: "Find Traps", exact: true }).waitFor();
  await shot(pat, "chaotic-cleric");
  await sql`update characters set alignment = ${clericAlignment} where id = ${cl}`;

  // Prepared spells open the same text.
  const [{ spells_prepared: prepared }] = await sql`select spells_prepared from characters where id = ${mu}`;
  if (prepared.length > 0) {
    await pat.goto(sheet(mu));
    const card = pat.locator("section", { has: pat.getByRole("heading", { name: "Spells" }) });
    const first = card.locator("ul").first().getByRole("button").first();
    await first.click();
    await pat.getByRole("dialog").waitFor();
    await pat.keyboard.press("Escape");
  }

  // Jay gets a link to the open ruling instead.
  const jay = await as("tok-jay");
  d = await open(jay, mu, "Extension III", "Greyhawk spell: Extension III");
  await d.getByRole("link", { name: "Open ruling: greyhawk-spells" }).waitFor();
  await d.getByRole("link", { name: "Open ruling: extension-iii-level" }).waitFor();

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
  await sql`update characters set alignment = ${clericAlignment} where id = ${cl}`;
  await sql`update characters set spellbook = ${bookBefore} where id = ${mu}`;
  await browser.close();
  await sql.end();
}
