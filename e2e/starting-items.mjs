// Browser check for the starting magic item (Jay's rulings starting-magic-items
// and starting-magic-item-list; table decision starting-magic-item-opt-out).
// Not part of `npm test`.
//
// Runs against a local server with seeded sessions (see CLAUDE.md, "Local
// Postgres for browser testing"): `tok-pat` is a player. Never point this at
// production.
//
//   DATABASE_URL=postgres://...local... BASE_URL=http://localhost:3000 NO_HMR=1 \
//   PLAYWRIGHT=/path/to/node_modules/playwright node e2e/starting-items.mjs
//
// 1. Pat's fighting-man draft (made directly in the database): the scroll and
//    miscellaneous magic picks are shut until the DMG tables are in. Pat takes
//    a Long Sword +1, changes it to Chain Mail +1 (the sword comes off the gear
//    list), and the sheet shows the armor's +1 in armor class.
// 2. Pat opts out: no magic item, and the chain mail comes off too.
// 3. A thief can't take a shield or heavy armor, and the server refuses a
//    two-handed sword slipped into the form.
// 4. Once submitted, a change of pick goes in Jay's audit log.
// 5. A rolled pick is final: the picker is gone.
// 6. Real rolls on the DMG tables: cancelling the confirm changes nothing;
//    rolling logs one `magic-item` roll first, puts the item on, and locks it.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import postgres from "postgres";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT ?? "playwright");
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS ?? null;
const url = process.env.DATABASE_URL ?? "";
if (!/localhost|127\.0\.0\.1/.test(url)) throw new Error("DATABASE_URL must be a local database.");

const sql = postgres(url, { max: 1 });
await sql`update profiles set guides_seen = array_append(guides_seen, 'build') where user_id = 'u-pat' and not ('build' = any(guides_seen))`;

