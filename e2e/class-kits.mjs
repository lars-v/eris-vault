// Browser check for Jay's class kits in step 5 of the build wizard
// (src/lib/rules/class-kits.ts; pending class-kit-lines). Not part of `npm test`.
//
// Runs against a local server with seeded sessions (see CLAUDE.md, "Local
// Postgres for browser testing"): `tok-pat` is a player, `tok-jay` the GM.
// Never point this at production. It makes its own test characters.
//
//   DATABASE_URL=postgres://...local... BASE_URL=http://localhost:3000 NO_HMR=1 \
//   PLAYWRIGHT=/path/to/node_modules/playwright node e2e/class-kits.mjs
//
// 1. A human cleric's draft shows the Cleric kit only, and what is in it.
//    Taking it replaces price-list items; a hand-added item and a magic item
//    stay. Taking it again doesn't double the lines off the price list.
//    Choose gear keeps them; Random basic kit replaces them.
// 2. An elf has both its classes' kits and takes the Magic-User kit.
// 3. A thief can't take another class's kit, even with the form changed.
//    Its sheet lists the kit's Sword as not on the weapon table.
// 4. Jay takes a kit on a submitted character; it is audited.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import postgres from "postgres";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT ?? "playwright");
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const url = process.env.DATABASE_URL ?? "";
if (!/localhost|127\.0\.0\.1/.test(url)) throw new Error("DATABASE_URL must be a local database.");

const sql = postgres(url, { max: 1 });
await sql`update profiles set guides_seen = array_append(guides_seen, 'build') where user_id = 'u-pat' and not ('build' = any(guides_seen))`;

const stamp = Date.now() % 100000;
async function makeCharacter(name, race, classes, status = "draft") {
  const [c] = await sql`
    insert into characters (owner_id, name, race, alignment, status, str, int, wis, dex, con, cha)
    values ('u-pat', ${name}, ${race}, 'law', ${status}, 10, 10, 10, 10, 10, 10) returning id`;
  for (const [i, cls] of classes.entries()) {
    await sql`insert into character_classes (character_id, class, active) values (${c.id}, ${cls}, ${i === 0})`;
  }
  return c.id;
}
const items = (id) => sql`select name, quantity, enc_units, catalog_key, is_magic, class_kit from inventory where character_id = ${id} order by name`;
const names = async (id) => (await items(id)).map((i) => i.name);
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
const kitStep = (page) => page.locator("section", { has: page.getByRole("heading", { name: "5 · Starting kit" }) });

