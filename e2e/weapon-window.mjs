// Browser check for the weapon window (src/app/(app)/characters/[id]/WeaponWindow.tsx):
// tapping a carried weapon's name, in the weapon table or the gear list, opens
// its to hit and damage with every part and its page. Not part of `npm test`.
//
// Runs against a local server with seeded sessions (see CLAUDE.md, "Local
// Postgres for browser testing"): `tok-pat` owns the test characters. Never
// point this at production.
//
//   DATABASE_URL=postgres://...local... BASE_URL=http://localhost:3000 NO_HMR=1 \
//   PLAYWRIGHT=/path/to/node_modules/playwright node e2e/weapon-window.mjs
//
// Needs a halfling thief and a character playing a fighting-man, both owned by
// u-pat (HALFLING and FIGHTER name them; by default the first found). It adds
// three weapons named "E2E ..." and takes them off again at the end. Screenshots
// go to SHOTS if set.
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
async function pick(envName, where) {
  const name = process.env[envName];
  const [c] = name
    ? await sql`select id, name from characters where name = ${name} and owner_id = 'u-pat' and deleted_at is null`
    : await sql`select c.id, c.name from characters c join character_classes k on k.character_id = c.id and k.active
                where c.owner_id = 'u-pat' and c.deleted_at is null and c.status <> 'draft' and ${where(sql)}
                order by c.name limit 1`;
  assert.ok(c, `No ${envName.toLowerCase()} owned by u-pat`);
  return c;
}
const halfling = await pick("HALFLING", (s) => s`c.race = 'halfling' and k.class = 'thief'`);
const fighter = await pick("FIGHTER", (s) => s`k.class = 'fighting-man'`);
const [{ n: rollsBefore }] = await sql`select count(*)::int as n from rolls`;
const [{ n: auditBefore }] = await sql`select count(*)::int as n from audit_log`;

const add = (characterId, name, key, bonus) => sql`
  insert into inventory (id, character_id, name, kind, quantity, enc_units, is_magic, magic_bonus, location, catalog_key)
  values (gen_random_uuid(), ${characterId}, ${name}, 'Weapon', 1, 1, ${bonus > 0}, ${bonus || null}, 'carried', ${key})`;
await add(halfling.id, "E2E Dagger +1", "dagger", 1);
await add(fighter.id, "E2E Long Sword +1", "long-sword", 1);
await add(fighter.id, "E2E Long Bow", "long-bow", 0);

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
  return ctx.newPage();
};
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

/** The parts listed under a figure ("To hit" or "Damage") in one use's section, and the total. */
async function figure(dialog, use, title) {
  const box = dialog.getByRole("region", { name: use }).locator("div.rounded-xl").filter({ hasText: title });
  const total = (await box.locator("span.font-mono.text-2xl").textContent()).trim();
  const parts = await box.locator("dt").evaluateAll((dts) =>
    dts.map((dt) => ({ label: dt.childNodes[0].textContent.trim(), source: dt.querySelector("span").textContent, value: dt.nextElementSibling.textContent })),
  );
  return { total, parts };
}
/** The window opens from a table cell with nowrap: its text must still wrap. */
async function noSideScroll(dialog) {
  const wide = await dialog.evaluate((el) => [...el.querySelectorAll("*")].filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.tagName));
  assert.deepEqual(wide, [], "nothing in the window scrolls sideways");
}
const mod = (s) => (s === "-" ? 0 : Number(s.replace("−", "-")));
const fmt = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

