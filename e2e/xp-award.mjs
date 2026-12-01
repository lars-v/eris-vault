// Browser check for Jay's XP award page, /gm/xp (src/lib/rules/xp-award.ts,
// WW pp. 11-12, 58). Not part of `npm test`.
//
// Runs against a local server with seeded sessions (see CLAUDE.md, "Local
// Postgres for browser testing"): `tok-pat` owns the test characters,
// `tok-jay` is the GM. Never point this at production.
//
//   DATABASE_URL=postgres://...local... BASE_URL=http://localhost:3001 \
//   PLAYWRIGHT=/path/to/node_modules/playwright node e2e/xp-award.mjs
//
// Needs, owned by u-pat: an approved human cleric (CLERIC, default "Test Vicar"),
// a submitted halfling thief at 2,500 XP or less (THIEF, default "Raz") and an
// approved elf with both classes (ELF, default "E2E Elf 173"). Puts their XP back
// afterwards; the audit entries stay, since audit_log is insert-only.
// Screenshots go to SHOTS if set. NO_HMR=1 when the server is `next dev` (Turbopack).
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
const load = async (name, status, cls) => {
  const [k] = await sql`select c.id, c.name, cc.id as class_id, cc.xp from characters c
    join character_classes cc on cc.character_id = c.id
    where c.name = ${name} and c.owner_id = 'u-pat' and c.status = ${status} and c.deleted_at is null and cc.class = ${cls}`;
  assert.ok(k, `No ${status} ${cls} named ${name} owned by u-pat`);
  return k;
};
const cleric = await load(process.env.CLERIC ?? "Test Vicar", "approved", "cleric");
const thief = await load(process.env.THIEF ?? "Raz", "submitted", "thief");
const elfMu = await load(process.env.ELF ?? "E2E Elf 173", "approved", "magic-user");
const everyone = [cleric, thief, elfMu];
assert.ok(thief.xp <= 2500, "The thief needs 2,500 XP or less, so 8,000 more gains two levels");
const xpOf = async (k) => (await sql`select xp from character_classes where id = ${k.class_id}`)[0].xp;
const audits = async () => (await sql`select count(*)::int as n from audit_log where action in ('xp.award', 'character.xp_awarded')`)[0].n;

