// Browser check for spellbooks and prayer scrolls (src/lib/rules/spell-books.ts,
// WW p. 25, Jay's ruling spell-book-costs): the Spells tab says what is still to
// buy, Pay takes the gold and puts the book in the gear (a spellbook weighs
// 1 unit, a prayer scroll nothing), too little gold is refused, Jay can add one
// without payment, every purchase is audited, and the level-up box names the
// book. Not part of `npm test`.
//
// Runs against a local server with seeded sessions (see CLAUDE.md, "Local
// Postgres for browser testing"): `tok-pat` owns the test characters, `tok-jay`
// is the GM. Never point this at production.
//
//   DATABASE_URL=postgres://...local... BASE_URL=http://localhost:3000 NO_HMR=1 \
//   PLAYWRIGHT=/path/to/node_modules/playwright node e2e/spell-books.mjs
//
// Copies an approved character owned by u-pat into a human magic-user and a
// human cleric for the run, and soft-deletes them at the end (audit rows
// reference them). Screenshots go to SHOTS if set.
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
  await sql`select column_name from information_schema.columns where table_name = 'characters' and column_name not in ('id', 'name', 'race', 'wis', 'coins_gp', 'master_id', 'starting_item_inventory_id', 'starting_item_roll_id')`
).map((r) => r.column_name);

/** A copy of the source character as a human of this class, with its XP and gold. */
async function copy(name, cls, xp, gp) {
  const list = sql(columns);
  const [{ id }] = await sql`
    insert into characters (name, race, wis, coins_gp, ${list})
    select ${name}, 'human', 10, ${gp}, ${list} from characters where id = ${source.id} returning id`;
  await sql`insert into character_classes (character_id, class, xp, active, base_hp_level, hp_max, hp_current)
            values (${id}, ${cls}, ${xp}, true, 1, 8, 8)`;
  return id;
}
// A 5th-level magic-user (20,000 XP, WW p. 7) owes the 2nd and 3rd level books.
const mage = await copy("E2E Mage", "magic-user", 20000, 9000);
// A 2nd-level cleric (1,500 XP, WW p. 8) owes the complete 1st-level prayer scroll.
const priest = await copy("E2E Priest", "cleric", 1500, 100);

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
const panel = (page, title) => page.locator("section").filter({ has: page.getByRole("heading", { name: title, exact: true }) }).first();
const books = async (id) => sql`select name, enc_units, spell_book_level from inventory where character_id = ${id} and spell_book_level is not null order by spell_book_level`;
const gold = async (id) => (await sql`select coins_gp from characters where id = ${id}`)[0].coins_gp;
const audits = async (id) => (await sql`select after from audit_log where character_id = ${id} and action = 'character.spell_book_bought' order by created_at`);
async function until(check, what) {
  for (let i = 0; i < 80; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(`timed out waiting for ${what}`);
}

try {
  const page = await as("tok-pat");

  // 1. The magic-user: the tab says two books to buy, and the card lists them first.
  await page.goto(`${BASE}/characters/${mage}?tab=spells`);
  assert.match(await page.getByRole("tab", { name: /Spells/ }).first().textContent(), /2 books to buy/);
  const card = panel(page, "Spellbooks");
  await card.waitFor();
  const text = await card.textContent();
  assert.match(text, /2 books are still to buy: 12,000 gp/);
  assert.match(text, /Spellbook \(1st level spells\)Comes with the class/);
  assert.match(text, /Spellbook \(2nd level spells\) 4,000 gp/);
  assert.match(text, /Spellbook \(3rd level spells\) 8,000 gp/);
  assert.match(text, /Each spellbook weighs 1 unit/);
  assert.match(text, /next, for 4th level spells, comes at 7th level and costs 16,000 gp/);
  assert.equal(await card.getByRole("button", { name: "Add without payment" }).count(), 0, "players can't add one free");
  await shot(page, "spell-books-owed");

  // 2. Pay for the 3rd-level book: asks first, then takes 8,000 of the 9,000 gp.
  await card.getByRole("button", { name: "Pay 8,000 gp" }).click();
  assert.match(await card.textContent(), /Take 8,000 gp from the gold\?/);
  await card.getByRole("button", { name: "Pay", exact: true }).click();
  await until(async () => (await books(mage)).length === 1, "the 3rd-level book bought");
  assert.deepEqual((await books(mage)).map((b) => [b.name, b.enc_units, b.spell_book_level]), [["Spellbook (3rd level spells)", 1, 3]]);
  assert.equal(await gold(mage), 1000);
  await page.getByText("1 book to buy").or(page.getByText("book to buy")).first().waitFor();
  assert.match(await card.textContent(), /The spellbook \(2nd level spells\) is still to buy: 4,000 gp/);
  assert.match(await card.textContent(), /In the gear/);

  // 3. Too little gold for the 2nd-level book.
  await card.getByRole("button", { name: "Pay 4,000 gp" }).click();
  await card.getByRole("button", { name: "Pay", exact: true }).click();
  await card.getByRole("alert").waitFor();
  assert.match(await card.getByRole("alert").textContent(), /costs 4,000 gp and the character has 1,000 gp/);
  assert.equal((await books(mage)).length, 1);
  assert.equal(await gold(mage), 1000);

  // 4. The book is in the gear, weighing 1 unit.
  await page.goto(`${BASE}/characters/${mage}?tab=gear`);
  const gearRow = page.locator("#sheet-panel-gear li").filter({ hasText: "Spellbook (3rd level spells)" }).first();
  await gearRow.waitFor();
  await shot(page, "spell-books-gear");

  // 5. The cleric: the complete 1st-level scroll at 2nd level, and the level-up box names it.
  await page.goto(`${BASE}/characters/${priest}?tab=levels`);
  assert.match(await page.locator("main").textContent(), /Prayer scroll \(1st level spells\): 2,000 gp\./);
  await page.goto(`${BASE}/characters/${priest}?tab=spells`);
  assert.match(await page.getByRole("tab", { name: /Spells/ }).first().textContent(), /scroll to buy/);
  const scrolls = panel(page, "Prayer scrolls");
  assert.match(await scrolls.textContent(), /offering of the listed amount to their church or temple/);
  assert.match(await scrolls.textContent(), /Prayer scrolls weigh nothing/);
  await shot(page, "spell-books-cleric");

  // 6. Jay adds the scroll without payment (an offering made in treasure): no gold taken, weighs nothing.
  const jay = await as("tok-jay");
  await jay.goto(`${BASE}/characters/${priest}?tab=spells`);
  await panel(jay, "Prayer scrolls").getByRole("button", { name: "Add without payment" }).click();
  await until(async () => (await books(priest)).length === 1, "the scroll added");
  assert.deepEqual((await books(priest)).map((b) => [b.name, b.enc_units]), [["Prayer scroll (1st level spells)", 0]]);
  assert.equal(await gold(priest), 100);
  await jay.getByRole("tab", { name: /Spells/ }).first().waitFor();
  await until(async () => !/to buy/.test(await jay.getByRole("tab", { name: /Spells/ }).first().textContent()), "the tab note gone");

  // 7. Both are audited, the player's purchase too.
  assert.deepEqual((await audits(mage)).map((a) => [a.after.costGp, a.after.free]), [[8000, false]]);
  assert.deepEqual((await audits(priest)).map((a) => [a.after.costGp, a.after.free]), [[0, true]]);

  assert.deepEqual(errors, [], "no page errors");
  console.log("spell books ok");
} finally {
  await browser.close();
  await sql`update characters set deleted_at = now() where id in (${mage}, ${priest})`;
  await sql.end();
}
