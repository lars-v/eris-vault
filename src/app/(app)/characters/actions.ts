"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { and, eq, isNotNull, isNull, max, or } from "drizzle-orm";
import { db } from "@/db";
import {
  characterClasses,
  characters,
  inventory,
  hitDice,
  rollGrants,
  rolls,
  sheetUploads,
  type Alignment,
  type CharacterClass,
  type Race,
  type RollPurpose,
} from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { NOTES_MAX } from "@/lib/limits";
import { can } from "@/lib/roles";
import { ABILITIES, abilityModifier, type Ability } from "@/lib/rules/abilities";
import { assignScores, isValidIdentity, STARTING_XP } from "@/lib/rules/creation";
import { CLASS_NAMES, countedHpLevel, fixedHpLevel, levelFor, levelRow, levelsToRoll, NAME_LEVEL_HP } from "@/lib/rules/advancement";
import { rollAbilitySets, rollDarkSight, rollFirstLevelHp, rollLevelHp, rollStartingGold, type Roll } from "@/lib/rules/dice";
import { checkXpSplit, classRecordsFor, keepsEveryClass, switchProblem } from "@/lib/rules/elf";
import { neutralClericBlocked } from "@/lib/rules/levelup";
import { playStateOpen } from "@/lib/rules/overrides";
import { catalogItem, checkKit, kindFor, randomKitKeys } from "@/lib/rules/equipment";
import { isKitClass, kitRows } from "@/lib/rules/class-kits";
import { changeProblem, isRolledChoice, isStartingChoice, planStartingItem, ROLLED_CHOICE_SHUT, ROLLED_CHOICES_OPEN, wieldersFor } from "@/lib/rules/starting-items";
import { rollMiscMagic, rollScroll } from "@/lib/rules/starting-rolls";
import { planDrain } from "@/lib/rules/drain";
import { changedFromSheet, importFlags } from "@/lib/rules/import";
import { draftFromFields, matchCatalog, readPdfFields, SHEET_MAX_BYTES, sniffSheetType } from "@/lib/sheets";
import { requireStaff, requireUser, type CurrentUser } from "@/lib/session";
import { openTempChanges } from "@/lib/queries";
import { bonusScores } from "@/lib/rules/temporary";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

function refresh(id: string) {
  revalidatePath(`/characters/${id}`);
  revalidatePath(`/characters/${id}/build`);
  revalidatePath("/party");
  revalidatePath("/rolls");
  revalidatePath("/gm");
}

/** Every die goes in the insert-only rolls table before it touches a character. */
async function recordRoll(tx: Tx, viewer: CurrentUser, characterId: string, purpose: RollPurpose, roll: Roll) {
  const [row] = await tx
    .insert(rolls)
    .values({ userId: viewer.userId, characterId, purpose, formula: roll.formula, dice: roll.dice, totals: roll.totals })
    .returning({ id: rolls.id });
  return row.id;
}

type WizardStep = "abilities" | "identity" | "hp" | "gold" | "reroll" | "kit" | "random-kit" | "class-kit" | "remove-item" | "magic-item" | "submit";

/**
 * Locks the character row and checks the viewer may change its core stats.
 * A change to a character that has left draft (a player's own before approval,
 * or Jay's on any) goes in the audit log with the change, so Jay sees it.
 */
async function lockEditable(tx: Tx, viewer: CurrentUser, id: string, step: WizardStep) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Unknown character");
  const [c] = await tx
    .select()
    .from(characters)
    .where(and(eq(characters.id, id), isNull(characters.deletedAt)))
    .for("update");
  if (!c) throw new Error("Unknown character");
  if (!can.editCoreStats(viewer, c)) throw new Error("Only the player can change a draft; Jay can change any character.");
  // Imported characters have no app rolls to build on, so the wizard stays shut for players.
  if (c.source !== "app" && !can.approve(viewer)) {
    throw new Error("This character came from a sheet. Ask Jay to change it, or delete it and upload the sheet again.");
  }
  if (c.status !== "draft") {
    await writeAudit(viewer, { action: "character.edited", characterId: id, after: { status: c.status, step } }, tx);
  }
  return c;
}

async function activeClass(tx: Tx, id: string): Promise<CharacterClass | null> {
  const [k] = await tx
    .select({ cls: characterClasses.class })
    .from(characterClasses)
    .where(and(eq(characterClasses.characterId, id), eq(characterClasses.active, true)))
    .limit(1);
  return k?.cls ?? null;
}

/**
 * A re-roll of abilities or 1st-level hit points resets maximum hit points,
 * which would throw away the hit dice rolled for later levels, so it stops here.
 */
async function refuseAfterLevelUp(q: Tx | typeof db, id: string) {
  const [any] = await q.select({ id: hitDice.id }).from(hitDice).where(eq(hitDice.characterId, id)).limit(1);
  if (any) throw new Error("This character has rolled hit points for new levels, so a re-roll of abilities or 1st-level hit points would undo them.");
}

/**
 * Runs a wizard step. Rule problems come back to the build page (or `back`)
 * as a message instead of an error screen.
 */
async function guard(formData: FormData, impl: (fd: FormData) => Promise<void>, back?: string) {
  try {
    await impl(formData);
  } catch (e) {
    unstable_rethrow(e);
    const id = str(formData, "id");
    const msg = e instanceof Error ? e.message : "Something went wrong.";
    redirect(`${back ?? `/characters/${encodeURIComponent(id)}/build`}?error=${encodeURIComponent(msg.slice(0, 200))}`);
  }
}

/* ---------- Creation ---------- */

export async function startCharacter() {
  const viewer = await requireUser();
  if (!can.createCharacter(viewer)) throw new Error("Not allowed");
  const id = await db.transaction(async (tx) => {
    const [c] = await tx
      .insert(characters)
      .values({ ownerId: viewer.userId, name: "Unnamed adventurer", status: "draft" })
      .returning({ id: characters.id });
    const rollId = await recordRoll(tx, viewer, c.id, "abilities", rollAbilitySets());
    await tx.update(characters).set({ abilityRollId: rollId }).where(eq(characters.id, c.id));
    return c.id;
  });
  await writeAudit(viewer, { action: "character.started", characterId: id });
  refresh(id);
  redirect(`/characters/${id}/build`);
}

