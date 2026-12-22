// Browser check for the Gear panel on the character sheet
// (src/app/(app)/characters/[id]/GearPanel.tsx): the list grouped into
// weapons, armor and gear with each group's units, the Add gear dialog that
// adds several price-list items at once, the other-item form, the quantity
// stepper, the Carried switch, remove (asking first for magic items and the spell focus), and
// Jay's Magic switch. Also opens the wizard's Choose gear dialog, which shares
// the price list. Not part of `npm test`.
//
// Runs against a local server with seeded sessions (see CLAUDE.md, "Local
// Postgres for browser testing"): `tok-pat` owns the test characters, `tok-jay`
// is the GM. Never point this at production.
//
//   DATABASE_URL=postgres://...local... BASE_URL=http://localhost:3000 NO_HMR=1 \
//   PLAYWRIGHT=/path/to/node_modules/playwright node e2e/gear-panel.mjs
//
// Uses a submitted or approved character owned by u-pat (GEAR names it; by
// default the one carrying most). Items it adds are taken off again at the end,
// and quantities put back. Screenshots go to SHOTS if set.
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
const [c] = process.env.GEAR
  ? await sql`select id, name from characters where name = ${process.env.GEAR} and owner_id = 'u-pat' and deleted_at is null`
  : await sql`select c.id, c.name from characters c left join inventory i on i.character_id = c.id
              where c.owner_id = 'u-pat' and c.deleted_at is null and c.status <> 'draft'
              group by c.id order by count(i.id) desc, c.name limit 1`;
assert.ok(c, "No submitted or approved character owned by u-pat");

// Price-list items the character doesn't carry yet (WW p. 17), so adding them is predictable.
const before = await sql`select id, quantity, is_magic, location, catalog_key, is_spell_focus from inventory where character_id = ${c.id}`;
const held = new Set(before.map((i) => i.catalog_key));
const CATALOG_NAMES = {
  "rope-silk": "Rope, silk (50 ft)",
  "grappling-hook": "Grappling Hook",
  mirror: "Mirror (small, silvered)",
  mace: "Mace",
  flail: "Flail",
  "war-hammer": "War Hammer",
};
const free = (keys) => keys.find((k) => !held.has(k));
const stackKey = free(["rope-silk", "grappling-hook", "mirror"]);
const newKey = free(["mace", "flail", "war-hammer"]);
assert.ok(stackKey && newKey, "the character carries every candidate item already");
const stackName = CATALOG_NAMES[stackKey];
const newName = CATALOG_NAMES[newKey];

// A plain stack to grow, and a spell focus (WW p. 7) unless the character has one.
const [stack] = await sql`
  insert into inventory (character_id, name, kind, quantity, enc_units, catalog_key, location)
  values (${c.id}, 'E2E Stack', 'Gear', 1, 1, ${stackKey}, 'carried') returning id`;
const hasFocus = before.some((i) => i.is_spell_focus);
if (!hasFocus) {
  await sql`insert into inventory (character_id, name, kind, quantity, enc_units, catalog_key, location, is_spell_focus)
            values (${c.id}, 'E2E Focus', 'Gear', 1, 0, null, 'carried', true)`;
}

const [{ n: rollsBefore }] = await sql`select count(*)::int as n from rolls`;
const [{ n: auditBefore }] = await sql`select count(*)::int as n from audit_log`;
const qtyOf = async (where) => (await where)[0]?.quantity ?? null;

