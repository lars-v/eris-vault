// Browser check for scores changed for good from the Abilities tiles
// (table decision permanent-scores, planScoreChange in
// src/lib/rules/overrides.ts) and the sheet's history with Undo
// (src/lib/rules/history.ts). Not part of `npm test`.
//
// Runs against a local server with seeded sessions (see CLAUDE.md, "Local
// Postgres for browser testing"): `tok-pat` owns the test characters,
// `tok-sam` owns none, `tok-jay` is the GM. Never point this at production.
//
//   DATABASE_URL=postgres://...local... BASE_URL=http://localhost:3006 \
//   PLAYWRIGHT=/path/to/node_modules/playwright node e2e/score-history.mjs
//
// Needs an approved character made in the app and owned by u-pat (CHARACTER,
// default "E2E Elf 54818") with Constitution 14, hit points rolled from the
// app's dice, none drained, no score set by hand and no changes in force.
// Puts every value back at the end. Screenshots go to SHOTS if set. NO_HMR=1
// when the server is `next dev`.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import postgres from "postgres";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT ?? "playwright");
const BASE = process.env.BASE_URL ?? "http://localhost:3006";
const SHOTS = process.env.SHOTS ?? "";
const url = process.env.DATABASE_URL ?? "";
if (!/localhost|127\.0\.0\.1/.test(url)) throw new Error("DATABASE_URL must be a local database.");

const sql = postgres(url, { max: 1 });
const NAME = process.env.CHARACTER ?? "E2E Elf 54818";
const [c] = await sql`select id, con, str_drained, con_drained, manual_fields from characters
  where name = ${NAME} and owner_id = 'u-pat' and status = 'approved' and source = 'app' and deleted_at is null`;
assert.ok(c, `No approved app character named ${NAME} owned by u-pat`);
assert.equal(c.con, 14, `${NAME} needs Constitution 14`);
assert.equal(c.con_drained, 0);
assert.deepEqual(c.manual_fields, []);
const classesBefore = await sql`select id, class, active, hp_max, hp_current from character_classes where character_id = ${c.id} order by class`;
const active = classesBefore.find((k) => k.active);
assert.ok(active && active.hp_max !== null && active.hp_current !== null, `${NAME} needs hit points rolled`);
const gainsBefore = await sql`select id, gain from hit_dice where character_id = ${c.id}`;
const [{ n: openBefore }] = await sql`select count(*)::int as n from temporary_changes where character_id = ${c.id} and ended_at is null`;
assert.equal(openBefore, 0, `${NAME} already has changes in force`);
const audits = async (action) => (await sql`select count(*)::int as n from audit_log where action = ${action} and character_id = ${c.id}`)[0].n;
const overridesBefore = await audits("character.override");
const [{ n: rollsBefore }] = await sql`select count(*)::int as n from rolls`;
const hpOf = async () => (await sql`select class, hp_max, hp_current from character_classes where character_id = ${c.id} order by class`).map((r) => ({ ...r }));
const scores = async () => (await sql`select con, manual_fields from characters where id = ${c.id}`)[0];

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
const abilities = (page) => page.locator("section", { has: page.getByRole("heading", { name: "Abilities" }) });
const changes = (page) => page.locator("section", { has: page.getByRole("heading", { name: "Changes" }) });
// Newest first, and the history is insert-only, so an earlier run's rows may sit below this run's.
const row = (page, text) => changes(page).locator("li", { hasText: text }).first();
const rows = (page, text) => changes(page).locator("li", { hasText: text });
/** Runs `act`, then waits for one more row matching `text` than before. */
async function adds(page, text, act) {
  const before = await rows(page, text).count();
  await act();
  for (let i = 0; i < 150; i++) {
    if ((await rows(page, text).count()) > before) return;
    await page.waitForTimeout(100);
  }
  throw new Error(`No new history row for ${text}`);
}
/** Rows still waiting to be undone: they have an Undo button. */
const undoable = (page, text) => rows(page, text).filter({ has: page.getByRole("button", { name: "Undo" }) });