async function saveAbilitiesImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  await db.transaction(async (tx) => {
    const c = await lockEditable(tx, viewer, id, "abilities");
    if (c.hpRollId) throw new Error("Abilities are fixed once hit points are rolled.");
    if (!c.abilityRollId) throw new Error("Roll abilities first.");
    const [roll] = await tx.select().from(rolls).where(eq(rolls.id, c.abilityRollId));
    const picks = Object.fromEntries(ABILITIES.map((ab) => [ab, Number(formData.get(ab))])) as Record<Ability, number>;
    const scores = assignScores(roll.totals, picks);
    if (typeof scores === "string") throw new Error(scores);
    await tx.update(characters).set({ ...scores, updatedAt: new Date() }).where(eq(characters.id, id));
  });
  refresh(id);
}

async function saveIdentityImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const name = str(formData, "name").slice(0, 60);
  const race = str(formData, "race") as Race;
  const cls = str(formData, "cls") as CharacterClass;
  const alignment = str(formData, "alignment") as Alignment;
  const deity = str(formData, "deity").slice(0, 60) || null;
  if (!name) throw new Error("Give the character a name.");
  const problem = isValidIdentity(race, cls, alignment);
  if (problem) throw new Error(problem);
  // An elf keeps a record for both of its classes and begins in `cls` (WW p. 10).
  const records = classRecordsFor(race, cls);
  const typedXp = Object.fromEntries(
    records.map((k) => {
      const raw = str(formData, `xp:${k}`);
      return [k, raw === "" ? NaN : Number(raw)];
    }),
  );

  const moved = await db.transaction(async (tx) => {
    const c = await lockEditable(tx, viewer, id, "identity");
    const rows = await tx.select().from(characterClasses).where(eq(characterClasses.characterId, id));
    const current = rows.find((k) => k.active)?.class ?? null;
    const hasHp = Boolean(c.hpRollId) || rows.some((k) => k.hpMax !== null);
    if (hasHp && (c.race !== race || current !== cls)) {
      throw new Error("Race and class are fixed once hit points are rolled.");
    }
    await tx.update(characters).set({ name, race, alignment, deity, updatedAt: new Date() }).where(eq(characters.id, id));
    // New characters start at 5,000 XP (Jay's ruling starting-xp); an elf's player
    // shares them between its two classes (table decision elf-starting-xp). Once
    // hit points are rolled, the XP the classes hold now is what gets shared.
    const total = hasHp ? rows.reduce((n, k) => n + k.xp, 0) : STARTING_XP;
    const split = checkXpSplit(records, typedXp, total);
    if (typeof split === "string") throw new Error(split);

    if (!hasHp) {
      // Nothing is rolled yet, so the class records are simply made again.
      await tx.delete(characterClasses).where(eq(characterClasses.characterId, id));
      await tx
        .insert(characterClasses)
        .values(records.map((k) => ({ characterId: id, class: k, xp: split[k]!, active: k === cls })));
      return [];
    }
    // Race and class stay. An elf's XP may move between its classes, and an elf
    // made before it had both records gets the missing one; its 1st-level hit
    // points are rolled in the next step (Jay's ruling elf-second-class-hp).
    const changes: { class: CharacterClass; from: number; to: number }[] = [];
    for (const k of records) {
      const row = rows.find((r) => r.class === k);
      const xp = split[k]!;
      if (!row) {
        await tx.insert(characterClasses).values({ characterId: id, class: k, xp, active: false });
        changes.push({ class: k, from: 0, to: xp });
        continue;
      }
      if (row.xp === xp) continue;
      const [rolled] = await tx
        .select({ level: max(hitDice.level) })
        .from(hitDice)
        .where(and(eq(hitDice.characterId, id), eq(hitDice.class, k), isNull(hitDice.lostAt)));
      // Hit points already cover this level (rolled dice, or levels an imported sheet brought).
      const covered = Math.max(rolled?.level ?? 0, row.hpMax === null ? 0 : row.baseHpLevel);
      if (levelFor(k, xp).level < covered) {
        throw new Error(
          `The ${CLASS_NAMES[k]} already has hit points for level ${covered}, so its XP can't go below ${levelRow(k, covered).xp.toLocaleString("en-US")}.`,
        );
      }
      await tx.update(characterClasses).set({ xp }).where(eq(characterClasses.id, row.id));
      changes.push({ class: k, from: row.xp, to: xp });
    }
    return c.status === "draft" ? [] : changes;
  });
  // Every XP change on a character that has left draft is audited (as on the sheet).
  for (const m of moved) {
    await writeAudit(viewer, { action: "character.xp_set", characterId: id, before: { class: m.class, xp: m.from }, after: { class: m.class, xp: m.to } });
  }
  refresh(id);
}

/**
 * Rolls 1st-level hit points for each class that has none yet, or for every
 * class (`all`, a re-roll). An elf rolls once for each of its classes (Jay's
 * ruling elf-second-class-hp, WW p. 10). Each roll is logged before it touches
 * the class; the trigger copies the active class's to the character.
 */
