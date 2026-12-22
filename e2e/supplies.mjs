// Browser check for supplies (src/lib/rules/supplies.ts): items used up in play,
// counted by the piece from the WW p. 17 packs. Checks the Supplies group and
// the Use window in the gear list (use, put back, set what's left, the last one
// removing the item after asking), the Supplies card, the stepper counting
// pieces in Edit gear, the Used up switch and checkbox for items off the price
// list, Shoot on the weapon table, the food line on /party, and that Jay's use
// is audited while the player's isn't. Not part of `npm test`.
//
// Runs against a local server with seeded sessions (see CLAUDE.md, "Local
// Postgres for browser testing"): `tok-pat` owns the test characters, `tok-jay`
// is the GM. Never point this at production.
//
//   DATABASE_URL=postgres://...local... BASE_URL=http://localhost:3000 NO_HMR=1 \
//   PLAYWRIGHT=/path/to/node_modules/playwright node e2e/supplies.mjs
//
// Uses an approved character owned by u-pat with a class (SUPPLIES names it).
// The rows it adds are taken off again at the end. Screenshots go to SHOTS if set.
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
const [c] = process.env.SUPPLIES
  ? await sql`select id, name from characters where name = ${process.env.SUPPLIES} and owner_id = 'u-pat' and deleted_at is null`
  : await sql`select c.id, c.name from characters c join character_classes k on k.character_id = c.id and k.active
              where c.owner_id = 'u-pat' and c.deleted_at is null and c.status = 'approved' order by c.name limit 1`;
assert.ok(c, "No approved character with a class owned by u-pat");

const before = await sql`select id from inventory where character_id = ${c.id}`;
const keep = before.map((i) => i.id);
// Food already carried, so the totals can be checked (WW p. 17: 7 days a pack).
const [{ days: foodBefore }] = await sql`
  select coalesce(sum(quantity * 7 - used), 0)::int as days from inventory
  where character_id = ${c.id} and location = 'carried' and catalog_key in ('rations-standard', 'rations-iron')`;

const add = async (name, kind, key, quantity, used, enc, consumable = false) =>
  (
    await sql`insert into inventory (character_id, name, kind, quantity, used, enc_units, catalog_key, location, consumable)
              values (${c.id}, ${name}, ${kind}, ${quantity}, ${used}, ${enc}, ${key}, 'carried', ${consumable}) returning id`
  )[0].id;
// 18 days of standard rations (3 packs, one opened), 4 torches, a short bow with 40 arrows, and incense off the list.
const rations = await add("E2E Rations", "Gear", "rations-standard", 3, 3, 3);
const torches = await add("E2E Torches", "Gear", "torches", 1, 2, 1);
await add("E2E Bow", "Weapon", "short-bow", 1, 0, 2);
const arrows = await add("E2E Arrows", "Weapon", "arrows-score", 2, 0, 1);
const incense = await add("E2E Incense", "Gear", null, 3, 0, 0);

const row = async (id) => (await sql`select quantity, used, consumable from inventory where id = ${id}`)[0] ?? null;
const audits = async (action) => (await sql`select count(*)::int as n from audit_log where character_id = ${c.id} and action = ${action}`)[0].n;
const [{ n: rollsBefore }] = await sql`select count(*)::int as n from rolls`;
const usedAuditsBefore = await audits("gear.used");

