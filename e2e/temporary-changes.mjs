// Browser check for scores changed for a time on the sheet
// (src/lib/rules/temporary.ts). Not part of `npm test`.
//
// Runs against a local server with seeded sessions (see CLAUDE.md, "Local
// Postgres for browser testing"): `tok-pat` owns the test characters,
// `tok-sam` owns none, `tok-jay` is the GM. Never point this at production.
//
//   DATABASE_URL=postgres://...local... BASE_URL=http://localhost:3001 \
//   PLAYWRIGHT=/path/to/node_modules/playwright node e2e/temporary-changes.mjs
//
// Needs an approved character owned by u-pat (APPROVED, default "Test
// Conjurer", Strength 13 or less and Constitution 5 to 16) and a submitted
// one (SUBMITTED, default "Raz", Dexterity 4 or more), with no changes in force. Ends every
// change it adds and puts drained points back. Screenshots go to SHOTS if set.
// NO_HMR=1 when the server is `next dev`.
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
const load = async (name, status, ok) => {
  const [c] = await sql`select id, str, dex, con, str_drained, con_drained from characters
    where name = ${name} and owner_id = 'u-pat' and status = ${status} and deleted_at is null`;
  assert.ok(c, `No ${status} character named ${name} owned by u-pat`);
  assert.ok(ok(c), `${name} doesn't have the scores this check needs`);
  const [{ n }] = await sql`select count(*)::int as n from temporary_changes where character_id = ${c.id} and ended_at is null`;
  assert.equal(n, 0, `${name} already has changes in force`);
  return c;
};
const approved = await load(process.env.APPROVED ?? "Test Conjurer", "approved", (c) => c.str <= 13 && c.con >= 5 && c.con <= 16);
const submitted = await load(process.env.SUBMITTED ?? "Raz", "submitted", (c) => c.dex >= 4);
const open = async (id) =>
  (await sql`select ability, amount, reason, added_by from temporary_changes where character_id = ${id} and ended_at is null order by created_at`).map((r) => ({ ...r }));
const audits = async (id, action) =>
  (await sql`select count(*)::int as n from audit_log where action = ${action} and character_id = ${id}`)[0].n;
const [{ n: rollsBefore }] = await sql`select count(*)::int as n from rolls`;
const auditBase = {
  added: await audits(approved.id, "character.temporary_added"),
  ended: await audits(approved.id, "character.temporary_ended"),
  jay: await audits(submitted.id, "character.temporary_added"),
};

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
const panelOf = (page) => page.locator("section", { has: page.getByRole("heading", { name: "Temporary changes" }) });
const abilities = (page) => page.locator("section", { has: page.getByRole("heading", { name: "Abilities" }) });
/** WW p. 5, and the sheet's way of writing it. */
const mod = (s) => (s === 3 ? -2 : s <= 6 ? -1 : s <= 14 ? 0 : s <= 17 ? 1 : 2);
const fmt = (m) => (m > 0 ? `+${m}` : m < 0 ? `−${-m}` : "0");
/** The modifier box on one ability's tile. */
const modBox = (page, name) => abilities(page).locator("li", { has: page.locator(`abbr[title="${name}"]`) }).locator("span.min-w-9");
/** The sheet keeps its panels behind tabs (src/lib/sheet-tabs.ts); abilities and these changes are on the first, Play. */
const openTab = (page, name) => page.getByRole("tab", { name }).click();

/** The score editor a tile opens (ScoreEditor.tsx). */
const editor = (page) => page.getByRole("dialog");
/** Opens a score's tile, steps it by `amount` (negative lowers), types the cause and saves it for a time. */
async function add(page, ability, amount, reason) {
  await abilities(page).getByRole("button", { name: new RegExp(`^Change ${ability},`) }).click();
  const box = editor(page);
  const step = box.getByRole("button", { name: `${amount < 0 ? "Lower" : "Raise"} ${ability}` });
  for (let i = 0; i < Math.abs(amount); i++) await step.click();
  await box.getByLabel("What causes it?").fill(reason);
  await box.getByRole("button", { name: "Save for a time" }).click();
  await box.waitFor({ state: "detached" });
}