try {
  const pat = await as("tok-pat");

  /* ---------- 1. A human cleric ---------- */
  const cleric = await makeCharacter(`E2E Kit Cleric ${stamp}`, "human", ["cleric"]);
  await sql`insert into inventory (character_id, name, kind, quantity, enc_units, catalog_key) values (${cleric}, 'Lantern, hooded', 'Gear', 1, 1, 'lantern')`;
  await sql`insert into inventory (character_id, name, kind, quantity, enc_units) values (${cleric}, 'Lucky coin', 'Gear', 1, 0)`;
  await sql`insert into inventory (character_id, name, kind, quantity, enc_units, catalog_key, is_magic, magic_bonus) values (${cleric}, 'Mace +1', 'Weapon', 1, 1, 'mace', true, 1)`;

  await pat.goto(`${BASE}/characters/${cleric}/build`);
  const step = kitStep(pat);
  await step.getByRole("button", { name: "Cleric kit" }).waitFor();
  assert.equal(await step.getByRole("button", { name: /Fighting-Man kit|Thief kit|Magic-User kit/ }).count(), 0, "only the cleric's kit");
  await step.getByText("What's in the Cleric kit").click();
  const list = step.locator("details", { hasText: "What's in the Cleric kit" }).locator("li");
  assert.equal(await list.count(), 12, "the sheet's 12 lines");
  assert.match(await list.filter({ hasText: "Incense" }).innerText(), /Incense \*/);
  assert.doesNotMatch(await list.filter({ hasText: "Mirror" }).innerText(), /\*/);
  await pat.screenshot({ path: process.env.SHOT ?? "/tmp/class-kits.png", fullPage: false, clip: await step.boundingBox() });

  await step.getByRole("button", { name: "Cleric kit" }).click();
  await until("cleric kit taken", async () => (await names(cleric)).includes("Incense"));
  let have = await items(cleric);
  assert.ok(!have.some((i) => i.catalog_key === "lantern"), "the price-list lantern is replaced");
  assert.ok(have.some((i) => i.name === "Lucky coin" && i.class_kit === null), "a hand-added item stays");
  assert.ok(have.some((i) => i.name === "Mace +1" && i.is_magic), "a magic item stays");
  const kitRows = have.filter((i) => i.class_kit === "cleric");
  assert.equal(kitRows.length, 13, "12 lines, garlic and wolfsbane as two items");
  assert.equal(kitRows.find((i) => i.catalog_key === "sack-small").quantity, 2);
  assert.deepEqual(
    kitRows.filter((i) => !i.catalog_key).map((i) => [i.name, i.enc_units]),
    [["Holy symbol", null], ["Incense", null]],
  );
  // The step's list shows the kit, with unknown weights.
  await step.getByText("weight unknown").first().waitFor();

  await pat.reload();
  await kitStep(pat).getByRole("button", { name: "Cleric kit" }).click();
  await until("cleric kit taken again", async () => (await items(cleric)).length === 15);
  have = await items(cleric);
  assert.equal(have.filter((i) => i.name === "Incense").length, 1, "taking it again doesn't double it");

  // Choose gear manages price-list items only: the kit's off-list lines stay.
  await pat.reload();
  await kitStep(pat).getByRole("button", { name: "Choose gear" }).click();
  const dialog = pat.locator("dialog[open]");
  await dialog.getByPlaceholder("Find an item").fill("lantern");
  await dialog.getByRole("checkbox", { name: /Lantern/ }).check();
  await dialog.getByRole("button", { name: "Save kit" }).click();
  await until("lantern added", async () => (await names(cleric)).includes("Lantern, hooded"));
  have = await items(cleric);
  assert.ok(have.some((i) => i.name === "Incense"), "Choose gear keeps the kit's off-list lines");
  assert.ok(have.some((i) => i.catalog_key === "chain-mail"), "Choose gear keeps the kit's price-list items it showed");

  await pat.reload();
  await kitStep(pat).getByRole("button", { name: "Random basic kit" }).click();
  await until("random kit", async () => !(await names(cleric)).includes("Incense"));
  have = await items(cleric);
  assert.ok(!have.some((i) => i.name === "Holy symbol"), "Random basic kit replaces the class kit's lines");
  assert.ok(have.some((i) => i.name === "Lucky coin") && have.some((i) => i.name === "Mace +1"), "and keeps the rest");
  console.log("1. cleric kit: ok");

  /* ---------- 2. An elf ---------- */
  const elf = await makeCharacter(`E2E Kit Elf ${stamp}`, "elf", ["fighting-man", "magic-user"]);
  await pat.goto(`${BASE}/characters/${elf}/build`);
  const elfStep = kitStep(pat);
  await elfStep.getByRole("button", { name: "Fighting-Man kit" }).waitFor();
  await elfStep.getByRole("button", { name: "Magic-User kit" }).click();
  await until("magic-user kit", async () => (await names(elf)).includes("Glue"));
  have = await items(elf);
  assert.ok(have.every((i) => i.class_kit === "magic-user"));
  assert.ok(have.some((i) => i.catalog_key === "staff") && have.some((i) => i.catalog_key === "spellbook"));
  assert.equal(have.length, 14);
  console.log("2. elf kits: ok");

  /* ---------- 3. A thief ---------- */
  const thief = await makeCharacter(`E2E Kit Thief ${stamp}`, "human", ["thief"]);
  await pat.goto(`${BASE}/characters/${thief}/build`);
  const thiefStep = kitStep(pat);
  await thiefStep.locator("input[name=kit]").evaluate((el) => (el.value = "fighting-man"));
  await thiefStep.getByRole("button", { name: "Thief kit" }).click();
  await pat.getByRole("alert").filter({ hasText: "Take the kit of the character's own class." }).waitFor();
  assert.equal((await items(thief)).length, 0, "no kit from another class");

  await kitStep(pat).getByRole("button", { name: "Thief kit" }).click();
  await until("thief kit", async () => (await names(thief)).includes("Sword"));
  await pat.goto(`${BASE}/characters/${thief}`);
  await pat.getByText(/Not on the WW p\. 21 damage table, so not shown: .*Sword/).waitFor();
  console.log("3. thief kit: ok");

  /* ---------- 4. Jay on a submitted character ---------- */
  const jay = await as("tok-jay");
  const fighter = await makeCharacter(`E2E Kit Fighter ${stamp}`, "dwarf", ["fighting-man"], "submitted");
  await jay.goto(`${BASE}/characters/${fighter}/build`);
  await kitStep(jay).getByRole("button", { name: "Fighting-Man kit" }).click();
  await until("fighter kit", async () => (await names(fighter)).includes("Bolts"));
  const [audit] = await sql`select actor_id, after from audit_log where character_id = ${fighter} and action = 'character.edited' order by created_at desc limit 1`;
  assert.equal(audit.actor_id, "u-jay");
  assert.equal(audit.after.step, "class-kit");
  const bolts = (await items(fighter)).find((i) => i.name === "Bolts");
  assert.equal(bolts.quantity, 24);
  console.log("4. Jay's change audited: ok");

  console.log("class kits: all checks passed");
} finally {
  await browser.close();
  await sql.end();
}