/** A draft with abilities, class and hit points done, made directly in the database. */
async function draft(name, cls, status = "draft") {
  const [c] = await sql`
    insert into characters (owner_id, name, race, alignment, status, str, int, wis, dex, con, cha)
    values ('u-pat', ${name}, 'human', 'neutral', ${status}, 13, 10, 10, 10, 12, 10) returning id`;
  await sql`insert into character_classes (character_id, class, xp, active, hp_max, hp_current) values (${c.id}, ${cls}, 5000, true, 6, 6)`;
  return c.id;
}
const state = async (id) => (await sql`select starting_item, starting_item_roll_id, starting_item_inventory_id from characters where id = ${id}`)[0];
const items = (id) => sql`select id, name, is_magic, magic_bonus, catalog_key, notes from inventory where character_id = ${id} order by name`;
async function until(what, check) {
  for (let i = 0; i < 50; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for: ${what}`);
}

const browser = await chromium.launch();
const as = async (token) => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await ctx.addCookies([{ name: "authjs.session-token", value: token, url: BASE }]);
  if (process.env.NO_HMR) {
    await ctx.routeWebSocket(/\/_next\/(webpack-)?hmr/, (ws) => {
      const server = ws.connectToServer();
      server.onMessage((m) => !/"(action|type)":"(building|turbopack-message)"/.test(String(m)) && ws.send(m));
      ws.onMessage((m) => server.send(m));
    });
  }
  return ctx.newPage();
};
const step6 = (page) => page.locator("section", { has: page.getByRole("heading", { name: "6 · Magic item", exact: true }) });

try {
  const pat = await as("tok-pat");
  const stamp = Date.now() % 100000;

  /* ---------- 1. Pick, then change the pick ---------- */
  const fighter = await draft(`E2E Fighter ${stamp}`, "fighting-man");
  await pat.goto(`${BASE}/characters/${fighter}/build`);
  const s = step6(pat);
  await s.waitFor();
  for (const label of ["A random scroll", "A roll on the miscellaneous magic table"]) {
    assert.ok(await s.getByRole("radio", { name: label }).isEnabled(), `${label} should be open`);
  }
  assert.ok(await s.getByRole("radio", { name: "A +1 shield" }).isEnabled());
  assert.ok(await s.getByRole("button", { name: "Pick one first" }).isDisabled());
  if (SHOTS) await s.screenshot({ path: `${SHOTS}/step6-empty.png` });

  await s.getByRole("radio", { name: "A +1 weapon" }).check({ force: true });
  await s.getByRole("combobox", { name: "Which weapon" }).selectOption("long-sword");
  await s.getByRole("button", { name: "Take Long Sword +1" }).click();
  await until("the sword is picked", async () => (await state(fighter)).starting_item === "weapon");
  let rows = await items(fighter);
  assert.deepEqual(rows.map((r) => [r.name, r.is_magic, r.magic_bonus, r.catalog_key]), [["Long Sword +1", true, 1, "long-sword"]]);
  assert.equal((await state(fighter)).starting_item_inventory_id, rows[0].id);
  await s.getByText("Your pick:").waitFor();
  assert.ok(await s.getByText("your pick now").isVisible());

  await s.getByRole("radio", { name: "+1 armor" }).check({ force: true });
  await s.getByRole("combobox", { name: "Which armor" }).selectOption("chain-mail");
  await s.getByRole("button", { name: "Take Chain Mail +1" }).click();
  await until("the armor replaces the sword", async () => (await state(fighter)).starting_item === "armor");
  rows = await items(fighter);
  assert.deepEqual(rows.map((r) => r.name), ["Chain Mail +1"]);
  // The form opens on the saved pick after the save, not on the first option.
  await step6(pat).getByText("Your pick: Chain Mail +1").waitFor();
  assert.ok(await step6(pat).getByRole("radio", { name: "+1 armor" }).isChecked());
  assert.equal(await step6(pat).getByRole("combobox", { name: "Which armor" }).inputValue(), "chain-mail");
  assert.ok(await step6(pat).getByRole("button", { name: "Saved" }).isDisabled());
  await step6(pat).getByRole("combobox", { name: "Which armor" }).selectOption("plate-mail");
  assert.ok(await step6(pat).getByRole("button", { name: "Take Plate Mail +1" }).isEnabled());
  await step6(pat).getByRole("combobox", { name: "Which armor" }).selectOption("chain-mail");
  if (SHOTS) await step6(pat).screenshot({ path: `${SHOTS}/step6-armor.png` });

  // The sheet: chain mail (AC 5) +1 makes 4, Dex 10 changes nothing (Jay's ruling magic-armor-ac).
  // The gear list is behind the sheet's "Gear and coins" tab; the Armor class tile above the tabs opens the working in a window.
  await pat.goto(`${BASE}/characters/${fighter}?tab=gear`);
  await pat.getByText("Starting item (Jay's ruling)").waitFor();
  await pat.getByRole("button", { name: /^Armor class/ }).click();
  const acPanel = pat.getByRole("dialog").locator("section", { has: pat.getByRole("heading", { name: /Armor class/i }) }).first();
  const acText = await acPanel.innerText();
  assert.match(acText, /\b4\b/, `armor class should show 4:\n${acText}`);

  /* ---------- 2. Opting out ---------- */
  await pat.goto(`${BASE}/characters/${fighter}/build`);
  await step6(pat).getByRole("radio", { name: "No magic item" }).check({ force: true });
  await step6(pat).getByRole("button", { name: "Take no magic item" }).click();
  await until("the opt-out is saved", async () => (await state(fighter)).starting_item === "none");
  assert.equal((await items(fighter)).length, 0);
  assert.equal((await state(fighter)).starting_item_inventory_id, null);
  await step6(pat).getByText("No magic item. You opted out.").waitFor();

  // A treasure map isn't magic and keeps an unknown weight, with Jay's note.
  await step6(pat).getByRole("radio", { name: "A treasure map" }).check({ force: true });
  await step6(pat).getByRole("button", { name: "Take the treasure map" }).click();
  await until("the map is picked", async () => (await state(fighter)).starting_item === "map");
  rows = await items(fighter);
  assert.deepEqual(rows.map((r) => [r.name, r.is_magic, r.notes]), [["Treasure map", false, "Jay draws the map and decides where it leads."]]);

  /* ---------- 3. A thief's limits ---------- */
  const thief = await draft(`E2E Thief ${stamp}`, "thief");
  await pat.goto(`${BASE}/characters/${thief}/build`);
  const t = step6(pat);
  assert.ok(await t.getByRole("radio", { name: "A +1 shield" }).isDisabled());
  assert.ok(await t.getByText("Thieves may not employ a shield (WW p. 9).").isVisible());
  await t.getByRole("radio", { name: "+1 armor" }).check({ force: true });
  const armorOptions = await t.getByRole("combobox", { name: "Which armor" }).locator("option").allTextContents();
  assert.deepEqual(armorOptions, ["Leather Armor +1"]);
  await t.getByRole("radio", { name: "A +1 weapon" }).check({ force: true });
  const weaponSelect = t.getByRole("combobox", { name: "Which weapon" });
  assert.ok(!(await weaponSelect.locator("option").allTextContents()).includes("Two-handed Sword +1"));
  // Slip a two-handed sword into the form: the server must refuse it.
  await weaponSelect.evaluate((el) => {
    const o = document.createElement("option");
    o.value = "two-handed-sword";
    o.textContent = "Two-handed Sword +1";
    el.append(o);
    el.value = "two-handed-sword";
  });
  await t.getByRole("button", { name: /^Take / }).click();
  await pat.waitForURL(/error=/);
  assert.match(decodeURIComponent(pat.url()), /can't use that weapon/);
  assert.equal((await state(thief)).starting_item, null);
  assert.equal((await items(thief)).length, 0);

  /* ---------- 4. Submitted: a change goes in the audit log ---------- */
  const sent = await draft(`E2E Sent ${stamp}`, "cleric", "submitted");
  await pat.goto(`${BASE}/characters/${sent}/build`);
  await step6(pat).getByRole("radio", { name: "A +1 weapon" }).check({ force: true });
  await step6(pat).getByRole("combobox", { name: "Which weapon" }).selectOption("mace");
  await step6(pat).getByRole("button", { name: "Take Mace +1" }).click();
  await until("the mace is picked", async () => (await state(sent)).starting_item === "weapon");
  const audit = await sql`select action, after from audit_log where character_id = ${sent} order by created_at desc limit 1`;
  assert.equal(audit[0].action, "character.edited");
  assert.equal(audit[0].after.step, "magic-item");

  /* ---------- 5. A rolled pick is final ---------- */
  const [roll] = await sql`
    insert into rolls (user_id, character_id, purpose, formula, dice, totals)
    values ('u-pat', ${sent}, 'magic-item', 'e2e stand-in roll', '[[42]]', '[42]') returning id`;
  await sql`update characters set starting_item = 'scroll', starting_item_roll_id = ${roll.id} where id = ${sent}`;
  await pat.goto(`${BASE}/characters/${sent}/build`);
  await step6(pat).waitFor();
  assert.equal(await step6(pat).getByRole("radio").count(), 0, "a rolled pick has no picker");
  await pat.goto(`${BASE}/rolls`);
  await pat.getByText("Starting magic item").first().waitFor();

  /* ---------- 6. Real rolls on the DMG tables ---------- */
  for (const [label, kind, title] of [
    ["A roll on the miscellaneous magic table", "misc-magic", "Miscellaneous magic, DMG pp. 121-124"],
    ["A random scroll", "scroll", "Scroll, DMG p. 121"],
  ]) {
    const who = await draft(`E2E Roll ${kind} ${stamp}`, "magic-user");
    await pat.goto(`${BASE}/characters/${who}/build`);
    await step6(pat).getByRole("radio", { name: label }).check({ force: true });
    // Cancel first: nothing is rolled.
    pat.once("dialog", (d) => d.dismiss());
    await step6(pat).getByRole("button", { name: "Roll it" }).click();
    await new Promise((r) => setTimeout(r, 1000));
    assert.equal((await state(who)).starting_item, null, "a cancelled roll changes nothing");
    assert.equal((await sql`select count(*)::int as n from rolls where character_id = ${who}`)[0].n, 0);
    // Then roll.
    pat.once("dialog", (d) => d.accept());
    await step6(pat).getByRole("button", { name: "Roll it" }).click();
    await until(`the ${kind} roll`, async () => (await state(who)).starting_item_roll_id !== null);
    const st = await state(who);
    assert.equal(st.starting_item, kind);
    const [logged] = await sql`select purpose, formula, dice from rolls where id = ${st.starting_item_roll_id}`;
    assert.equal(logged.purpose, "magic-item");
    assert.ok(logged.formula.startsWith(`${title}: `), logged.formula);
    const [got] = await sql`select name, is_magic, notes from inventory where id = ${st.starting_item_inventory_id}`;
    assert.ok(got && got.is_magic, "the rolled item is on the gear list, magic");
    await step6(pat).getByText(`Your pick: ${got.name}`).waitFor();
    assert.equal(await step6(pat).getByRole("radio").count(), 0, "a rolled pick is final");
    console.log(`  rolled ${kind}: ${got.name} | ${got.notes} | ${logged.formula}`);
    if (SHOTS) await step6(pat).screenshot({ path: `${SHOTS}/step6-${kind}.png` });
  }

  console.log("starting-items: all checks passed");
} finally {
  await browser.close();
  await sql.end();
}