try {
  const pat = await as("tok-pat");
  await pat.goto(`${BASE}/characters/${c.id}`);

  // Constitution 14 → 15 for good: the bonus goes 0 → +1, and the editor says hit points are recounted.
  await abilities(pat).getByRole("button", { name: "Change Constitution, 14" }).click();
  const box = pat.getByRole("dialog");
  await box.getByText("For good", { exact: true }).click();
  await box.getByRole("button", { name: "Raise Constitution" }).click();
  await box.getByText("Constitution bonus 0 → +1 (WW p. 5).").waitFor();
  await box.getByText("Maximum hit points are recounted for every level with the new bonus (Jay's ruling con-change-hp).").waitFor();
  // No reason, no save.
  assert.equal(await box.getByRole("button", { name: "Save for good" }).isDisabled(), true);
  await box.getByLabel("What changed it for good?").fill("Drank from the Fountain of Fezoor");
  await shot(pat, "score-editor");
  await box.getByRole("button", { name: "Save for good" }).click();
  await box.waitFor({ state: "detached" });

  // The score changed, is marked as set by hand with the reason, and maximum hit points were recounted.
  await abilities(pat).getByText("Set by hand by", { exact: false }).waitFor();
  await abilities(pat).getByText("Drank from the Fountain of Fezoor", { exact: false }).waitFor();
  let s = await scores();
  assert.equal(s.con, 15);
  assert.deepEqual(s.manual_fields, ["con"]);
  const hpAfter = await hpOf();
  for (const k of hpAfter) {
    const was = classesBefore.find((b) => b.class === k.class);
    // +1 on every die, at least as much as before (minimums can absorb some).
    assert.ok(k.hp_max >= was.hp_max + 1, `${k.class} maximum hit points recounted: ${was.hp_max} → ${k.hp_max}`);
    assert.equal(k.hp_current, was.hp_current, "current hit points stay as they were, as with Set stats by hand");
  }
  assert.equal(await audits("character.override"), overridesBefore + 1);

  // The history lists it, with Undo.
  await pat.getByRole("tab", { name: "History" }).click();
  await row(pat, "Constitution 14 → 15 for good").getByText(/Fountain of Fezoor; maximum hit points/).waitFor();
  await shot(pat, "history");

  // Hit points: 1 damage, then Undo heals it again.
  await adds(pat, /^Took 1 damage/, () => pat.getByRole("button", { name: "Take 1 damage" }).click());
  await adds(pat, "Undid: Took 1 damage", () => undoable(pat, /^Took 1 damage/).first().getByRole("button", { name: "Undo" }).click());
  assert.equal((await hpOf()).find((k) => k.class === active.class).hp_current, active.hp_current);
  // An undo can't be undone, and the change it took back shows as undone.
  assert.equal(await row(pat, "Undid: Took 1 damage").getByRole("button").count(), 0);
  await rows(pat, /^Took 1 damage/).first().getByText("Undone by", { exact: false }).waitFor();

  // A second tab that still shows Undo is refused.
  await adds(pat, /^Took 1 damage/, () => pat.getByRole("button", { name: "Take 1 damage" }).click());
  const fresh = (page) => undoable(page, /^Took 1 damage/);
  const pat2 = await as("tok-pat");
  await pat2.goto(`${BASE}/characters/${c.id}?tab=rolls`);
  await fresh(pat2).first().waitFor();
  await fresh(pat).first().getByRole("button", { name: "Undo" }).click();
  await fresh(pat).first().waitFor({ state: "detached" });
  await fresh(pat2).first().getByRole("button", { name: "Undo" }).click();
  await changes(pat2).getByRole("alert").filter({ hasText: "That change is undone already." }).waitFor();
  assert.equal((await hpOf()).find((k) => k.class === active.class).hp_current, active.hp_current);

  // A change for a time, ended, then the end undone: the change is back in force.
  await pat.getByRole("tab", { name: "Play" }).click();
  await abilities(pat).getByRole("button", { name: /^Change Strength,/ }).click();
  await box.getByRole("button", { name: "Raise Strength" }).click();
  await box.getByLabel("What causes it?").fill("Strength spell");
  await box.getByRole("button", { name: "Save for a time" }).click();
  await box.waitFor({ state: "detached" });
  const temp = pat.locator("section", { has: pat.getByRole("heading", { name: "Temporary changes" }) });
  await temp.getByRole("button", { name: "End +1 Strength, Strength spell" }).click();
  await temp.waitFor({ state: "detached" });
  await pat.getByRole("tab", { name: "History" }).click();
  await undoable(pat, /^Ended \+1 Strength/).first().waitFor();
  await adds(pat, "Undid: Ended +1 Strength", () => undoable(pat, /^Ended \+1 Strength/).first().getByRole("button", { name: "Undo" }).click());
  const [{ n: openNow }] = await sql`select count(*)::int as n from temporary_changes where character_id = ${c.id} and ended_at is null`;
  assert.equal(openNow, 1, "undoing the end puts the change back in force");
  // Undoing the change itself ends it.
  await adds(pat, "Undid: +1 Strength for a time", () => undoable(pat, /^\+1 Strength for a time/).first().getByRole("button", { name: "Undo" }).click());
  assert.equal((await sql`select count(*)::int as n from temporary_changes where character_id = ${c.id} and ended_at is null`)[0].n, 0);

  // Jay's change: the player sees it but can't undo it. Jay can.
  const jay = await as("tok-jay");
  await jay.goto(`${BASE}/characters/${c.id}`);
  await jay.getByRole("tab", { name: "History" }).click();
  await adds(jay, /^Took 1 damage/, () => jay.getByRole("button", { name: "Take 1 damage" }).click());
  await pat.reload();
  const jays = changes(pat).locator("li").filter({ hasText: "Jay" }).filter({ hasText: /^Took 1 damage/ });
  await jays.first().waitFor();
  assert.equal(await jays.first().getByRole("button").count(), 0, "a player can't undo Jay's change");
  await adds(jay, "Undid: Took 1 damage", () =>
    undoable(jay, /^Took 1 damage/).filter({ hasText: "Jay" }).first().getByRole("button", { name: "Undo" }).click(),
  );

  // Another player sees the history and no Undo at all.
  const sam = await as("tok-sam");
  await sam.goto(`${BASE}/characters/${c.id}?tab=rolls`);
  await row(sam, "Constitution 14 → 15 for good").waitFor();
  assert.equal(await changes(sam).getByRole("button").count(), 0);
  assert.equal(await abilities(sam).getByRole("button").count(), 0);

  // Undo the change for good: Constitution and hit points go back, and the mark comes off.
  await adds(pat, "Undid: Constitution 14 → 15 for good", () => row(pat, "Constitution 14 → 15 for good").getByRole("button", { name: "Undo" }).click());
  s = await scores();
  assert.equal(s.con, 14);
  assert.deepEqual(s.manual_fields, []);
  assert.deepEqual(
    (await hpOf()).map((k) => [k.class, k.hp_max]),
    classesBefore.map((k) => [k.class, k.hp_max]),
  );
  const gainsNow = await sql`select id, gain from hit_dice where character_id = ${c.id}`;
  assert.deepEqual(
    gainsNow.map((g) => [g.id, g.gain]).sort(),
    gainsBefore.map((g) => [g.id, g.gain]).sort(),
  );
  assert.equal(await audits("character.override"), overridesBefore + 2);
  await pat.getByRole("tab", { name: "Play" }).click();
  assert.equal(await abilities(pat).getByText("Set by hand by", { exact: false }).count(), 0);

  // Nothing rolled dice, and the history is insert-only.
  assert.equal((await sql`select count(*)::int as n from rolls`)[0].n, rollsBefore);
  await assert.rejects(sql`update sheet_changes set kind = 'hp' where character_id = ${c.id}`, /insert-only/);
  await assert.rejects(sql`delete from sheet_changes where character_id = ${c.id}`, /insert-only/);
  console.log("score history: all checks passed");
} finally {
  // Put the character back as it was, whatever happened. The browser closes first so no change is
  // still on its way, and the character row is locked first, in the order the server takes its locks.
  await browser.close();
  await sql.begin(async (tx) => {
    await tx`select id from characters where id = ${c.id} for update`;
    await tx`update temporary_changes set ended_at = now(), ended_by = 'u-jay' where character_id = ${c.id} and ended_at is null`;
    await tx`update characters set con = ${c.con}, manual_fields = ${c.manual_fields}, str_drained = ${c.str_drained}, con_drained = ${c.con_drained} where id = ${c.id}`;
    for (const k of classesBefore) await tx`update character_classes set hp_max = ${k.hp_max}, hp_current = ${k.hp_current} where id = ${k.id}`;
    for (const g of gainsBefore) await tx`update hit_dice set gain = ${g.gain} where id = ${g.id}`;
  });
  await sql.end();
}
