// Browser check for minions on the sheet (retainers, WW pp. 12-15;
// src/lib/rules/minions.ts). Not part of `npm test`.
//
// Runs against a local server with seeded sessions (see CLAUDE.md, "Local
// Postgres for browser testing"): `tok-pat` owns the test characters,
// `tok-sam` owns none, `tok-jay` is the GM. Never point this at production.
//
//   DATABASE_URL=postgres://...local... BASE_URL=http://localhost:3001 \
//   PLAYWRIGHT=/path/to/node_modules/playwright node e2e/minions.mjs
//
// Needs three characters owned by u-pat, all with Charisma: MINION (default
// "Raz"), MASTER (default "Test Conjurer", 4th level or higher) and LOW
// (default "E2E Elf 173", below 4th level). Adds and soft-deletes one
// throwaway draft ("E2E Master …") to check that deleting a master lets its
// minions go. Puts the three characters' masters back as they were.
// Screenshots go to SHOTS if set. NO_HMR=1 when the server is `next dev`.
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
const load = async (name) => {
  const [c] = await sql`select id, name, cha, master_id, loyalty from characters
    where name = ${name} and owner_id = 'u-pat' and deleted_at is null`;
  assert.ok(c, `No character named ${name} owned by u-pat`);
  assert.ok(c.cha !== null, `${name} needs Charisma`);
  return c;
};
const minion = await load(process.env.MINION ?? "Raz");
const master = await load(process.env.MASTER ?? "Test Conjurer");
const low = await load(process.env.LOW ?? "E2E Elf 173");
const link = async (id) => (await sql`select master_id, loyalty from characters where id = ${id}`)[0];
const audits = async (action, id) =>
  (await sql`select count(*)::int as n from audit_log where action = ${action} and character_id = ${id}`)[0].n;
// The WW p. 5 table, for the expected starting loyalty.
const mod = (s) => (s === 3 ? -2 : s <= 6 ? -1 : s <= 14 ? 0 : s <= 17 ? 1 : 2);
const fmt = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