try {
  const page = await as("tok-pat");

  // 1. The halfling thief's magic dagger, from the weapon table's thrown row.
  await page.goto(`${BASE}/characters/${halfling.id}`);
  const table = page.locator("table").filter({ hasText: "Short" }).first();
  const daggerButtons = table.getByRole("button", { name: "E2E Dagger +1" });
  assert.equal(await daggerButtons.count(), 2, "the dagger has a melee and a thrown row, each with its name");
  await daggerButtons.nth(1).click();
  const dialog = page.getByRole("dialog", { name: "E2E Dagger +1" });
  await dialog.waitFor();
  assert.match(await dialog.textContent(), /Small weapon · WW p. 21/);
  await noSideScroll(dialog);

  const meleeHit = await figure(dialog, "Melee", "To hit");
  assert.equal(meleeHit.parts[0].source, "WW p. 5");
  assert.match(meleeHit.parts[0].label, /^Strength \d+$/);
  assert.deepEqual(meleeHit.parts[1], { label: "Magic +1", source: "Monsters & Treasure p. 31", value: "+1" });
  assert.equal(meleeHit.total, fmt(meleeHit.parts.reduce((n, p) => n + mod(p.value), 0)), "melee to hit is the sum of its parts");

  const thrownHit = await figure(dialog, "Thrown", "To hit");
  assert.match(thrownHit.parts[0].label, /^Dexterity \d+$/);
  assert.deepEqual(thrownHit.parts[1], { label: "Halfling, hurled weapon", source: "WW p. 10", value: "+1" });
  assert.equal(thrownHit.total, fmt(thrownHit.parts.reduce((n, p) => n + mod(p.value), 0)));

  const thrownDamage = await figure(dialog, "Thrown", "Damage");
  assert.deepEqual(
    thrownDamage.parts.map((p) => [p.label, p.value]),
    [["Die", "1d6"], ["Small weapon", "−1"], ["Magic +1", "+1"]],
    "thrown damage leaves Strength out (WW p. 5)",
  );
  assert.equal(thrownDamage.total, "1d6");

  const bands = await dialog.getByRole("region", { name: "Thrown" }).locator("tbody tr").allTextContents();
  const t = mod(thrownHit.total);
  assert.deepEqual(bands, [`Short1-10${fmt(t)}`, `Medium11-20${fmt(t - 1)}`, `Long21-30${fmt(t - 2)}`]);
  assert.match(await dialog.textContent(), /Thief: attacking unnoticed from behind gives \+4 to hit/);
  assert.match(await dialog.textContent(), /Fighting with two weapons does 1d6\+1/);
  await shot(page, "weapon-window-dagger");

  await dialog.getByRole("button", { name: "Close" }).click();
  await dialog.waitFor({ state: "hidden" });

  // 2. The same window from the gear list, behind the sheet's "Gear and coins" tab; Escape closes it.
  await page.getByRole("tab", { name: "Gear and coins" }).click();
  const gear =page.locator("section").filter({ has: page.getByRole("heading", { name: /^Gear/ }) });
  await gear.getByRole("button", { name: "E2E Dagger +1" }).click();
  await dialog.waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });

  // 3. A fighting-man's magic sword and bow.
  await page.goto(`${BASE}/characters/${fighter.id}`);
  await page.locator("table").filter({ hasText: "Short" }).first().getByRole("button", { name: "E2E Long Sword +1" }).click();
  const sword = page.getByRole("dialog", { name: "E2E Long Sword +1" });
  await sword.waitFor();
  const swordHit = await figure(sword, "Melee", "To hit");
  assert.deepEqual(swordHit.parts[1], { label: "Magic +1", source: "Monsters & Treasure p. 30", value: "+1" });
  const swordDamage = await figure(sword, "Melee", "Damage");
  assert.ok(!swordDamage.parts.some((p) => p.label.startsWith("Magic")), "a magic sword adds to hit only (M&T p. 30)");
  assert.match(await sword.textContent(), /Fighting-man: a hit with a natural, unadjusted 20 does double damage \(WW p\. 7\)/);
  assert.equal(await sword.getByRole("region", { name: "Thrown" }).count(), 0);
  // A tap on the backdrop closes the window.
  await page.mouse.click(5, 5);
  await sword.waitFor({ state: "hidden" });

  await page.locator("table").filter({ hasText: "Short" }).first().getByRole("button", { name: "E2E Long Bow" }).click();
  const bow = page.getByRole("dialog", { name: "E2E Long Bow" });
  await bow.waitFor();
  assert.match(await bow.textContent(), /Missile weapon · WW p. 21/);
  await noSideScroll(bow);
  const bowDamage = await figure(bow, "Missile", "Damage");
  assert.deepEqual(bowDamage.parts.map((p) => p.label), ["Die", "Arrow, a normal weapon"]);
  assert.ok(!(await bow.textContent()).includes("Fighting with two weapons"), "no two-weapon note for a bow");
  await shot(page, "weapon-window-bow");
  await page.keyboard.press("Escape");

  // 4. On a phone the window fits the screen.
  const phone = await as("tok-pat", { width: 390, height: 844 });
  await phone.goto(`${BASE}/characters/${halfling.id}?tab=gear`);
  await phone.locator("section").filter({ has: phone.getByRole("heading", { name: /^Gear/ }) }).getByRole("button", { name: "E2E Dagger +1" }).click();
  const small = phone.getByRole("dialog", { name: "E2E Dagger +1" });
  await small.waitFor();
  await noSideScroll(small);
  const box = await small.boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 390, "the window fits a 390px screen");
  await shot(phone, "weapon-window-phone");

  // Looking at a weapon rolls nothing and changes nothing.
  const [{ n: rollsAfter }] = await sql`select count(*)::int as n from rolls`;
  const [{ n: auditAfter }] = await sql`select count(*)::int as n from audit_log`;
  assert.equal(rollsAfter, rollsBefore);
  assert.equal(auditAfter, auditBefore);
  console.log(`weapon window ok (${halfling.name}, ${fighter.name})`);
} finally {
  await browser.close();
  await sql`delete from inventory where name like 'E2E %' and character_id in (${halfling.id}, ${fighter.id})`;
  await sql.end();
}