async function doHpRoll(tx: Tx, viewer: CurrentUser, c: typeof characters.$inferSelect, all: boolean) {
  const rows = await tx.select().from(characterClasses).where(eq(characterClasses.characterId, c.id));
  if (rows.length === 0 || c.con === null) throw new Error("Choose a class and assign Constitution before rolling hit points.");
  const todo = (all ? rows : rows.filter((k) => k.hpMax === null)).sort((a, b) => Number(b.active) - Number(a.active));
  if (todo.length === 0) throw new Error("Hit points are already rolled. Jay can grant a re-roll.");
  // A hit die rolled while Constitution is changed for a time uses the changed score (table decision temporary-scores).
  const con = bonusScores(c, await openTempChanges([c.id], tx)).con ?? c.con;
  for (const k of todo) {
    const roll = rollFirstLevelHp(k.class, abilityModifier(con));
    const rollId = await recordRoll(tx, viewer, c.id, "hp", roll);
    await tx.update(characterClasses).set({ hpRollId: rollId, hpMax: roll.hp, hpCurrent: roll.hp }).where(eq(characterClasses.id, k.id));
  }
  await tx.update(characters).set({ updatedAt: new Date() }).where(eq(characters.id, c.id));
  // Race is fixed from here, so a dwarf rolls for sight in the dark now (once).
  if (c.race === "dwarf" && c.darkSightRollId === null) await doDarkSightRoll(tx, viewer, c.id);
}

/** A player dwarf's one roll for sight in the dark (WW p. 10; Jay's ruling dwarf-darkvision). */
async function doDarkSightRoll(tx: Tx, viewer: CurrentUser, id: string) {
  const roll = rollDarkSight();
  const rollId = await recordRoll(tx, viewer, id, "dark-sight", roll);
  await tx.update(characters).set({ darkSightRollId: rollId, darkSight: roll.sees, updatedAt: new Date() }).where(eq(characters.id, id));
}

/**
 * Rolls sight in the dark on the sheet for a dwarf who doesn't have the roll
 * yet: one made before the ruling, or one brought in from a sheet. The owner
 * or Jay rolls it; it happens once.
 */
async function rollDarkSightImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Unknown character");
  const done = await db.transaction(async (tx) => {
    const [c] = await tx
      .select()
      .from(characters)
      .where(and(eq(characters.id, id), isNull(characters.deletedAt)))
      .for("update");
    if (!c) throw new Error("Unknown character");
    if (!can.editPlayState(viewer, c)) throw new Error("Only the player or Jay can roll for this character.");
    if (c.race !== "dwarf") throw new Error("Only a dwarf rolls for sight in the dark (WW p. 10).");
    if (c.darkSightRollId) throw new Error("Sight in the dark is already rolled.");
    await doDarkSightRoll(tx, viewer, id);
    return c.ownerId;
  });
  if (done !== viewer.userId) await writeAudit(viewer, { action: "character.dark_sight_rolled", characterId: id });
  refresh(id);
}

async function doGoldRoll(tx: Tx, viewer: CurrentUser, c: typeof characters.$inferSelect) {
  const roll = rollStartingGold();
  const rollId = await recordRoll(tx, viewer, c.id, "gold", roll);
  await tx
    .update(characters)
    .set({ goldRollId: rollId, coinsGp: roll.gold, updatedAt: new Date() })
    .where(eq(characters.id, c.id));
}

async function rollHitPointsImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  await db.transaction(async (tx) => {
    const c = await lockEditable(tx, viewer, id, "hp");
    await doHpRoll(tx, viewer, c, false);
  });
  refresh(id);
}

async function rollGoldImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  await db.transaction(async (tx) => {
    const c = await lockEditable(tx, viewer, id, "gold");
    if (c.goldRollId) throw new Error("Starting gold is already rolled. Jay can grant a re-roll.");
    await doGoldRoll(tx, viewer, c);
  });
  refresh(id);
}

/** Spends a re-roll Jay or the admin granted. The earlier roll stays in the log. */
async function spendRollGrantImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const grantId = str(formData, "grantId");
  await db.transaction(async (tx) => {
    const c = await lockEditable(tx, viewer, id, "reroll");
    const [grant] = await tx
      .select()
      .from(rollGrants)
      .where(and(eq(rollGrants.id, grantId), eq(rollGrants.characterId, id), isNull(rollGrants.usedAt)))
      .for("update");
    if (!grant) throw new Error("That re-roll was already used or doesn't exist.");
    if (grant.purpose !== "gold") await refuseAfterLevelUp(tx, id);
    let rollId: string;
    if (grant.purpose === "abilities") {
      rollId = await recordRoll(tx, viewer, id, "abilities", rollAbilitySets());
      // New sets must be arranged again, and hit points depend on Constitution, so they go too.
      await tx
        .update(characters)
        .set({
          abilityRollId: rollId,
          str: null,
          int: null,
          wis: null,
          dex: null,
          con: null,
          cha: null,
          updatedAt: new Date(),
        })
        .where(eq(characters.id, id));
      // Every class's hit points; the trigger clears the character's copy.
      await tx
        .update(characterClasses)
        .set({ hpRollId: null, hpMax: null, hpCurrent: null })
        .where(eq(characterClasses.characterId, id));
    } else if (grant.purpose === "hp") {
      await doHpRoll(tx, viewer, c, true);
      const [after] = await tx.select({ hpRollId: characters.hpRollId }).from(characters).where(eq(characters.id, id));
      rollId = after.hpRollId!;
    } else {
      await doGoldRoll(tx, viewer, c);
      const [after] = await tx.select({ goldRollId: characters.goldRollId }).from(characters).where(eq(characters.id, id));
      rollId = after.goldRollId!;
    }
    await tx.update(rollGrants).set({ usedRollId: rollId, usedAt: new Date() }).where(eq(rollGrants.id, grantId));
  });
  refresh(id);
}

/**
 * Saves the kit picked in the gear dialog in one go. It replaces the
 * character's price-list items (one row per item); magic items and items not
 * on the price list are left alone.
 */