const browser = await chromium.launch();
const as = async (token) => {
  const ctx = await browser.newContext();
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
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
// The sheet keeps minions behind its "Notes and minions" tab (src/lib/sheet-tabs.ts); ?tab=notes opens the sheet on it.
const sheet = (id) => `${BASE}/characters/${id}?tab=notes`;
const panelOf = (page) => page.locator("section", { has: page.getByRole("heading", { name: "Minions" }) });
const optionNames = async (select) => (await select.locator("option").allTextContents()).map((t) => t.trim());

let throwaway = null;
try {
  await sql`update characters set master_id = null, loyalty = null where id in (${minion.id}, ${master.id}, ${low.id})`;

  // The player pairs two of their own characters from the minion's sheet.
  const pat = await as("tok-pat");
  await pat.goto(sheet(minion.id));
  const panel = panelOf(pat);
  const serve = panel.getByLabel(`Make ${minion.name} a minion of`);
  await serve.waitFor();
  await serve.selectOption({ label: master.name });
  const loyalty = mod(master.cha);
  await panel.getByText(`Loyalty starts at ${fmt(loyalty)}, ${master.name}'s Charisma bonus`).waitFor();
  assert.equal(await panel.getByText(/rarely serve a character below 4th level/).count(), 0, "no WW p. 13 note for a 4th-level master");
  // A master below 4th level gets the WW p. 13 note and the open ruling.
  await serve.selectOption({ label: low.name });
  await panel.getByText(/will rarely serve a character below 4th level" \(WW p\. 13\)/).waitFor();
  await panel.getByText("Waiting on Jay's ruling (minion-master-level).").waitFor();
  await shot(pat, "assign-low");
  await serve.selectOption({ label: master.name });
  const assignedBefore = await audits("minion.assigned", minion.id);
  await panel.getByRole("button", { name: "Assign" }).click();
  await panel.getByText(`${minion.name} serves ${master.name}.`).waitFor();
  await pat.getByText(`Minion of ${master.name}`, { exact: true }).waitFor();
  assert.deepEqual(await link(minion.id), { master_id: master.id, loyalty });
  assert.equal(await audits("minion.assigned", minion.id), assignedBefore + 1, "a player's assignment is audited");
  // The player can't change loyalty (WW p. 15: the referee awards it).
  assert.equal(await panel.getByLabel("Set loyalty").count(), 0);
  await shot(pat, "minion-sheet");

  // The master's sheet lists the minion, and won't offer to make the master serve its own minion.
  await pat.goto(sheet(master.id));
  const mpanel = panelOf(pat);
  await mpanel.getByRole("heading", { name: `Serving ${master.name}` }).waitFor();
  await mpanel.getByRole("link", { name: minion.name }).waitFor();
  await mpanel.getByText(`Loyalty ${fmt(loyalty)}`).waitFor();
  await mpanel.getByText("Waiting on Jay's ruling (minion-limit).").waitFor();
  const masterServe = mpanel.getByLabel(`Make ${master.name} a minion of`);
  if (await masterServe.count()) assert.ok(!(await optionNames(masterServe)).includes(minion.name), "no loop offered");
  await shot(pat, "master-sheet");

  // The party card says whom the minion serves.
  await pat.goto(`${BASE}/party`);
  await pat.getByText(`Minion of ${master.name}`).first().waitFor();

  // Another player sees the pairing but can't change it.
  const sam = await as("tok-sam");
  await sam.goto(sheet(minion.id));
  await panelOf(sam).getByText(`${minion.name} serves ${master.name}.`).waitFor();
  assert.equal(await panelOf(sam).getByRole("button", { name: /Let .* go/ }).count(), 0);
  assert.equal(await panelOf(sam).locator("select").count(), 0);

  // Jay sets loyalty; the band follows the Retainer Loyalty Table (WW p. 15).
  const jay = await as("tok-jay");
  await jay.goto(sheet(minion.id));
  const jpanel = panelOf(jay);
  const loyaltyBefore = await audits("minion.loyalty_set", minion.id);
  await jpanel.getByLabel("Set loyalty").fill("-4");
  await jpanel.getByText("Disloyal: Will seek own advantage. May steal, desert, or both.").waitFor();
  await jpanel.getByRole("button", { name: "Save" }).click();
  await jpanel.getByText("Loyalty: Disloyal").waitFor();
  assert.equal((await link(minion.id)).loyalty, -4);
  assert.equal(await audits("minion.loyalty_set", minion.id), loyaltyBefore + 1);
  await shot(jay, "loyalty");

  // The player lets the minion go from the master's sheet, in two steps.
  const releasedBefore = await audits("minion.released", minion.id);
  await pat.goto(sheet(master.id));
  await panelOf(pat).getByRole("button", { name: `Let ${minion.name} go` }).click();
  await panelOf(pat).getByText(`${minion.name} stops serving ${master.name}. Loyalty is lost.`).waitFor();
  await panelOf(pat).getByRole("button", { name: "Yes, let go" }).click();
  await panelOf(pat).getByRole("link", { name: minion.name }).waitFor({ state: "detached" });
  assert.deepEqual(await link(minion.id), { master_id: null, loyalty: null });
  assert.equal(await audits("minion.released", minion.id), releasedBefore + 1);

  // From the master's side: a throwaway draft takes the minion, then is deleted, which lets the minion go.
  [throwaway] = await sql`insert into characters (owner_id, name, status, cha)
    values ('u-pat', ${`E2E Master ${Date.now() % 100000}`}, 'draft', 16) returning id, name`;
  await pat.goto(sheet(throwaway.id));
  const take = panelOf(pat).getByLabel(`Give ${throwaway.name} a minion`);
  await take.selectOption({ label: minion.name });
  await panelOf(pat).getByText(`Loyalty starts at +1, ${throwaway.name}'s Charisma bonus`).waitFor();
  await panelOf(pat).getByRole("button", { name: "Add minion" }).click();
  await panelOf(pat).getByRole("link", { name: minion.name }).waitFor();
  assert.deepEqual(await link(minion.id), { master_id: throwaway.id, loyalty: 1 });
  // Serving someone already: not offered as anyone else's minion until let go.
  await pat.goto(sheet(master.id));
  const give = panelOf(pat).getByLabel(`Give ${master.name} a minion`);
  if (await give.count()) assert.ok(!(await optionNames(give)).includes(minion.name), "a serving minion isn't offered");
  await pat.goto(`${BASE}/party?view=mine`);
  await pat.getByRole("button", { name: `Delete ${throwaway.name}` }).click();
  await pat.getByRole("button", { name: "Yes, delete" }).click();
  await pat.getByRole("link", { name: throwaway.name }).waitFor({ state: "detached" });
  assert.deepEqual(await link(minion.id), { master_id: null, loyalty: null });
  const [why] = await sql`select after from audit_log where action = 'minion.released' and character_id = ${minion.id}
    order by created_at desc limit 1`;
  assert.equal(why.after.why, "master deleted");
  console.log("minions: all checks passed");
} finally {
  for (const c of [minion, master, low]) {
    await sql`update characters set master_id = ${c.master_id}, loyalty = ${c.loyalty} where id = ${c.id}`;
  }
  if (throwaway) await sql`update characters set deleted_at = coalesce(deleted_at, now()) where id = ${throwaway.id}`;
  await browser.close();
  await sql.end();
}
