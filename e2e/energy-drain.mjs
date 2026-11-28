// Browser check for energy drain on the sheet (WW p. 56;
// src/lib/rules/energy-drain.ts). Not part of `npm test`.
//
// Runs against a local server with seeded sessions (see CLAUDE.md, "Local
// Postgres for browser testing"): `tok-pat` owns the test characters,
// `tok-sam` owns none, `tok-jay` is the GM. Never point this at production.
//
//   DATABASE_URL=postgres://...local... BASE_URL=http://localhost:3001 \
//   PLAYWRIGHT=/path/to/node_modules/playwright node e2e/energy-drain.mjs
//
// Needs an approved character owned by u-pat (APPROVED, default "Test
// Conjurer") and a submitted one (SUBMITTED, default "Raz"), both with Strength
// and Constitution assigned. Puts their drained points back to what they were.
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
const load = async (name, status) => {
  const [c] = await sql`select id, str, con, str_drained, con_drained from characters
    where name = ${name} and owner_id = 'u-pat' and status = ${status} and deleted_at is null`;
  assert.ok(c, `No ${status} character named ${name} owned by u-pat`);
  assert.ok(c.str !== null && c.con !== null, `${name} needs Strength and Constitution`);
  return c;
};
const approved = await load(process.env.APPROVED ?? "Test Conjurer", "approved");
const submitted = await load(process.env.SUBMITTED ?? "Raz", "submitted");
const drained = async (id) => (await sql`select str, con, str_drained, con_drained from characters where id = ${id}`)[0];
const [{ n: rollsBefore }] = await sql`select count(*)::int as n from rolls`;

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
const panelOf = (page) => page.locator("section", { has: page.getByRole("heading", { name: "Energy drain" }) });

/** Opens the editor, picks the score, types the amount and presses the button. */
async function change(page, ability, amount, button) {
  const panel = panelOf(page);
  if (await panel.getByRole("button", { name: "Change" }).isVisible()) await panel.getByRole("button", { name: "Change" }).click();
  await panel.getByText(ability, { exact: true }).click();
  await panel.getByLabel("How many points?").fill(String(amount));
  await panel.getByRole("button", { name: button }).click();
}

try {
  await sql`update characters set str_drained = 0, con_drained = 0 where id in (${approved.id}, ${submitted.id})`;
  const con = approved.con;

  // The player, on an approved character.
  const pat = await as("tok-pat");
  await pat.goto(`${BASE}/characters/${approved.id}`);
  const panel = panelOf(pat);
  await panel.getByText("Nothing drained.").waitFor();
  await panel.getByText("What drains what").click();
  await panel.getByText("Wights, wraiths and other lesser undead drain 1d6 Constitution.").waitFor();
  await panel.getByText("Shadows drain 1d6 Strength.").waitFor();

  // A wight drains 4 Constitution: the score stays, the points sit beside it.
  await change(pat, "Constitution", 4, /^Drain: \d+ left$/);
  await panel.getByText(`${con - 4}`, { exact: true }).waitFor();
  await panel.getByText(/4 drained/).waitFor();
  await pat.getByText(`4 drained: ${con - 4} now (WW p. 56)`).waitFor();
  assert.deepEqual(await drained(approved.id), { str: approved.str, con, str_drained: 0, con_drained: 4 });
  await shot(pat, "drained");

  // A day passes: 1 point back.
  await change(pat, "Constitution", 1, /^Recover/);
  await pat.getByText(`3 drained: ${con - 3} now (WW p. 56)`).waitFor();
  assert.equal((await drained(approved.id)).con_drained, 3);

  // More than is left is refused, and nothing changes.
  await change(pat, "Constitution", con - 3 + 1, /^Drain/);
  await panel.getByRole("alert").filter({ hasText: `Constitution has ${con - 3} left to drain.` }).waitFor();
  assert.equal((await drained(approved.id)).con_drained, 3);

  // Drained to 0: lost (WW p. 56).
  await panel.getByLabel("How many points?").fill(String(con - 3));
  await panel.getByRole("button", { name: /^Drain/ }).click();
  await panel.getByText(/Drained to 0: "A character drained to 0 in a score is lost/).waitFor();
  await shot(pat, "drained-out");

  // With no Strength drained there is nothing to recover.
  await panel.getByRole("button", { name: "Change" }).click();
  await panel.getByText("Strength", { exact: true }).click();
  assert.ok(await panel.getByRole("button", { name: /^Recover/ }).isDisabled(), "Recover is off with no Strength drained");
  await panel.getByRole("button", { name: "Done" }).click();

  // Another player sees the drain but can't change it.
  const sam = await as("tok-sam");
  await sam.goto(`${BASE}/characters/${approved.id}`);
  await panelOf(sam).getByText(/drained/).first().waitFor();
  assert.equal(await panelOf(sam).getByRole("button", { name: "Change" }).count(), 0);
  // With nothing drained, the panel isn't shown to someone who can't change it.
  await sql`update characters set con_drained = 0 where id = ${approved.id}`;
  await sam.reload();
  await sam.getByRole("heading", { name: "Abilities" }).waitFor();
  assert.equal(await panelOf(sam).count(), 0);

  // A player can't record drain on a character still waiting on Jay; Jay can, and it's audited.
  await pat.goto(`${BASE}/characters/${submitted.id}`);
  await pat.getByRole("heading", { name: "Abilities" }).waitFor();
  assert.equal(await panelOf(pat).count(), 0);
  const jay = await as("tok-jay");
  await jay.goto(`${BASE}/characters/${submitted.id}`);
  const [{ n: auditBefore }] = await sql`select count(*)::int as n from audit_log where action = 'character.drain_changed' and character_id = ${submitted.id}`;
  await change(jay, "Strength", 2, /^Drain/);
  await jay.getByText(`2 drained: ${submitted.str - 2} now (WW p. 56)`).waitFor();
  const [{ n: auditAfter }] = await sql`select count(*)::int as n from audit_log where action = 'character.drain_changed' and character_id = ${submitted.id}`;
  assert.equal(auditAfter, auditBefore + 1);

  // Recording drain rolls nothing: the dice go with the monster's hit, at the table.
  const [{ n: rollsAfter }] = await sql`select count(*)::int as n from rolls`;
  assert.equal(rollsAfter, rollsBefore);
  console.log("energy drain: all checks passed");
} finally {
  await sql`update characters set str_drained = ${approved.str_drained}, con_drained = ${approved.con_drained} where id = ${approved.id}`;
  await sql`update characters set str_drained = ${submitted.str_drained}, con_drained = ${submitted.con_drained} where id = ${submitted.id}`;
  await browser.close();
  await sql.end();
}