async function setKitImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const picks: Record<string, number> = {};
  for (const [name, value] of formData) {
    if (name.startsWith("qty:")) picks[name.slice(4)] = Number(value);
  }
  await db.transaction(async (tx) => {
    await lockEditable(tx, viewer, id, "kit");
    const cls = await activeClass(tx, id);
    if (!cls) throw new Error("Choose a class first, so the kit can show what the class can use.");
    const kit = checkKit(picks);
    if (typeof kit === "string") throw new Error(kit);
    await tx
      .delete(inventory)
      .where(and(eq(inventory.characterId, id), isNotNull(inventory.catalogKey), eq(inventory.isMagic, false)));
    if (kit.length === 0) return;
    await tx.insert(inventory).values(
      kit.map(({ key, quantity }) => {
        const item = catalogItem(key)!;
        return {
          characterId: id,
          name: item.name,
          kind: kindFor(item.category),
          quantity,
          encUnits: item.enc,
          catalogKey: item.key,
          location: "carried" as const,
        };
      }),
    );
  });
  refresh(id);
}

/**
 * Takes off the gear a whole kit replaces: price-list items that aren't magic,
 * and the off-list lines a class kit added (`inventory.class_kit`). Magic items,
 * the starting item and anything Jay added stay.
 */
async function clearKit(tx: Tx, id: string) {
  await tx
    .delete(inventory)
    .where(
      and(
        eq(inventory.characterId, id),
        eq(inventory.isMagic, false),
        or(isNotNull(inventory.catalogKey), isNotNull(inventory.classKit)),
      ),
    );
}

/**
 * Replaces the kit with a random basic kit that fits the class (see randomKitKeys).
 * It swaps the price-list items that aren't magic and a class kit's lines
 * (clearKit), so anything Jay added or marked stays. Not a roll: it isn't logged.
 */
async function randomKitImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  await db.transaction(async (tx) => {
    const c = await lockEditable(tx, viewer, id, "random-kit");
    const cls = await activeClass(tx, id);
    if (!cls) throw new Error("Choose a class first, so the kit fits it.");
    const keys = randomKitKeys({ cls, race: c.race, int: c.int });
    await clearKit(tx, id);
    await tx.insert(inventory).values(
      keys.map((key) => {
        const item = catalogItem(key)!;
        return {
          characterId: id,
          name: item.name,
          kind: kindFor(item.category),
          quantity: 1,
          encUnits: item.enc,
          catalogKey: item.key,
          location: "carried" as const,
        };
      }),
    );
  });
  refresh(id);
}

/**
 * Replaces the kit with Jay's kit for one of the character's classes
 * (src/lib/rules/class-kits.ts; an elf may take the kit of either class).
 * Like Random basic kit it swaps the price-list items and an earlier class
 * kit's lines (clearKit). Free, like any starting kit (ruling starting-gold).
 * Not a roll: it isn't logged.
 */
async function takeClassKitImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const kit = str(formData, "kit");
  await db.transaction(async (tx) => {
    await lockEditable(tx, viewer, id, "class-kit");
    const classes = await tx.select({ cls: characterClasses.class }).from(characterClasses).where(eq(characterClasses.characterId, id));
    if (classes.length === 0) throw new Error("Choose a class first, so the kit fits it.");
    if (!isKitClass(kit) || !classes.some((k) => k.cls === kit)) throw new Error("Take the kit of the character's own class.");
    await clearKit(tx, id);
    await tx.insert(inventory).values(kitRows(kit).map((row) => ({ characterId: id, ...row, location: "carried" as const })));
  });
  refresh(id);
}

async function removeItemImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const itemId = str(formData, "itemId");
  await db.transaction(async (tx) => {
    await lockEditable(tx, viewer, id, "remove-item");
    await tx.delete(inventory).where(and(eq(inventory.id, itemId), eq(inventory.characterId, id)));
  });
  refresh(id);
}

/**
 * The player's one starting magic item (src/lib/rules/starting-items.ts; Jay's
 * rulings starting-magic-items and starting-magic-item-list), or none (table
 * decision starting-magic-item-opt-out). A pick that isn't rolled may be
 * changed while the character is in the wizard: the item it added comes off
 * the gear list and the new one goes on. A rolled pick is final.
 */
async function pickStartingItemImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const choice = str(formData, "choice");
  const key = str(formData, "key");
  await db.transaction(async (tx) => {
    const c = await lockEditable(tx, viewer, id, "magic-item");
    const problem = changeProblem({ choice: c.startingItem, rollId: c.startingItemRollId });
    if (problem) throw new Error(problem);
    const classes = await tx.select({ cls: characterClasses.class }).from(characterClasses).where(eq(characterClasses.characterId, id));
    // A rolled pick: the server rolls the whole chain on the DMG tables, and the
    // roll is logged before the item touches the character. It is final.
    let rollId: string | null = null;
    let item;
    if (isStartingChoice(choice) && isRolledChoice(choice)) {
      if (classes.length === 0) throw new Error("Choose a class first, so the item fits it.");
      if (!ROLLED_CHOICES_OPEN[choice as "scroll" | "misc-magic"]) throw new Error(ROLLED_CHOICE_SHUT);
      const rolled = choice === "scroll" ? rollScroll() : rollMiscMagic();
      rollId = await recordRoll(tx, viewer, id, "magic-item", rolled.roll);
      item = rolled.item;
    } else {
      item = planStartingItem(choice, key, wieldersFor(c, classes.map((k) => k.cls)));
      if (typeof item === "string") throw new Error(item);
    }
    if (c.startingItemInventoryId) {
      await tx.delete(inventory).where(and(eq(inventory.id, c.startingItemInventoryId), eq(inventory.characterId, id)));
    }
    // No item when the player opts out (table decision starting-magic-item-opt-out).
    const [row] = item
      ? await tx.insert(inventory).values({ characterId: id, ...item, location: "carried" }).returning({ id: inventory.id })
      : [null];
    await tx
      .update(characters)
      .set({ startingItem: choice, startingItemRollId: rollId, startingItemInventoryId: row?.id ?? null, updatedAt: new Date() })
      .where(eq(characters.id, id));
  });
  refresh(id);
}