const browser = await chromium.launch();
const errors = [];
const as = async (token, viewport) => {
  const ctx = await browser.newContext(viewport ? { viewport } : {});
  // Against `next dev`, headless pages can reload in a loop: each HMR connection
  // gets a rebuild message. NO_HMR=1 keeps the socket but drops those messages.
  if (process.env.NO_HMR) {
    await ctx.routeWebSocket(/\/_next\/(webpack-)?hmr/, (ws) => {
      const server = ws.connectToServer();
      server.onMessage((m) => !/"(action|type)":"(building|turbopack-message)"/.test(String(m)) && ws.send(m));
      ws.onMessage((m) => server.send(m));
    });
  }
  // The dev badge sits over the phone tab bar and swallows clicks.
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
const SHEET = `${BASE}/characters/${c.id}`;
const panel = (page, title) => page.locator("section").filter({ has: page.getByRole("heading", { name: title }) }).first();
const gearOf = (page) => panel(page, /^Gear ·/);
async function until(check, what) {
  for (let i = 0; i < 50; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(`timed out waiting for ${what}`);
}

try {
  const page = await as("tok-pat");
  let answer = true;
  const asked = [];
  page.on("dialog", (d) => {
    asked.push(d.message());
    return answer ? d.accept() : d.dismiss();
  });
  await page.goto(`${SHEET}?tab=gear`);
  const gear = gearOf(page);

  // 1. The Supplies group and card.
  const group = gear.locator("section").filter({ has: page.getByRole("heading", { name: /^Supplies/ }) });
  assert.match(await group.textContent(), /E2E Rations18 days left · 3 packs, one opened/);
  assert.match(await group.textContent(), /E2E Torches4 torches left · 1 half dozen, opened/);
  const card = panel(page, "Supplies");
  assert.match(await card.textContent(), new RegExp(`Food${foodBefore + 18} days`));
  assert.match(await card.textContent(), /40 arrows/);
  assert.match(await gear.locator("li").filter({ hasText: "E2E Arrows" }).textContent(), /40 arrows left · 2 scores/, "ammo stays with the weapons");
  await shot(page, "supplies-gear");

  // 2. Use a day, then put two back.
  await gear.getByRole("button", { name: "Use E2E Rations" }).click();
  let dialog = page.getByRole("dialog", { name: "E2E Rations" });
  await dialog.waitFor();
  assert.match(await dialog.textContent(), /pending ruling, WW p\. 16/);
  await shot(page, "supplies-use-window");
  await dialog.getByRole("button", { name: "Use 1 day" }).click();
  await until(async () => (await row(rations)).used === 4, "a day eaten");
  await dialog.waitFor({ state: "hidden" });
  assert.match(await group.textContent(), /17 days left/);

  await gear.getByRole("button", { name: "Use E2E Rations" }).click();
  dialog = page.getByRole("dialog", { name: "E2E Rations" });
  await dialog.getByRole("button", { name: "One more" }).click();
  await dialog.getByRole("button", { name: "Got 2 days back" }).click();
  await until(async () => (await row(rations)).used === 2, "two days back");
  await dialog.waitFor({ state: "hidden" });

  // 3. Set what's left: 7 days is one full pack.
  await gear.getByRole("button", { name: "Use E2E Rations" }).click();
  dialog = page.getByRole("dialog", { name: "E2E Rations" });
  await dialog.getByLabel("Or set what's left").fill("7");
  await dialog.getByRole("button", { name: "Save" }).click();
  await until(async () => {
    const r = await row(rations);
    return r.quantity === 1 && r.used === 0;
  }, "7 days left");
  await dialog.waitFor({ state: "hidden" });

  // 4. Using more than is left can't be pressed; using the last ones asks, then removes the item.
  await gear.getByRole("button", { name: "Use E2E Torches" }).click();
  dialog = page.getByRole("dialog", { name: "E2E Torches" });
  await dialog.getByLabel("How many").fill("5");
  assert.ok(await dialog.getByRole("button", { name: "Use 5 torches" }).isDisabled(), "can't use more than is left");
  await dialog.getByLabel("How many").fill("4");
  answer = false;
  await dialog.getByRole("button", { name: "Use 4 torches" }).click();
  assert.match(asked.at(-1), /That's the last of E2E Torches\. It comes off your gear\./);
  assert.equal((await row(torches)).used, 2, "nothing used when the player says no");
  answer = true;
  await dialog.getByRole("button", { name: "Use 4 torches" }).click();
  await until(async () => (await row(torches)) === null, "the torches gone");
  await dialog.waitFor({ state: "hidden" });

  // 5. Shoot from the weapon table on the Play tab.
  await page.goto(`${SHEET}?tab=play`);
  const weapons = panel(page, "Weapons");
  assert.match(await weapons.textContent(), /40 arrows left/);
  await shot(page, "supplies-weapons");
  await weapons.getByRole("button", { name: "Shoot E2E Arrows" }).click();
  dialog = page.getByRole("dialog", { name: "E2E Arrows" });
  await dialog.getByRole("button", { name: "Shoot 1 arrow" }).click();
  await until(async () => (await row(arrows)).used === 1, "an arrow shot");
  await dialog.waitFor({ state: "hidden" });
  assert.match(await weapons.textContent(), /39 arrows left/);

  // 6. Edit gear: the stepper counts arrows, not scores.
  await page.goto(`${SHEET}?tab=gear`);
  await gear.getByRole("button", { name: "Edit gear" }).click();
  assert.equal(await gear.getByRole("spinbutton", { name: "How many E2E Arrows" }).inputValue(), "39");
  await gear.getByRole("button", { name: "One more E2E Arrows" }).click();
  await until(async () => {
    const r = await row(arrows);
    return r.quantity === 2 && r.used === 0;
  }, "the arrow picked up");

  // 7. An item off the price list: the Used up switch, and the checkbox when adding one.
  await gear.getByRole("switch", { name: "E2E Incense is used up in play" }).click();
  await until(async () => (await row(incense)).consumable === true, "incense used up");
  await gear.getByRole("button", { name: "Add other item" }).click();
  await gear.getByLabel("Item name").fill("E2E Chalk dust");
  await gear.getByLabel("Used up in play (gives it a Use button)").check();
  await gear.getByRole("button", { name: "Add", exact: true }).click();
  await until(async () => (await sql`select consumable from inventory where character_id = ${c.id} and name = 'E2E Chalk dust'`)[0]?.consumable === true, "chalk dust added used up");
  await gear.getByRole("button", { name: "Done" }).click();
  await gear.getByRole("button", { name: "Use E2E Incense" }).waitFor();
  assert.match(await gear.locator("li").filter({ hasText: "E2E Incense" }).textContent(), /3 left/);

  assert.equal(await audits("gear.used"), usedAuditsBefore, "a player's own use isn't audited");

  // 8. The phone: the Use button fits beside the Carried switch.
  const phone = await as("tok-pat", { width: 390, height: 844 });
  await phone.goto(`${SHEET}?tab=gear`);
  await gearOf(phone).getByRole("button", { name: "Use E2E Rations" }).waitFor();
  await shot(phone, "supplies-phone");

  // 9. Jay: food on the party page, and his use is audited.
  const jay = await as("tok-jay");
  await jay.goto(`${BASE}/party`);
  const cardOf = jay.locator("div.rounded-2xl").filter({ has: jay.getByRole("link", { name: c.name, exact: true }) }).first();
  const days = foodBefore + 7;
  assert.match(await cardOf.textContent(), new RegExp(`Food${days} days`));
  await shot(jay, "supplies-party");
  await jay.goto(`${SHEET}?tab=gear`);
  await gearOf(jay).getByRole("button", { name: "Use E2E Rations" }).click();
  await jay.getByRole("dialog", { name: "E2E Rations" }).getByRole("button", { name: "Use 1 day" }).click();
  await until(async () => (await row(rations)).used === 1, "Jay eats a day");
  await until(async () => (await audits("gear.used")) === usedAuditsBefore + 1, "Jay's use audited");

  const [{ n: rollsAfter }] = await sql`select count(*)::int as n from rolls`;
  assert.equal(rollsAfter, rollsBefore, "using supplies rolls nothing");
  assert.deepEqual(errors, [], "no page errors");
  console.log(`supplies ok (${c.name})`);
} finally {
  await browser.close();
  await sql`delete from inventory where character_id = ${c.id} and id <> all(${keep})`;
  await sql.end();
}