try {
  const { str, con } = approved;

  // The player, on an approved character.
  const pat = await as("tok-pat");
  await pat.goto(`${BASE}/characters/${approved.id}`);
  const panel = panelOf(pat);
  // No changes in force: no panel, and the tiles say how to add one.
  await abilities(pat).getByText("Tap a score to change it for a time or for good.").waitFor();
  assert.equal(await panel.count(), 0);

  // A Strength spell of 5 (WW p. 45): the editor shows the score it leaves and what follows it.
  await abilities(pat).getByRole("button", { name: `Change Strength, ${str}` }).click();
  const box = editor(pat);
  for (let i = 0; i < 5; i++) await box.getByRole("button", { name: "Raise Strength" }).click();
  await box.getByText(`${str} → ${str + 5} now`).waitFor();
  if (mod(str + 5) !== mod(str)) await box.getByText("Melee to hit and damage on the weapon table follow it (WW p. 5).").waitFor();
  await box.getByLabel("What causes it?").fill("Strength spell, 8 game hours");
  await box.getByRole("button", { name: "Save for a time" }).click();
  await panel.getByText("Strength spell, 8 game hours").waitFor();
  await abilities(pat).getByText(`Strength ${str}, +5 for a time: ${str + 5} now`, { exact: true }).waitFor();
  assert.deepEqual(await open(approved.id), [{ ability: "str", amount: 5, reason: "Strength spell, 8 game hours", added_by: "u-pat" }]);
  // The score itself stays as it is.
  assert.equal((await sql`select str from characters where id = ${approved.id}`)[0].str, str);
  // Bonuses follow the changed score (table decision temporary-scores).
  assert.equal(await modBox(pat, "Strength").textContent(), fmt(mod(str + 5)));
  await pat.getByText(`Strength bonuses and penalties (${fmt(mod(str + 5))} here) apply to melee rolls`).waitFor();
  // A player's change is audited, so Jay sees it.
  assert.equal(await audits(approved.id, "character.temporary_added"), auditBase.added + 1);

  // A second change past 18 stops at 18 (Jay's ruling ability-range).
  await add(pat, "Strength", 18 - str, "Potion of giant strength");
  await panel.getByText("Potion of giant strength").waitFor();
  await abilities(pat).getByText(`Strength ${str}, +${18 - str + 5} for a time: 18 now (kept within 3 to 18, Jay's ruling)`, { exact: true }).waitFor();
  assert.equal(await modBox(pat, "Strength").textContent(), "+2");

  // A change and energy drain on the same score: the change, then the drained points.
  await sql`update characters set con_drained = 3 where id = ${approved.id}`;
  await add(pat, "Constitution", -2, "Methuselah's Curse");
  await abilities(pat).getByText(`Constitution ${con}, −2 for a time, 3 drained: ${con - 5} now (WW p. 56)`, { exact: true }).waitFor();
  // The energy drain panel shows the same score now.
  const drainPanel = pat.locator("section", { has: pat.getByRole("heading", { name: "Energy drain" }) });
  await drainPanel.getByText(`Constitution ${con}, 3 drained: ${con - 5} now`, { exact: true }).waitFor();
  await shot(pat, "temporary-changes");

  // Constitution raised to 15: survive adversity and the next hit die follow it, drain doesn't.
  await add(pat, "Constitution", 17 - con, "Potion of vitality");
  await abilities(pat).getByText(`Constitution ${con}, +${15 - con} for a time, 3 drained: 12 now (WW p. 56)`, { exact: true }).waitFor();
  await abilities(pat).getByText("Survive adversity, Constitution 15: 100% chance").waitFor();
  assert.equal(await modBox(pat, "Constitution").textContent(), "+1");
  await openTab(pat, "Levels");
  const levels = pat.locator("section", { has: pat.getByRole("heading", { name: "Levels and hit points" }) });
  await levels.waitFor();
  if ((await levels.getByText(/hit die is 1d6/).count()) > 0) await levels.getByText(/\+1 for Constitution/).waitFor();
  await openTab(pat, "Play");
  await drainPanel.getByText(`Constitution ${con}, 3 drained: 12 now`, { exact: true }).waitFor();
  await panel.getByRole("button", { name: `End +${17 - con} Constitution, Potion of vitality` }).click();
  await abilities(pat).getByText(`Constitution ${con}, −2 for a time, 3 drained: ${con - 5} now (WW p. 56)`, { exact: true }).waitFor();

  // Ending a change puts the score back.
  await panel.getByRole("button", { name: "End +5 Strength, Strength spell, 8 game hours" }).click();
  await abilities(pat).getByText(`Strength ${str}, +${18 - str} for a time: 18 now`, { exact: true }).waitFor();
  assert.equal((await open(approved.id)).length, 2);
  // Two ended so far: the potion of vitality and the Strength spell.
  assert.equal(await audits(approved.id, "character.temporary_ended"), auditBase.ended + 2);

  // Ending a change that another tab already ended is refused.
  const pat2 = await as("tok-pat");
  await pat2.goto(`${BASE}/characters/${approved.id}`);
  await panel.getByRole("button", { name: /^End .*Potion of giant strength$/ }).click();
  // Strength has no change left; Constitution's stays.
  await abilities(pat).getByText(/for a time:/).waitFor({ state: "detached" });
  await abilities(pat).getByText(`Constitution ${con}, −2 for a time, 3 drained: ${con - 5} now (WW p. 56)`, { exact: true }).waitFor();
  await panelOf(pat2).getByRole("button", { name: /^End .*Potion of giant strength$/ }).click();
  await panelOf(pat2).getByRole("alert").filter({ hasText: "That change has already ended." }).waitFor();

  // Another player sees the changes but can't add or end them.
  const sam = await as("tok-sam");
  await sam.goto(`${BASE}/characters/${approved.id}`);
  await panelOf(sam).getByText("Methuselah's Curse").waitFor();
  assert.equal(await panelOf(sam).getByRole("button").count(), 0);
  assert.equal(await abilities(sam).getByRole("button").count(), 0);

  // A player can't change scores on a character still waiting on Jay: the tiles don't open.
  await pat.goto(`${BASE}/characters/${submitted.id}`);
  await abilities(pat).waitFor();
  assert.equal(await panelOf(pat).count(), 0);
  assert.equal(await abilities(pat).getByRole("button").count(), 0);

  // Jay can, and it's audited.
  const jay = await as("tok-jay");
  await jay.goto(`${BASE}/characters/${submitted.id}`);
  await add(jay, "Dexterity", -1, "Cursed ring");
  await abilities(jay).getByText(`Dexterity ${submitted.dex}, −1 for a time: ${submitted.dex - 1} now`, { exact: true }).waitFor();
  assert.deepEqual(await open(submitted.id), [{ ability: "dex", amount: -1, reason: "Cursed ring", added_by: "u-jay" }]);
  assert.equal(await audits(submitted.id, "character.temporary_added"), auditBase.jay + 1);
  await shot(jay, "temporary-changes-jay");
  await panelOf(jay).getByRole("button", { name: "End −1 Dexterity, Cursed ring" }).click();
  await panelOf(jay).waitFor({ state: "detached" });

  // Changing scores for a time rolls nothing: the amount comes from the table.
  const [{ n: rollsAfter }] = await sql`select count(*)::int as n from rolls`;
  assert.equal(rollsAfter, rollsBefore);
  console.log("temporary changes: all checks passed");
} finally {
  await sql`update temporary_changes set ended_at = now(), ended_by = 'u-jay'
    where character_id in (${approved.id}, ${submitted.id}) and ended_at is null`;
  await sql`update characters set str_drained = ${approved.str_drained}, con_drained = ${approved.con_drained} where id = ${approved.id}`;
  await browser.close();
  await sql.end();
}