const browser = await chromium.launch();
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
  await ctx.addCookies([{ name: "authjs.session-token", value: token, url: BASE }]);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  return page;
};
const errors = [];
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });
// The sheet keeps gear behind its "Gear and coins" tab (src/lib/sheet-tabs.ts); ?tab=gear opens the sheet on it.
const SHEET = `${BASE}/characters/${c.id}?tab=gear`;
const gearOf =(page) => page.locator("section").filter({ has: page.getByRole("heading", { name: /^Gear ·/ }) }).first();
/** Waits until a database check holds: server actions finish after the click returns. */
async function until(check, what) {
  for (let i = 0; i < 50; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(`timed out waiting for ${what}`);
}

/** The group headers' units add up to the Encumbrance panel's total (WW pp. 16, 18). */
async function groupsMatchEncumbrance(page) {
  const gear = gearOf(page);
  const headers = await gear.locator("h3").allTextContents();
  assert.ok(headers.length > 0, "the list is grouped");
  const sum = headers.reduce((n, h) => n + Number(h.match(/(\d+) units?$/)?.[1] ?? 0), 0);
  const enc = page.locator("section").filter({ has: page.getByRole("heading", { name: "Encumbrance" }) });
  const total = Number((await enc.locator(".font-mono.text-4xl").textContent()).match(/^\d+/)[0]);
  assert.equal(sum, total, `group units (${headers.join(", ")}) add up to the encumbrance total`);
  return headers;
}

try {
  const page = await as("tok-pat");
  // The player's answer to the next confirm, and what each confirm asked.
  let answer = true;
  const asked = [];
  page.on("dialog", (d) => {
    asked.push(d.message());
    return answer ? d.accept() : d.dismiss();
  });
  await page.goto(SHEET);
  const gear = gearOf(page);

  // 1. Read mode: groups with their units.
  const headers = await groupsMatchEncumbrance(page);
  assert.ok(headers.some((h) => h.startsWith("Gear")), "a Gear group");
  assert.equal(await gear.getByRole("button", { name: /^Remove/ }).count(), 0, "no edit controls until Edit gear");
  await shot(page, "gear-view");

  // 2. Add two price-list items at once: one grows the stack, one is new.
  await gear.getByRole("button", { name: "Edit gear" }).click();
  await gear.getByRole("button", { name: "Add from price list" }).click();
  const dialog = page.getByRole("dialog", { name: "Add gear" });
  await dialog.waitFor();
  assert.match(await dialog.textContent(), /Nothing ticked yet\./);
  assert.ok(await dialog.getByRole("button", { name: "Add", exact: true }).isDisabled(), "Add waits for a tick");
  await dialog.getByRole("searchbox", { name: "Find an item" }).fill(stackName.split(" ")[0]);
  await dialog.getByRole("checkbox", { name: stackName }).check();
  await dialog.getByRole("searchbox", { name: "Find an item" }).fill("");
  await dialog.getByRole("checkbox", { name: newName }).check();
  await dialog.getByRole("spinbutton", { name: `How many ${newName}` }).fill("2");
  assert.match(await dialog.textContent(), /2 items, \d+ units\. Then (at least )?\d+ units: /);
  assert.match(await dialog.textContent(), /Adding gear doesn't change your coins\./);
  await shot(page, "gear-dialog");
  await dialog.getByRole("button", { name: "Add 2 items" }).click();
  await dialog.waitFor({ state: "hidden" });
  await until(async () => (await qtyOf(sql`select quantity from inventory where id = ${stack.id}`)) === 2, "the stack to grow");
  assert.equal(await qtyOf(sql`select quantity from inventory where character_id = ${c.id} and catalog_key = ${newKey}`), 2);
  await gear.getByRole("spinbutton", { name: `How many ${newName}` }).waitFor();
  assert.equal(await gear.getByRole("spinbutton", { name: `How many ${newName}` }).inputValue(), "2");
  const weapons = gear.locator("section").filter({ has: page.getByRole("heading", { name: /^Weapons/ }) });
  assert.equal(await weapons.getByRole("spinbutton", { name: `How many ${newName}` }).count(), 1, "the new weapon sits under Weapons");

  // 3. All or none: a quantity past the limit refuses the whole add, and the dialog keeps the picks.
  await gear.getByRole("button", { name: "Add from price list" }).click();
  await dialog.waitFor();
  assert.match(await dialog.textContent(), /Nothing ticked yet\./, "the dialog opens empty again");
  await dialog.getByRole("checkbox", { name: newName }).check();
  await dialog.getByRole("checkbox", { name: stackName }).check();
  await dialog.getByRole("spinbutton", { name: `How many ${stackName}` }).fill("999");
  await dialog.getByRole("button", { name: "Add 2 items" }).click();
  await dialog.getByRole("alert").waitFor();
  assert.match(await dialog.getByRole("alert").textContent(), /That would make 1001 .*the most is 999/);
  assert.equal(await qtyOf(sql`select quantity from inventory where character_id = ${c.id} and catalog_key = ${newKey}`), 2, "nothing added");
  assert.ok(await dialog.getByRole("checkbox", { name: newName }).isChecked(), "picks stay after a problem");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await gear.getByRole("button", { name: "Add from price list" }).click();
  assert.equal(await dialog.getByRole("alert").count(), 0, "an old problem isn't shown again");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });

  // 4. The stepper and the typed quantity.
  await gear.getByRole("button", { name: `One more ${newName}` }).click();
  await until(async () => (await qtyOf(sql`select quantity from inventory where character_id = ${c.id} and catalog_key = ${newKey}`)) === 3, "one more");
  await gear.getByRole("button", { name: `One fewer ${newName}` }).click();
  await until(async () => (await qtyOf(sql`select quantity from inventory where character_id = ${c.id} and catalog_key = ${newKey}`)) === 2, "one fewer");
  const box = gear.getByRole("spinbutton", { name: `How many ${newName}` });
  await box.fill("5");
  await box.press("Enter");
  await until(async () => (await qtyOf(sql`select quantity from inventory where character_id = ${c.id} and catalog_key = ${newKey}`)) === 5, "typed 5");

  // 5. Something not on the list, weight unknown: the group says its total is a floor.
  await gear.getByRole("button", { name: "Add other item" }).click();
  await gear.getByRole("textbox", { name: "Item name" }).fill("E2E Jade idol");
  await gear.locator("form").filter({ hasText: "Something not on the price list" }).getByRole("button", { name: "Add" }).click();
  await gear.getByRole("button", { name: "Remove E2E Jade idol" }).waitFor();
  assert.equal(await gear.getByRole("textbox", { name: "Item name" }).inputValue(), "", "the form clears after adding");
  await gear.getByRole("button", { name: "Done" }).click();
  const idolRow = gear.locator("li").filter({ hasText: "E2E Jade idol" });
  assert.equal((await idolRow.locator(".font-mono").last().textContent()).trim(), "?");
  assert.ok((await gear.locator("h3").allTextContents()).some((h) => /^Gear.*at least \d+ units?$/.test(h)), "Gear shows at least N units");
  await groupsMatchEncumbrance(page);

  // 6. Remove: a plain item goes at once; the spell focus asks first, since its stored spells go with it.
  await gear.getByRole("button", { name: "Edit gear" }).click();
  await gear.getByRole("button", { name: "Remove E2E Jade idol" }).click();
  await gear.getByRole("button", { name: "Remove E2E Jade idol" }).waitFor({ state: "detached" });
  assert.deepEqual(asked, [], "a plain item is removed without asking");
  if (!hasFocus) {
    answer = false;
    await gear.getByRole("button", { name: "Remove E2E Focus" }).click();
    assert.match(asked.at(-1), /^Remove E2E Focus\? The spells stored in it are lost with it \(Jay's ruling\)\.$/);
    await page.waitForTimeout(300);
    assert.equal(await gear.getByRole("button", { name: "Remove E2E Focus" }).count(), 1, "kept when the player says no");
    answer = true;
    await gear.getByRole("button", { name: "Remove E2E Focus" }).click();
    await gear.getByRole("button", { name: "Remove E2E Focus" }).waitFor({ state: "detached" });
  }
  assert.equal(await gear.getByRole("switch", { name: /is magic$/ }).count(), 0, "players get no Magic switch");

  // 6b. The Carried switch, in read mode: setting the stack down moves it to "Not carried",
  // and only carried gear counts toward encumbrance (WW p. 16). Then it is carried again.
  await gear.getByRole("button", { name: "Done" }).click();
  const carried = gear.getByRole("switch", { name: "E2E Stack is carried" });
  assert.equal(await carried.getAttribute("aria-checked"), "true");
  await carried.click();
  await until(async () => (await sql`select location from inventory where id = ${stack.id}`)[0]?.location === "stashed", "stack set down");
  await gear.getByRole("switch", { name: "E2E Stack is carried", checked: false }).waitFor();
  const away = gear.locator("section").filter({ has: page.getByRole("heading", { name: /^Not carried/ }) });
  assert.match(await away.textContent(), /E2E Stack/, "the stack is listed under Not carried");
  await groupsMatchEncumbrance(page);
  await shot(page, "gear-not-carried");
  await gear.getByRole("switch", { name: "E2E Stack is carried" }).click();
  await until(async () => (await sql`select location from inventory where id = ${stack.id}`)[0]?.location === "carried", "stack carried");
  await gear.getByRole("switch", { name: "E2E Stack is carried", checked: true }).waitFor();
  await groupsMatchEncumbrance(page);
  const [{ n: auditPlayer }] = await sql`select count(*)::int as n from audit_log`;
  assert.equal(auditPlayer, auditBefore, "a player's own gear changes aren't audited");

  // 7. Jay marks the stack magic, then removes it after the warning. Both are audited.
  const jay = await as("tok-jay");
  const jayAsked = [];
  jay.on("dialog", (d) => (jayAsked.push(d.message()), d.accept()));
  await jay.goto(SHEET);
  const jgear = gearOf(jay);
  await jgear.getByRole("button", { name: "Edit gear" }).click();
  const magic = jgear.getByRole("switch", { name: "E2E Stack is magic" });
  assert.equal(await magic.getAttribute("aria-checked"), "false");
  await magic.click();
  await until(async () => (await sql`select is_magic from inventory where id = ${stack.id}`)[0]?.is_magic === true, "magic on");
  await jgear.getByRole("switch", { name: "E2E Stack is magic", checked: true }).waitFor();
  await shot(jay, "gear-edit-jay");
  await jgear.getByRole("button", { name: "Remove E2E Stack" }).click();
  await until(async () => (await sql`select id from inventory where id = ${stack.id}`).length === 0, "the stack removed");
  assert.match(jayAsked[0], /^Remove E2E Stack\? Only Jay can add a magic item back\.$/);
  const jayAudit = await sql`select action from audit_log where character_id = ${c.id} order by created_at desc limit 2`;
  assert.deepEqual(jayAudit.map((a) => a.action).sort(), ["gear.magic", "gear.removed"]);

  // 8. On a phone each edit row fits the width and the dialog fills the screen.
  const phone = await as("tok-pat", { width: 390, height: 844 });
  await phone.goto(SHEET);
  const pgear = gearOf(phone);
  await pgear.getByRole("button", { name: "Edit gear" }).click();
  const wide = await pgear.evaluate((el) => [...el.querySelectorAll("li")].filter((n) => n.scrollWidth > n.clientWidth + 1).length);
  assert.equal(wide, 0, "no gear row scrolls sideways at 390px");
  await shot(phone, "gear-edit-phone");
  await pgear.getByRole("button", { name: "Add from price list" }).click();
  const pdialog = phone.getByRole("dialog", { name: "Add gear" });
  await pdialog.waitFor();
  const dbox = await pdialog.boundingBox();
  assert.ok(dbox.x >= 0 && dbox.x + dbox.width <= 390, "the dialog fits a 390px screen");
  await shot(phone, "gear-dialog-phone");

  // 9. The wizard's Choose gear dialog uses the same price list. Jay may open the wizard on any character.
  const [built] = await sql`select c.id from characters c join character_classes k on k.character_id = c.id and k.active
                            where c.owner_id = 'u-pat' and c.deleted_at is null and c.source <> 'sheet-import'
                            order by c.status = 'draft' desc, c.name limit 1`;
  assert.ok(built, "a character made in the app, with a class");
  await jay.goto(`${BASE}/characters/${built.id}/build`);
  await jay.getByRole("button", { name: "Choose gear" }).click();
  const kit = jay.getByRole("dialog", { name: "Choose gear" });
  await kit.waitFor();
  await kit.getByRole("searchbox", { name: "Find an item" }).fill("lantern");
  assert.equal(await kit.getByRole("checkbox").count(), 1, "the search narrows the list");
  const lantern = kit.getByRole("checkbox", { name: "Lantern, hooded" });
  const was = await lantern.isChecked();
  const totals = async () => (await kit.textContent()).match(/(\d+) items? · (\d+) units/).slice(1).map(Number);
  const [n0, u0] = await totals();
  await lantern.setChecked(!was);
  assert.deepEqual(await totals(), was ? [n0 - 1, u0 - 1] : [n0 + 1, u0 + 1], "ticking the lantern (1 unit, WW p. 18) moves the totals");
  await kit.getByRole("button", { name: "Cancel" }).click();
  await kit.waitFor({ state: "hidden" });

  const [{ n: rollsAfter }] = await sql`select count(*)::int as n from rolls`;
  assert.equal(rollsAfter, rollsBefore, "gear editing rolls nothing");
  assert.deepEqual(errors, [], "no page errors");
  console.log(`gear panel ok (${c.name})`);
} finally {
  await browser.close();
  const keep = before.map((i) => i.id);
  await sql`delete from inventory where character_id = ${c.id} and id <> all(${keep})`;
  for (const i of before) await sql`update inventory set quantity = ${i.quantity}, is_magic = ${i.is_magic}, location = ${i.location} where id = ${i.id}`;
  await sql.end();
}
