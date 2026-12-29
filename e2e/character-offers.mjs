// Browser check for taking characters Jay made (characters/owner-actions.ts): a
// character on Jay's account is free to take with no offer first (one on an
// admin's account isn't), players see it
// on /party and on its sheet, the first to take it becomes its player, nobody
// takes it from that player, Jay can give it to another account, two players
// taking at once leave one owner, and every change is audited. Not part of
// `npm test`.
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
  await sql`select column_name from information_schema.columns where table_name = 'characters' and column_name not in ('id', 'name', 'owner_id', 'master_id', 'starting_item_inventory_id', 'starting_item_roll_id')`
).map((r) => r.column_name);
const list = sql(columns);
const [{ id }] = await sql`
  insert into characters (name, owner_id, ${list})
  select 'E2E Foundling', 'u-jay', ${list} from characters where id = ${source.id} returning id`;
await sql`insert into character_classes (character_id, class, xp, active, base_hp_level, hp_max, hp_current)
          values (${id}, 'fighting-man', 0, true, 1, 8, 8)`;
// One on an admin's account too: only characters Jay made are free to take.
await sql`insert into "user" (id, name) values ('u-e2e-admin', 'E2E Admin') on conflict do nothing`;
await sql`insert into profiles (user_id, role) values ('u-e2e-admin', 'admin') on conflict (user_id) do update set role = 'admin'`;
const [{ id: adminsId }] = await sql`
  insert into characters (name, owner_id, ${list})
  select 'E2E Admins Own', 'u-e2e-admin', ${list} from characters where id = ${source.id} returning id`;
await sql`insert into character_classes (character_id, class, xp, active, base_hp_level, hp_max, hp_current)
          values (${adminsId}, 'fighting-man', 0, true, 1, 8, 8)`;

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
const row = async () => (await sql`select owner_id from characters where id = ${id}`)[0];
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

  // 1. On Jay's account, so free to take with no offer first: players see it on /party and its sheet.
  await pat.goto(`${BASE}/party`);
  assert.match(await pat.locator("main").textContent(), /Free to take: .*E2E Foundling/);
  await pat.getByRole("link", { name: "E2E Foundling" }).first().click();
  await take(pat).waitFor();
  assert.match(await pat.locator("header").first().textContent(), /Jay made this character/);
  await pat.goto(`${BASE}/party`);
  assert.doesNotMatch(await pat.locator("main").textContent(), /Free to take: [^.]*E2E Admins Own/);
  await pat.goto(`${BASE}/characters/${adminsId}`);
  assert.doesNotMatch(await pat.locator("header").first().textContent(), /Free to take/);
  assert.equal(await take(pat).count(), 0, "a character on an admin's account isn't free to take");
  await pat.goto(`${BASE}/characters/${id}`);
  await take(pat).waitFor();
  await shot(pat, "offers-player");

  // 2. Jay sees the chip but no Take button; he has Give.
  await jay.goto(`${BASE}/characters/${id}?tab=gm`);
  assert.match(await jay.locator("header").first().textContent(), /Free to take/);
  assert.equal(await take(jay).count(), 0);
  await shot(jay, "offers-gm");

  // 3. Pat takes it: Pat is its player, and Sam can't take it from Pat.
  await take(pat).click();
  await until(async () => (await row()).owner_id === "u-pat", "Pat taking it");
  await until(async () => /Player: Pat/.test(await pat.locator("header").first().textContent()), "the sheet showing Pat");
  assert.equal(await take(pat).count(), 0);
  assert.doesNotMatch(await pat.locator("header").first().textContent(), /Free to take/);
  await sam.goto(`${BASE}/characters/${id}`);
  assert.equal(await take(sam).count(), 0);

  // 4. Jay gives it to Sam.
  await jay.goto(`${BASE}/characters/${id}?tab=gm`);
  await jay.getByRole("combobox", { name: "Give to" }).selectOption({ label: "Sam" });
  await jay.getByRole("button", { name: "Give", exact: true }).click();
  await until(async () => (await row()).owner_id === "u-sam", "the gift to Sam");

  // 5. Back on Jay's account: Pat and Sam take it at once, and one of them has it.
  await sql`update characters set owner_id = 'u-jay' where id = ${id}`;
  await pat.goto(`${BASE}/characters/${id}`);
  await sam.goto(`${BASE}/characters/${id}`);
  await Promise.all([take(pat).click(), take(sam).click()]);
  await until(async () => (await row()).owner_id !== "u-jay", "one taker");
  await pat.waitForLoadState("networkidle");
  await sam.waitForLoadState("networkidle");
  const owner = (await row()).owner_id;
  assert.ok(owner === "u-pat" || owner === "u-sam");
  const loser = owner === "u-pat" ? sam : pat;
  await until(async () => /Only characters Jay made can be taken/.test(await loser.locator("body").textContent()), "the refusal");

  // 6. Every change is audited, the players' too.
  const log = await actions();
  assert.deepEqual(log.slice(0, 2), ["character.taken u-pat", "character.given u-jay"]);
  assert.equal(log.filter((a) => a.startsWith("character.taken")).length, 2);

  assert.deepEqual(errors, [], "no page errors");
  console.log("character offers ok");
} finally {
  await browser.close();
  await sql`update characters set deleted_at = now() where id in (${id}, ${adminsId})`;
  await sql.end();
}