const browser = await chromium.launch();
const as = async (token, viewport) => {
  const ctx = await browser.newContext(viewport ? { viewport } : {});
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
// Each run names its award differently, since awards stay in the audit log.
const NOTE = `E2E session ${Date.now()}`;
const rowOf = (page, k) => page.locator("li", { has: page.getByRole("checkbox", { name: new RegExp(k.name) }) });

/** Adds a line of monsters: how many, hit dice (select value), plusses. */
async function addMonsters(page, what, count, hd, plusses) {
  await page.getByRole("button", { name: "Add monsters" }).click();
  const n = (await page.getByLabel("What", { exact: true }).count()) - 1;
  await page.getByLabel("What", { exact: true }).nth(n).fill(what);
  await page.getByLabel("How many").nth(n).fill(String(count));
  await page.getByLabel("Hit dice").nth(n).selectOption(String(hd));
  if (plusses) await page.getByLabel("Plusses").nth(n).fill(String(plusses));
}

try {
  // Players can't open the page.
  const pat = await as("tok-pat");
  await pat.goto(`${BASE}/gm/xp`);
  assert.ok(!pat.url().includes("/gm/xp"), `A player was let onto ${pat.url()}`);

  const jay = await as("tok-jay");
  await jay.goto(`${BASE}/gm`);
  await jay.getByRole("link", { name: "Award XP" }).click();
  await jay.waitForURL(/\/gm\/xp$/);
  await jay.getByRole("heading", { name: "Award XP" }).waitFor();

  // What it's worth: 6 orcs (1 HD) 600, an ogre (4+1) 425, 300 gp, 45 sp 4.5 (WW pp. 12, 58).
  await jay.getByLabel("What is the award for?").fill(NOTE);
  await addMonsters(jay, "Orcs", 6, 1);
  await addMonsters(jay, "Ogre", 1, 4, 1);
  await jay.getByText("4+1 hit dice: 425 XP each.").waitFor();
  // Above 8 hit dice there are no plusses until Jay rules (monster-xp-hit-dice).
  await jay.getByLabel("Hit dice").nth(1).selectOption("9");
  assert.ok(await jay.getByLabel("Plusses").nth(1).isDisabled(), "Plusses are off above 8 hit dice");
  await jay.getByText("WW p. 12 counts plusses only up to 8 hit dice.").waitFor();
  await jay.getByLabel("Hit dice").nth(1).selectOption("4");
  await jay.getByLabel("Plusses").nth(1).fill("1");
  await jay.getByLabel("Gold pieces").fill("300");
  await jay.getByLabel("Silver pieces").fill("45");
  await jay.getByText("This adventure is worth 1,329.5 XP").waitFor();
  await jay.getByText("monsters 1,025 · treasure 304.5").waitFor();

  // Who gets it. The elf's goes to the class it played as, here magic-user.
  for (const k of everyone) await jay.getByRole("checkbox", { name: new RegExp(k.name) }).check();
  await rowOf(jay, elfMu).getByLabel("XP goes to").selectOption({ label: "Magic-User" });

  // Two levels at once is refused (Jay's ruling one-level-per-adventure).
  await rowOf(jay, thief).getByLabel("Share").fill("8000");
  await rowOf(jay, thief).getByText("the most this award can bring is 9,999 XP").waitFor();
  assert.equal(await jay.getByRole("button", { name: /^Award \d/ }).count(), 0);
  // More than the adventure is worth is refused.
  await rowOf(jay, thief).getByLabel("Share").fill("1000");
  await rowOf(jay, cleric).getByLabel("Share").fill("1000");
  await jay.getByText("The shares come to more than the adventure is worth.").waitFor();
  await shot(jay, "xp-blocked");

  // Split equally: 443 each, half an XP left over.
  await jay.getByRole("button", { name: "Split equally: 443 each" }).click();
  for (const k of everyone) assert.equal(await rowOf(jay, k).getByLabel("Share").inputValue(), "443");
  await jay.getByText("0.5 XP not given out").waitFor();
  await rowOf(jay, cleric).getByText(`${(cleric.xp + 443).toLocaleString("en-US")}`, { exact: true }).waitFor();
  await shot(jay, "xp-ready");

  const before = await audits();
  await jay.getByRole("button", { name: "Award 1,329 XP to 3 characters" }).click();
  await jay.getByRole("status").getByText(`Awarded: ${NOTE}`).waitFor();
  for (const k of everyone) assert.equal(await xpOf(k), k.xp + 443, `${k.name} got 443`);
  assert.equal(await audits(), before + 4, "one entry per character and one for the award");
  const [entry] = await sql`select after from audit_log where action = 'xp.award' order by created_at desc limit 1`;
  assert.equal(entry.after.total, 1329.5);
  assert.equal(entry.after.shares.length, 3);
  // The form starts fresh, and the award is listed.
  assert.equal(await jay.getByLabel("What is the award for?").inputValue(), "");
  await jay.locator("section", { has: jay.getByRole("heading", { name: "Recent awards" }) }).getByText(NOTE).waitFor();
  await shot(jay, "xp-done");

  // All or nothing: the thief's XP changes after the page loaded, so the server refuses the whole award.
  await jay.getByLabel("What is the award for?").fill("E2E stale");
  await jay.getByLabel("Gold pieces").fill("20000");
  await jay.getByRole("checkbox", { name: new RegExp(cleric.name) }).check();
  await jay.getByRole("checkbox", { name: new RegExp(thief.name) }).check();
  await rowOf(jay, cleric).getByLabel("Share").fill("100");
  await rowOf(jay, thief).getByLabel("Share").fill("7000");
  await sql`update character_classes set xp = 1250 where id = ${thief.class_id}`;
  const stale = await audits();
  await jay.getByRole("button", { name: "Award 7,100 XP to 2 characters" }).click();
  await jay.getByRole("alert").filter({ hasText: `${thief.name} (Thief, 1,250 XP): No single award gains more than one level` }).waitFor();
  assert.equal(await xpOf(cleric), cleric.xp + 443, "the cleric's share wasn't given");
  assert.equal(await xpOf(thief), 1250);
  assert.equal(await audits(), stale);
  assert.equal(await jay.getByLabel("What is the award for?").inputValue(), "E2E stale", "the form keeps what Jay typed");

  // The GM page points at the last award.
  await jay.goto(`${BASE}/gm`);
  await jay.getByText(`Last award: ${NOTE}`).waitFor();

  // On a phone.
  const phone = await as("tok-jay", { width: 390, height: 844 });
  await phone.goto(`${BASE}/gm/xp`);
  await addMonsters(phone, "Goblins", 4, 0);
  await phone.getByRole("checkbox", { name: new RegExp(cleric.name) }).check();
  await shot(phone, "xp-phone");
  console.log("xp award: all checks passed");
} finally {
  for (const k of everyone) await sql`update character_classes set xp = ${k.xp} where id = ${k.class_id}`;
  await browser.close();
  await sql.end();
}