async function submitCharacterImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  await db.transaction(async (tx) => {
    const c = await lockEditable(tx, viewer, id, "submit");
    if (c.status !== "draft") throw new Error("Only drafts can be sent to Jay.");
    const rows = await tx.select().from(characterClasses).where(eq(characterClasses.characterId, id));
    const cls = rows.find((k) => k.active)?.class ?? null;
    const missing = [
      ABILITIES.some((ab) => c[ab] === null) && "abilities",
      (!c.race || !cls || !c.alignment) && "race, class and alignment",
      keepsEveryClass(c.race) && rows.length < 2 && "XP for both of the elf's classes (step 2)",
      (rows.length === 0 || rows.some((k) => k.hpMax === null)) && (rows.length > 1 ? "hit points for each class" : "hit points"),
      c.race === "dwarf" && !c.darkSightRollId && "the roll for sight in the dark",
      !c.goldRollId && "starting gold",
    ].filter(Boolean);
    if (missing.length) throw new Error(`Still needed: ${missing.join(", ")}.`);
    // Gear the class can't use may still be carried (Jay's ruling carry-unusable-gear); the sheet flags it.
    await tx.update(characters).set({ status: "submitted", updatedAt: new Date() }).where(eq(characters.id, id));
  });
  await writeAudit(viewer, { action: "character.submitted", characterId: id });
  refresh(id);
  redirect(`/characters/${id}`);
}

async function deleteDraftImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const freedMinions = await db.transaction(async (tx) => {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Unknown character");
    const [c] = await tx
      .select()
      .from(characters)
      .where(and(eq(characters.id, id), isNull(characters.deletedAt)))
      .for("update");
    if (!c) throw new Error("Unknown character");
    if (!can.deleteCharacter(viewer, c)) throw new Error("Players can delete a character only before Jay approves it.");
    // Soft delete: the character's rolls stay visible in the roll log.
    await tx.update(characters).set({ deletedAt: new Date() }).where(eq(characters.id, id));
    // Its minions serve no one now (WW pp. 12-15); each release is audited like one on the sheet.
    const freed = await tx
      .select({ id: characters.id, loyalty: characters.loyalty })
      .from(characters)
      .where(and(eq(characters.masterId, id), isNull(characters.deletedAt)))
      .for("update");
    if (freed.length > 0) {
      await tx.update(characters).set({ masterId: null, loyalty: null, updatedAt: new Date() }).where(eq(characters.masterId, id));
      for (const m of freed) {
        await writeAudit(
          viewer,
          { action: "minion.released", characterId: m.id, before: { masterId: id, master: c.name, loyalty: m.loyalty }, after: { masterId: null, loyalty: null, why: "master deleted" } },
          tx,
        );
      }
    }
    return freed.map((m) => m.id);
  });
  await writeAudit(viewer, { action: "character.deleted", characterId: id });
  for (const m of freedMinions) revalidatePath(`/characters/${m}`);
  refresh(id);
  redirect("/party");
}

export async function saveAbilities(formData: FormData) {
  return guard(formData, saveAbilitiesImpl);
}

export async function saveIdentity(formData: FormData) {
  return guard(formData, saveIdentityImpl);
}

export async function rollHitPoints(formData: FormData) {
  return guard(formData, rollHitPointsImpl);
}

export async function rollGold(formData: FormData) {
  return guard(formData, rollGoldImpl);
}

export async function spendRollGrant(formData: FormData) {
  return guard(formData, spendRollGrantImpl);
}

export async function setKit(formData: FormData) {
  return guard(formData, setKitImpl);
}

export async function randomKit(formData: FormData) {
  return guard(formData, randomKitImpl);
}

export async function takeClassKit(formData: FormData) {
  return guard(formData, takeClassKitImpl);
}

export async function removeItem(formData: FormData) {
  return guard(formData, removeItemImpl);
}

export async function pickStartingItem(formData: FormData) {
  return guard(formData, pickStartingItemImpl);
}

export async function submitCharacter(formData: FormData) {
  return guard(formData, submitCharacterImpl);
}

export async function deleteDraft(formData: FormData) {
  return guard(formData, deleteDraftImpl);
}

/** Same delete from a party card; problems come back to the party page. */
export async function deleteFromParty(formData: FormData) {
  return guard(formData, deleteDraftImpl, "/party");
}

/* ---------- Bringing a character in from a sheet ---------- */

