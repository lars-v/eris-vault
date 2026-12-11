// Browser check for adding XP on the character sheet (XpField, setXp in
// src/app/(app)/characters/stat-actions.ts, applyXpChange in
// src/lib/rules/overrides.ts). Not part of `npm test`.
//
// Runs against a local server with seeded sessions (see CLAUDE.md, "Local
// Postgres for browser testing"): `tok-pat` owns the test characters. Never
// point this at production.
//
//   DATABASE_URL=postgres://...local... BASE_URL=http://localhost:3001 \
//   PLAYWRIGHT=/path/to/node_modules/playwright node e2e/xp-add.mjs
//
// Needs an approved human cleric owned by u-pat (CLERIC, default "Test Vicar").
// Puts its XP back afterwards; the audit entries stay, since audit_log is
// insert-only. Screenshots go to SHOTS if set. NO_HMR=1 when the server is
// `next dev` (Turbopack).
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
const [k] = await sql`select c.id, c.name, cc.id as class_id, cc.xp from characters c
  join character_classes cc on cc.character_id = c.id
  where c.name = ${process.env.CLERIC ?? "Test Vicar"} and c.owner_id = 'u-pat' and c.status = 'approved'
    and c.deleted_at is null and cc.class = 'cleric'`;
assert.ok(k, "No approved cleric owned by u-pat");
const xpNow = async () => (await sql`select xp from character_classes where id = ${k.class_id}`)[0].xp;
const lastAudit = async () =>
  (await sql`select after from audit_log where action = 'character.xp_set' and character_id = ${k.id} order by created_at desc limit 1`)[0]?.after;
const fmt = (n) => n.toLocaleString("en-US");

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
if (process.env.NO_HMR) {
  await ctx.routeWebSocket(/\/_next\/(webpack-)?hmr/, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => !/"(action|type)":"(building|turbopack-message)"/.test(String(m)) && ws.send(m));
    ws.onMessage((m) => server.send(m));
  });
}
await ctx.addCookies([{ name: "authjs.session-token", value: "tok-pat", url: BASE }]);
const page = await ctx.newPage();
// The two XP forms, one per box: the gear panel has an Add button too.
const xpForms = page.locator("form", { has: page.locator('input[name="classId"]') }).filter({ has: page.locator('input[name="amount"]') });
// XpField's outer block: the row of forms and the line under it.
const xpPanel = xpForms.first().locator("xpath=../..");
const earnedEmpty = () => page.waitForFunction(() => document.querySelector('form:has(input[name="mode"][value="add"]) input[name="amount"]')?.value === "");
const shot = async (name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });

const start = k.xp;
try {
  // The sheet keeps XP behind its Levels tab (src/lib/sheet-tabs.ts); ?tab=levels opens the sheet on it.
  await page.goto(`${BASE}/characters/${k.id}?tab=levels`);
  const earned = page.getByLabel("XP earned");
  const total = page.getByLabel("Total XP");
  await earned.waitFor();
  assert.equal(await earned.inputValue(), "", "The earned box opens empty");
  assert.equal(await total.inputValue(), String(start), "The total box holds the total");
  assert.equal(await xpPanel.getByRole("button", { name: /^(Add|Save)$/ }).count(), 0, "No button until something is typed");

  // Adding: the line under the boxes names the new total, and Add saves it.
  await earned.fill("350");
  await xpPanel.getByText(`New total ${fmt(start + 350)} XP.`).waitFor();
  assert.equal(await xpPanel.getByRole("button", { name: "Save", exact: true }).count(), 0, "Only Add while adding");
  await shot("xp-add-typed");
  await xpPanel.getByRole("button", { name: "Add", exact: true }).click();
  await page.waitForFunction((v) => document.querySelector('form:has(input[name="mode"][value="set"]) input[name="amount"]')?.value === v, String(start + 350));
  await earnedEmpty();
  assert.equal(await xpNow(), start + 350, "350 XP added");
  assert.deepEqual(await lastAudit(), { class: "cleric", xp: start + 350, added: 350 }, "The add is audited with the amount");

  // A second add counts from the new total.
  await page.getByLabel("XP earned").fill("50");
  await xpPanel.getByRole("button", { name: "Add", exact: true }).click();
  await page.waitForFunction((v) => document.querySelector('form:has(input[name="mode"][value="set"]) input[name="amount"]')?.value === v, String(start + 400));
  assert.equal(await xpNow(), start + 400, "Adds stack");

  // An award that gains two levels is refused before it is sent (one-level-per-adventure).
  await page.getByLabel("XP earned").fill("5000000");
  await xpPanel.getByText("No single award gains more than one level").waitFor();
  assert.equal(await xpPanel.getByRole("button", { name: "Add", exact: true }).count(), 0, "No Add button for a two-level award");
  await shot("xp-add-too-big");

  // Typing a total clears the earned box, and Save sets it.
  await page.getByLabel("Total XP").fill(String(start));
  assert.equal(await page.getByLabel("XP earned").inputValue(), "", "Typing a total clears the earned box");
  assert.equal(await xpPanel.getByRole("button", { name: "Add", exact: true }).count(), 0, "Only Save while setting");
  await xpPanel.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('form:has(input[name="mode"][value="set"]) button[type="submit"]'));
  assert.equal(await xpNow(), start, "Total set back");
  assert.deepEqual(await lastAudit(), { class: "cleric", xp: start }, "A set total is audited without an amount added");

  // Typing XP earned puts the total box back.
  await page.getByLabel("Total XP").fill("1");
  await page.getByLabel("XP earned").fill("10");
  assert.equal(await page.getByLabel("Total XP").inputValue(), String(start), "Typing XP earned resets the total box");
  await shot("xp-add-done");
  console.log("xp-add: all checks passed");
} finally {
  await sql`update character_classes set xp = ${start} where id = ${k.class_id}`;
  await browser.close();
  await sql.end();
}
