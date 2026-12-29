// Browser check for offering characters to the players (characters/owner-actions.ts):
// Jay offers a character on his own account from the GM tab, players see it on
// /party and on its sheet, the first to take it becomes its player, the offer
// ends, Jay can give it to another account, a player's own character can't be
// offered, two players taking at once leave one owner, and every change is
// audited. Not part of `npm test`.
//
// Runs against a local server with seeded sessions (see CLAUDE.md, "Local
// Postgres for browser testing"): `tok-pat` and `tok-sam` are players, `tok-jay`
// is the GM. Never point this at production.
//
//   DATABASE_URL=postgres://...local... BASE_URL=http://localhost:3000 NO_HMR=1 \
//   PLAYWRIGHT=/path/to/node_modules/playwright node e2e/character-offers.mjs
//
// Copies an approved character owned by u-pat onto Jay's account for the run,
// and soft-deletes it at the end (audit rows reference it).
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
const [source] = await sql`select id from characters where owner_id = 'u-pat' and status = 'approved' and deleted_at is null order by name limit 1`;
assert.ok(source, "No approved character owned by u-pat");
const columns = (
  await sql`select column_name from information_schema.columns where table_name = 'characters' and column_name not in ('id', 'name', 'owner_id', 'offered_at', 'master_id', 'starting_item_inventory_id', 'starting_item_roll_id')`
).map((r) => r.column_name);
const list = sql(columns);
const [{ id }] = await sql`
  insert into characters (name, owner_id, ${list})
  select 'E2E Foundling', 'u-jay', ${list} from characters where id = ${source.id} returning id`;
await sql`insert into character_classes (character_id, class, xp, active, base_hp_level, hp_max, hp_current)
          values (${id}, 'fighting-man', 0, true, 1, 8, 8)`;

const browser = await chromium.launch();
const errors = [];
const as = async (token) => {
  const ctx = await browser.newContext();
  if (process.env.NO_HMR) {
    await ctx.routeWebSocket(/\/_next\/(webpack-)?hmr/, (ws) => {
      const server = ws.connectToServer();
      server.onMessage((m) => !/"(action|type)":"(building|turbopack-message)"/.test(String(m)) && ws.send(m));
      ws.onMessage((m) => server.send(m));
    });
  }
  await ctx.addInitScript(() => {
    const style = () => document.head?.insertAdjacentHTML("beforeend", "<style>nextjs-portal{display:none!important}</style>");
    if (document.head) style();
    else document.addEventListener("DOMContentLoaded", style);
  });
  await ctx.addCookies([{ name: "authjs.session-token", value: token, url: BASE }]);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  return page;
};
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const row = async () => (await sql`select owner_id, offered_at from characters where id = ${id}`)[0];
const actions = async () => (await sql`select action, actor_id from audit_log where character_id = ${id} and action like 'character.%' order by created_at`).map((a) => `${a.action} ${a.actor_id}`);
async function until(check, what) {
  for (let i = 0; i < 80; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(`timed out waiting for ${what}`);
}
const take = (page) => page.getByRole("button", { name: "Take this character" });

try {
  const jay = await as("tok-jay");
  const pat = await as("tok-pat");
  const sam = await as("tok-sam");

  // 1. Not offered yet: a player sees no Take button.
  await pat.goto(`${BASE}/characters/${id}`);
  assert.equal(await take(pat).count(), 0);

  // 2. Jay offers it from the GM tab.
  await jay.goto(`${BASE}/characters/${id}?tab=gm`);
  await jay.getByRole("button", { name: "Offer to players" }).click();
  await until(async () => (await row()).offered_at !== null, "the offer");
  await jay.getByRole("button", { name: "Withdraw the offer" }).waitFor();
  assert.match(await jay.locator("header").first().textContent(), /Offered to the players/);
  assert.equal(await take(jay).count(), 0, "the owner can't take his own character");
  await shot(jay, "offers-gm");

  // 3. Players see it on /party and on its sheet.
  await pat.goto(`${BASE}/party`);
  assert.match(await pat.locator("main").textContent(), /Free to take: E2E Foundling/);
  await pat.getByRole("link", { name: "E2E Foundling" }).first().click();
  await take(pat).waitFor();
  await shot(pat, "offers-player");

  // 4. Pat takes it: Pat is its player, the offer ends, Sam can't take it now.
  await take(pat).click();
  await until(async () => (await row()).owner_id === "u-pat", "Pat taking it");
  assert.equal((await row()).offered_at, null);
  await until(async () => (await take(pat).count()) === 0, "the button gone");
  assert.match(await pat.locator("header").first().textContent(), /Player: Pat/);
  await sam.goto(`${BASE}/characters/${id}`);
  assert.equal(await take(sam).count(), 0);

  // 5. A player's character can't be offered; Jay gives it to Sam instead.
  await jay.goto(`${BASE}/characters/${id}?tab=gm`);
  assert.equal(await jay.getByRole("button", { name: "Offer to players" }).count(), 0);
  await jay.getByRole("combobox", { name: "Give to" }).selectOption({ label: "Sam" });
  await jay.getByRole("button", { name: "Give", exact: true }).click();
  await until(async () => (await row()).owner_id === "u-sam", "the gift to Sam");

  // 6. Back to Jay and offered again: Pat and Sam take it at once, and one of them has it.
  await sql`update characters set owner_id = 'u-jay', offered_at = now() where id = ${id}`;
  await pat.goto(`${BASE}/characters/${id}`);
  await sam.goto(`${BASE}/characters/${id}`);
  await Promise.all([take(pat).click(), take(sam).click()]);
  await until(async () => (await row()).offered_at === null, "one taker");
  await pat.waitForLoadState("networkidle");
  await sam.waitForLoadState("networkidle");
  const owner = (await row()).owner_id;
  assert.ok(owner === "u-pat" || owner === "u-sam");
  const loser = owner === "u-pat" ? sam : pat;
  await until(async () => /isn(’|')t offered to players any more/.test(await loser.locator("main, body").first().textContent()), "the refusal");

  // 7. Every change is audited, the players' too.
  const log = await actions();
  assert.deepEqual(log.slice(0, 3), ["character.offered u-jay", "character.taken u-pat", "character.given u-jay"]);
  assert.equal(log.filter((a) => a.startsWith("character.taken")).length, 2);

  assert.deepEqual(errors, [], "no page errors");
  console.log("character offers ok");
} finally {
  await browser.close();
  await sql`update characters set deleted_at = now() where id = ${id}`;
  await sql.end();
}