async function uploadSheetImpl(formData: FormData) {
  const viewer = await requireUser();
  if (!can.createCharacter(viewer)) throw new Error("Not allowed");
  const file = formData.get("sheet");
  if (!(file instanceof File) || file.size === 0) throw new Error("Choose your character sheet file first.");
  if (file.size > SHEET_MAX_BYTES) throw new Error("That file is over 8 MB. Try a smaller scan or photo.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffSheetType(bytes);
  if (!type) throw new Error("Upload a PDF, PNG or JPEG of your sheet.");
  const fields = type === "application/pdf" ? await readPdfFields(bytes) : {};
  const [row] = await db
    .insert(sheetUploads)
    .values({
      ownerId: viewer.userId,
      filename: file.name.slice(0, 120) || "sheet",
      contentType: type,
      size: bytes.length,
      data: Buffer.from(bytes),
      fields,
    })
    .returning({ id: sheetUploads.id });
  redirect(`/characters/import/${row.id}`);
}

function wholeNumber(fd: FormData, key: string, label: string, min: number, max: number) {
  const raw = str(fd, key);
  const v = Number(raw);
  if (raw === "" || !Number.isInteger(v) || v < min || v > max) throw new Error(`${label} must be a whole number from ${min} to ${max}.`);
  return v;
}

/**
 * Creates the character from the reviewed sheet and sends it straight to Jay.
 * No dice are rolled or logged: the numbers are the sheet's, Jay checks them
 * against the uploaded file, and every mismatch with the books is a flag.
 */
async function sendImportImpl(formData: FormData) {
  const viewer = await requireUser();
  if (!can.createCharacter(viewer)) throw new Error("Not allowed");
  const uploadId = str(formData, "uploadId");
  if (!/^[0-9a-f-]{36}$/i.test(uploadId)) throw new Error("Unknown upload");

  const name = str(formData, "name").slice(0, 60);
  if (!name) throw new Error("Give the character a name.");
  const race = str(formData, "race") as Race;
  const cls = str(formData, "cls") as CharacterClass;
  const alignment = str(formData, "alignment") as Alignment;
  if (!["human", "dwarf", "elf", "halfling"].includes(race)) throw new Error("Choose one of the four races.");
  if (!["fighting-man", "magic-user", "cleric", "thief"].includes(cls)) throw new Error("Choose a class.");
  if (!["lawful", "neutral", "chaotic"].includes(alignment)) throw new Error("Choose an alignment.");
  const deity = str(formData, "deity").slice(0, 60) || null;
  const scores = Object.fromEntries(
    ABILITIES.map((ab) => [ab, wholeNumber(formData, ab, ab.toUpperCase(), 3, 18)]),
  ) as Record<Ability, number>;
  const xp = wholeNumber(formData, "xp", "XP", 0, 10_000_000);
  const hpMax = wholeNumber(formData, "hpMax", "Maximum hit points", 1, 999);
  const hpCurrent = wholeNumber(formData, "hpCurrent", "Current hit points", -99, 999);
  const coinsGp = wholeNumber(formData, "coinsGp", "Gold", -1_000_000, 10_000_000);
  const coinsSp = wholeNumber(formData, "coinsSp", "Silver", 0, 10_000_000);
  const coinsCp = wholeNumber(formData, "coinsCp", "Copper", 0, 10_000_000);
  const notes = str(formData, "notes").slice(0, NOTES_MAX) || null;

  const items: Omit<typeof inventory.$inferInsert, "characterId">[] = [];
  const rows = Math.min(80, Math.max(0, Math.floor(Number(formData.get("itemRows")) || 0)));
  for (let i = 0; i < rows; i++) {
    const itemName = str(formData, `item${i}`).slice(0, 80);
    if (!itemName) continue;
    const units = str(formData, `units${i}`);
    const encUnits = units === "" ? null : wholeNumber(formData, `units${i}`, `Units for ${itemName}`, 0, 99);
    const isMagic = formData.get(`magic${i}`) === "on";
    const bonus = itemName.match(/\+(\d)\b/);
    const entry = matchCatalog(itemName);
    items.push({
      name: itemName,
      kind: entry?.category === "weapon" ? "Weapon" : entry?.category === "armor" ? "Armor" : "Gear",
      quantity: 1,
      encUnits,
      catalogKey: entry?.key ?? null,
      isMagic,
      magicBonus: isMagic && bonus ? Number(bonus[1]) : null,
      location: "carried" as const,
    });
  }

  const done = await db.transaction(async (tx) => {
    const [upload] = await tx
      .select()
      .from(sheetUploads)
      .where(and(eq(sheetUploads.id, uploadId), eq(sheetUploads.ownerId, viewer.userId)))
      .for("update");
    if (!upload) throw new Error("Unknown upload");
    if (upload.characterId) throw new Error("This sheet was already sent to Jay.");

    const sheet = draftFromFields(upload.fields);
    const flags = importFlags({ race, cls, alignment, xp, scores, hpCurrent, hpMax, coinsGp, items }, sheet.written);
    const changed = changedFromSheet([
      { label: "Name", sheet: sheet.name, entered: name },
      { label: "Race", sheet: sheet.race, entered: race },
      { label: "Class", sheet: sheet.cls, entered: cls },
      { label: "Alignment", sheet: sheet.alignment, entered: alignment },
      { label: "XP", sheet: sheet.xp, entered: xp },
      ...ABILITIES.map((ab) => ({ label: ab.toUpperCase(), sheet: sheet.scores[ab], entered: scores[ab] })),
      { label: "Maximum hit points", sheet: sheet.hpMax, entered: hpMax },
      { label: "Current hit points", sheet: sheet.hpCurrent, entered: hpCurrent },
      { label: "Gold", sheet: sheet.coinsGp, entered: coinsGp },
    ]);
    if (changed) flags.push(changed);
    if (Object.keys(upload.fields).length === 0) {
      flags.push({
        title: "Typed in by the player",
        body: "The uploaded file had no form fields to read, so every number was entered by hand. Check them against the file.",
        source: "Uploaded sheet",
      });
    }

    const [c] = await tx
      .insert(characters)
      .values({
        ownerId: viewer.userId,
        name,
        race,
        alignment,
        status: "submitted",
        ...scores,
        coinsGp,
        coinsSp,
        coinsCp,
        deity,
        notes,
        source: "sheet-import",
        importFlags: flags,
      })
      .returning({ id: characters.id });
    // The sheet's hit points already cover the level its XP reached. The trigger
    // copies them to the character. An elf's other class is added by Jay (import flag).
    await tx
      .insert(characterClasses)
      .values({ characterId: c.id, class: cls, xp, baseHpLevel: levelFor(cls, xp).level, hpMax, hpCurrent });
    if (items.length) await tx.insert(inventory).values(items.map((it) => ({ characterId: c.id, ...it })));
    await tx.update(sheetUploads).set({ characterId: c.id }).where(eq(sheetUploads.id, uploadId));
    return { id: c.id, flagCount: flags.length };
  });

  await writeAudit(viewer, {
    action: "character.imported",
    characterId: done.id,
    after: { name, source: "sheet-import", uploadId, flags: done.flagCount },
  });
  refresh(done.id);
  redirect(`/characters/${done.id}`);
}

export async function uploadSheet(formData: FormData) {
  return guard(formData, uploadSheetImpl, "/characters/import");
}

export async function sendImport(formData: FormData) {
  const back = `/characters/import/${encodeURIComponent(str(formData, "uploadId"))}`;
  return guard(formData, sendImportImpl, back);
}

/* ---------- Jay (GM) and admin ---------- */

export async function approveCharacter(formData: FormData) {
  const viewer = await requireStaff();
  const id = str(formData, "id");
  const [c] = await db.select({ status: characters.status }).from(characters).where(eq(characters.id, id));
  if (!c || c.status !== "submitted") throw new Error("Only submitted characters can be approved.");
  await db.update(characters).set({ status: "approved", updatedAt: new Date() }).where(eq(characters.id, id));
  await writeAudit(viewer, { action: "character.approved", characterId: id, before: { status: c.status }, after: { status: "approved" } });
  refresh(id);
}

export async function returnToPlayer(formData: FormData) {
  const viewer = await requireStaff();
  const id = str(formData, "id");
  const note = str(formData, "note").slice(0, 300) || null;
  const [c] = await db.select({ status: characters.status }).from(characters).where(eq(characters.id, id));
  if (!c || (c.status !== "submitted" && c.status !== "approved")) throw new Error("Nothing to return.");
  await db.update(characters).set({ status: "draft", updatedAt: new Date() }).where(eq(characters.id, id));
  await writeAudit(viewer, { action: "character.returned", characterId: id, before: { status: c.status }, after: { status: "draft", note } });
  refresh(id);
}

export async function grantReroll(formData: FormData) {
  const viewer = await requireStaff();
  const id = str(formData, "id");
  const purpose = str(formData, "purpose") as "abilities" | "hp" | "gold";
  const reason = str(formData, "reason").slice(0, 200) || null;
  if (!["abilities", "hp", "gold"].includes(purpose)) throw new Error("Unknown roll");
  const [c] = await db.select({ id: characters.id }).from(characters).where(and(eq(characters.id, id), isNull(characters.deletedAt)));
  if (!c) throw new Error("Unknown character");
  if (purpose !== "gold") await refuseAfterLevelUp(db, id);
  await db.insert(rollGrants).values({ characterId: id, purpose, grantedBy: viewer.userId, reason });
  await writeAudit(viewer, { action: "roll.regrant", characterId: id, after: { purpose, reason } });
  refresh(id);
}

/* ---------- Experience and levels ---------- */

const XP_STATUSES = new Set(["submitted", "approved"]);

/**
 * Rolls the hit die for the next level the XP has reached (WW p. 6), for the
 * owner or staff. The roll is logged first; its gain, at least 1 (Jay's ruling
 * hit-die-floor), is added to maximum hit points, and current hit points rise
 * by the same amount (Jay's ruling level-hp-current). From 10th level the gain
 * is a fixed amount with no roll (WW pp. 7-9). A neutral cleric's 4th level
 * waits until the cleric chooses Law or Chaos (Jay's ruling neutral-cleric-fourth).
 * The hit points are the class's own: an elf keeps them per class (WW p. 10).
 */
async function rollLevelHpImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const classId = str(formData, "classId");
  const rolled = await db.transaction(async (tx) => {
    const [c] = await tx
      .select()
      .from(characters)
      .where(and(eq(characters.id, id), isNull(characters.deletedAt)))
      .for("update");
    if (!c) throw new Error("Unknown character");
    if (!can.editPlayState(viewer, c)) throw new Error("Only the player or Jay can roll for this character.");
    if (!XP_STATUSES.has(c.status)) throw new Error("Hit points for new levels are rolled once the character is with Jay.");
    if (c.con === null) throw new Error("This character has no Constitution yet.");
    const [k] = await tx
      .select()
      .from(characterClasses)
      .where(and(eq(characterClasses.id, classId), eq(characterClasses.characterId, id)));
    if (!k) throw new Error("Unknown class");
    if (k.hpMax === null) throw new Error(`Roll the ${CLASS_NAMES[k.class]}'s 1st-level hit points first.`);
    const done = await tx
      .select({ level: hitDice.level })
      .from(hitDice)
      .where(and(eq(hitDice.characterId, id), eq(hitDice.class, k.class), isNull(hitDice.lostAt)));
    const counted = countedHpLevel(true, k.baseHpLevel, done.map((d) => d.level));
    const [level] = levelsToRoll(c.race, k.class, k.xp, counted);
    if (!level) throw new Error("There is no new level to roll hit points for.");
    const blocked = neutralClericBlocked(k.class, c.alignment, level);
    if (blocked) throw new Error(blocked);
    let gain: number;
    let rollId: string | null = null;
    if (fixedHpLevel(level)) {
      gain = NAME_LEVEL_HP[k.class];
    } else {
      // Constitution changed for a time counts (table decision temporary-scores).
      const con = bonusScores(c, await openTempChanges([c.id], tx)).con ?? c.con;
      const roll = rollLevelHp(k.class, abilityModifier(con), level);
      rollId = await recordRoll(tx, viewer, id, "level-hp", roll);
      gain = roll.gain;
    }
    await tx.insert(hitDice).values({ characterId: id, class: k.class, level, rollId, gain });
    await tx
      .update(characterClasses)
      .set({ hpMax: k.hpMax + gain, hpCurrent: (k.hpCurrent ?? k.hpMax) + gain })
      .where(eq(characterClasses.id, k.id));
    await tx.update(characters).set({ updatedAt: new Date() }).where(eq(characters.id, id));
    return { ownerId: c.ownerId, cls: k.class, level, gain, hpMax: k.hpMax };
  });
  if (rolled.ownerId !== viewer.userId) {
    await writeAudit(viewer, {
      action: "character.level_hp_rolled",
      characterId: id,
      before: { hpMax: rolled.hpMax },
      after: { class: rolled.cls, level: rolled.level, gain: rolled.gain },
    });
  }
  refresh(id);
}

/**
 * Taking back levels given by mistake (no level drain in this campaign; see
 * src/lib/rules/drain.ts): Jay sets a lower XP for one class. Every level
 * above the new one loses its hit die: the die is marked lost (the roll stays
 * in the log) and its gain comes off maximum hit points. Levels an imported
 * sheet brought in have no die on record, so Jay enters the hit points they
 * gave. Current hit points stay as they are.
 */
async function drainLevelsImpl(formData: FormData) {
  const viewer = await requireUser();
  if (!can.drainLevels(viewer)) throw new Error("Only Jay or an admin can take levels away.");
  const id = str(formData, "id");
  const classId = str(formData, "classId");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(classId)) throw new Error("Unknown character");
  const newXp = wholeNumber(formData, "xp", "New XP", 0, 10_000_000);
  const hpRaw = str(formData, "hpLost");
  const untrackedHpLost = hpRaw === "" ? null : wholeNumber(formData, "hpLost", "Hit points lost", 0, 999);
  const reason = str(formData, "reason").slice(0, 200);
  if (!reason) throw new Error("Give a reason, for example what was entered wrong. It goes in the audit log.");

  const change = await db.transaction(async (tx) => {
    const [c] = await tx
      .select()
      .from(characters)
      .where(and(eq(characters.id, id), isNull(characters.deletedAt)))
      .for("update");
    if (!c) throw new Error("Unknown character");
    if (!XP_STATUSES.has(c.status)) throw new Error("Levels are taken away from submitted or approved characters.");
    const [k] = await tx
      .select()
      .from(characterClasses)
      .where(and(eq(characterClasses.id, classId), eq(characterClasses.characterId, id)));
    if (!k) throw new Error("Unknown class");
    if (k.hpMax === null) throw new Error(`The ${CLASS_NAMES[k.class]} has no hit points yet.`);
    const dice = await tx
      .select({ id: hitDice.id, level: hitDice.level, gain: hitDice.gain })
      .from(hitDice)
      .where(and(eq(hitDice.characterId, id), eq(hitDice.class, k.class), isNull(hitDice.lostAt)));
    const plan = planDrain({
      race: c.race,
      cls: k.class,
      xp: k.xp,
      baseHpLevel: k.baseHpLevel,
      dice,
      hpMax: k.hpMax,
      newXp,
      untrackedHpLost,
    });
    if (typeof plan === "string") throw new Error(plan);
    const now = new Date();
    for (const d of plan.lostDice) await tx.update(hitDice).set({ lostAt: now }).where(eq(hitDice.id, d.id));
    await tx
      .update(characterClasses)
      .set({ xp: newXp, baseHpLevel: plan.newBaseHpLevel, hpMax: plan.newHpMax })
      .where(eq(characterClasses.id, k.id));
    await tx.update(characters).set({ updatedAt: now }).where(eq(characters.id, id));
    return { cls: k.class, xp: k.xp, hpMax: k.hpMax, plan };
  });
  await writeAudit(viewer, {
    action: "character.levels_lost",
    characterId: id,
    before: { class: change.cls, xp: change.xp, level: change.plan.fromLevel, hpMax: change.hpMax },
    after: {
      class: change.cls,
      xp: newXp,
      level: change.plan.toLevel,
      hpMax: change.plan.newHpMax,
      diceLost: change.plan.lostDice.map((d) => ({ level: d.level, gain: d.gain })),
      sheetLevelsLost: change.plan.untrackedLevels,
      sheetHpLost: change.plan.untrackedLevels.length > 0 ? untrackedHpLost : null,
      reason,
    },
  });
  refresh(id);
}

export async function drainLevels(formData: FormData) {
  return guard(formData, drainLevelsImpl, sheetPath(formData));
}

/**
 * An elf switches to its other class (WW p. 10: "anytime he is able to safely
 * rest, meditate, and perform the proper ritual"; the vault records the switch
 * and doesn't police when). From then on the other class's own XP, hit points,
 * saving throw and to hit apply, and XP from the adventure goes to it (table
 * decision elf-starting-xp). The player on an approved character, Jay and
 * admins on submitted ones too. Always audited, so Jay sees which class played.
 */
async function switchClassImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const classId = str(formData, "classId");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(classId)) throw new Error("Unknown character");
  const change = await db.transaction(async (tx) => {
    const [c] = await tx
      .select()
      .from(characters)
      .where(and(eq(characters.id, id), isNull(characters.deletedAt)))
      .for("update");
    if (!c) throw new Error("Unknown character");
    if (!can.editPlayState(viewer, c)) throw new Error("Only the player or Jay can switch this character's class.");
    const staff = can.approve(viewer);
    if (!playStateOpen(c.status, staff)) {
      throw new Error(
        staff
          ? "An elf switches class on the sheet once it is submitted. A draft picks the class it begins in at step 2."
          : "You can switch class once Jay approves the character.",
      );
    }
    const rows = await tx.select().from(characterClasses).where(eq(characterClasses.characterId, id));
    const problem = switchProblem(c.race, rows, classId);
    if (problem) throw new Error(problem);
    const from = rows.find((k) => k.active)?.class ?? null;
    const to = rows.find((k) => k.id === classId)!.class;
    // One active class per character (unique index): clear the old one first.
    await tx
      .update(characterClasses)
      .set({ active: false })
      .where(and(eq(characterClasses.characterId, id), eq(characterClasses.active, true)));
    await tx.update(characterClasses).set({ active: true }).where(eq(characterClasses.id, classId));
    await tx.update(characters).set({ updatedAt: new Date() }).where(eq(characters.id, id));
    return { from, to };
  });
  await writeAudit(viewer, { action: "character.class_switched", characterId: id, before: { class: change.from }, after: { class: change.to } });
  refresh(id);
}

export async function switchClass(formData: FormData) {
  return guard(formData, switchClassImpl, sheetPath(formData));
}

const sheetPath = (fd: FormData) => `/characters/${encodeURIComponent(str(fd, "id"))}`;

export async function rollLevelHitPoints(formData: FormData) {
  return guard(formData, rollLevelHpImpl, sheetPath(formData));
}

export async function rollDarkSightOnSheet(formData: FormData) {
  return guard(formData, rollDarkSightImpl, sheetPath(formData));
}
