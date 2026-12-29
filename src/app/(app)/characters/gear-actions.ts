"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { characters, inventory, storedSpellEvents } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { recordChange } from "@/lib/history";
import { can } from "@/lib/roles";
import { checkAddCatalogMany, checkCustomItem, checkQuantity, ITEM_MAX_QUANTITY, kindFor } from "@/lib/rules/equipment";
import { lostWithItem, LOST_WITH_ITEM_NOTE, slotStates } from "@/lib/rules/staff";
import { afterUse, countFor, piecesLeft, supplyOf, type Count, type Supply } from "@/lib/rules/supplies";
import { requireUser, type CurrentUser } from "@/lib/session";

/**
 * Editing gear on the character sheet: add items ticked on the price list
 * (WW p. 17), add other items, change a quantity, use up supplies (WW p. 17
 * packs, src/lib/rules/supplies.ts), remove. The owner can edit their own
 * characters; Jay and admins can edit any (can.editGear). Coins don't change.
 */

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Item = typeof inventory.$inferSelect;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const UUID = /^[0-9a-f-]{36}$/i;

/**
 * What a gear form gets back: the rule problem to show next to it, or null.
 * `at` changes on every reply so a form can tell a fresh success apart.
 */
export type GearResult = { error: string | null; at: number };

async function guard(formData: FormData, impl: (fd: FormData) => Promise<void>): Promise<GearResult> {
  try {
    await impl(formData);
    return { error: null, at: Date.now() };
  } catch (e) {
    unstable_rethrow(e);
    const msg = e instanceof Error ? e.message : "Something went wrong.";
    return { error: msg.slice(0, 200), at: Date.now() };
  }
}

/** Locks the character row and checks the viewer may change its gear. */
async function lockForGear(tx: Tx, viewer: CurrentUser, id: string) {
  if (!UUID.test(id)) throw new Error("Unknown character");
  const [c] = await tx
    .select()
    .from(characters)
    .where(and(eq(characters.id, id), isNull(characters.deletedAt)))
    .for("update");
  if (!c) throw new Error("Unknown character");
  if (!can.editGear(viewer, c)) throw new Error("Only the player or Jay can change this character's gear.");
  return c;
}

async function findItem(tx: Tx, id: string, itemId: string) {
  if (!UUID.test(itemId)) throw new Error("That item isn't on this character.");
  const [item] = await tx
    .select()
    .from(inventory)
    .where(and(eq(inventory.id, itemId), eq(inventory.characterId, id)));
  if (!item) throw new Error("That item isn't on this character.");
  return item;
}

const snapshot = (i: Pick<Item, "name" | "quantity" | "encUnits" | "catalogKey" | "isMagic" | "location"> & { used?: number }) => ({
  name: i.name,
  quantity: i.quantity,
  used: i.used ?? 0,
  encUnits: i.encUnits,
  catalogKey: i.catalogKey,
  isMagic: i.isMagic,
  location: i.location,
});

/** Every GM and admin action is audited; a player's changes to their own gear are not. */
async function audit(viewer: CurrentUser, action: string, characterId: string, before: unknown, after: unknown) {
  if (viewer.role === "player") return;
  await writeAudit(viewer, { action, characterId, before, after });
}

function done(id: string) {
  revalidatePath(`/characters/${id}`);
  revalidatePath(`/characters/${id}/build`);
}

function wholeNumber(fd: FormData, key: string): number {
  const raw = str(fd, key);
  return raw === "" ? NaN : Number(raw);
}

/** The `qty:<key>` fields of the price-list dialog, as a key to quantity map. */
function picksFrom(fd: FormData): Map<string, number> {
  const picks = new Map<string, number>();
  for (const [name, value] of fd) {
    if (name.startsWith("qty:")) picks.set(name.slice(4), Number(value));
  }
  return picks;
}

/**
 * Adds the items ticked on the price list (WW p. 17), all or none. An item
 * already carried as a plain stack goes up in quantity instead of making a
 * second row.
 */
async function addCatalogItemsImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const changes = await db.transaction(async (tx) => {
    await lockForGear(tx, viewer, id);
    const checked = checkAddCatalogMany(picksFrom(formData));
    if (typeof checked === "string") throw new Error(checked);
    const out: { before: ReturnType<typeof snapshot> | null; after: ReturnType<typeof snapshot> }[] = [];
    for (const { item, quantity } of checked) {
      const [same] = await tx
        .select()
        .from(inventory)
        .where(
          and(
            eq(inventory.characterId, id),
            eq(inventory.catalogKey, item.key),
            eq(inventory.isMagic, false),
            eq(inventory.location, "carried"),
          ),
        )
        .limit(1);
      if (same) {
        const total = same.quantity + quantity;
        if (total > ITEM_MAX_QUANTITY) throw new Error(`That would make ${total} ${item.name}; the most is ${ITEM_MAX_QUANTITY}.`);
        await tx.update(inventory).set({ quantity: total }).where(eq(inventory.id, same.id));
        out.push({ before: snapshot(same), after: snapshot({ ...same, quantity: total }) });
        continue;
      }
      const row = {
        characterId: id,
        name: item.name,
        kind: kindFor(item.category),
        quantity,
        encUnits: item.enc,
        catalogKey: item.key,
        location: "carried" as const,
      };
      await tx.insert(inventory).values(row);
      out.push({ before: null, after: snapshot({ ...row, isMagic: false }) });
    }
    return out;
  });
  for (const c of changes) await audit(viewer, "gear.added", id, c.before, c.after);
  done(id);
}

/** Adds an item that isn't on the price list. A blank weight stays unknown (never guessed). */
async function addCustomItemImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const unitsRaw = str(formData, "units");
  const after = await db.transaction(async (tx) => {
    await lockForGear(tx, viewer, id);
    const checked = checkCustomItem(
      {
        name: str(formData, "name"),
        quantity: wholeNumber(formData, "quantity"),
        units: unitsRaw === "" ? null : Number(unitsRaw),
        isMagic: formData.get("magic") === "on",
      },
      can.markMagic(viewer),
    );
    if (typeof checked === "string") throw new Error(checked);
    const row = {
      characterId: id,
      name: checked.name,
      kind: "Gear",
      quantity: checked.quantity,
      encUnits: checked.units,
      isMagic: checked.isMagic,
      catalogKey: null,
      location: "carried" as const,
      consumable: formData.get("consumable") === "on",
    };
    await tx.insert(inventory).values(row);
    return snapshot(row);
  });
  await audit(viewer, "gear.added", id, null, after);
  done(id);
}

/**
 * Sets a quantity, or steps it by one (`step` = "1" or "-1"). Stepping below 1 is refused; use Remove.
 * A supply sold in packs (WW p. 17) is counted in pieces here: the form says
 * so with `counts` = "pieces", and the number is the pieces left.
 */
async function setItemQuantityImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const result = await db.transaction(async (tx) => {
    await lockForGear(tx, viewer, id);
    const item = await findItem(tx, id, str(formData, "itemId"));
    const step = str(formData, "step");
    const stepping = step === "1" || step === "-1";
    const supply = supplyOf(item);
    if (supply && supply.size > 1) {
      if (str(formData, "counts") !== "pieces") throw new Error("This item is counted by the piece now. Reload the page.");
      const left = piecesLeft(item, supply);
      const wanted = stepping ? left + Number(step) : wholeNumber(formData, "quantity");
      if (wanted < 1) throw new Error("Keep at least 1, or remove the item.");
      const count = countFor(supply, wanted);
      if (typeof count === "string") throw new Error(count);
      if ("remove" in count || wanted === left) return null;
      await tx.update(inventory).set(count).where(eq(inventory.id, item.id));
      return { before: snapshot(item), after: snapshot({ ...item, ...count }) };
    }
    const wanted = stepping ? item.quantity + Number(step) : wholeNumber(formData, "quantity");
    const quantity = checkQuantity(wanted);
    if (typeof quantity === "string") throw new Error(quantity);
    if (quantity === item.quantity) return null;
    await tx.update(inventory).set({ quantity }).where(eq(inventory.id, item.id));
    return { before: snapshot(item), after: snapshot({ ...item, quantity }) };
  });
  if (result) await audit(viewer, "gear.quantity", id, result.before, result.after);
  done(id);
}

/**
 * Writes a supply's new count, or removes the item when the last piece is
 * gone, and puts the change on the sheet's history so it can be undone
 * (src/lib/rules/history.ts). A removed item keeps its row there to come back.
 */
async function applyCount(tx: Tx, viewer: CurrentUser, id: string, item: Item, supply: Supply, count: Count) {
  const from = { quantity: item.quantity, used: item.used, left: piecesLeft(item, supply) };
  if ("remove" in count) {
    await voidSpellsStoredIn(tx, viewer, id, item.id);
    await tx.delete(inventory).where(eq(inventory.id, item.id));
    await recordChange(tx, viewer.userId, id, { kind: "supply", itemId: item.id, name: item.name, from, to: null, row: { ...item } });
    return { before: snapshot(item), after: null };
  }
  await tx.update(inventory).set(count).where(eq(inventory.id, item.id));
  await recordChange(tx, viewer.userId, id, {
    kind: "supply",
    itemId: item.id,
    name: item.name,
    from,
    to: { ...count, left: piecesLeft(count, supply) },
    row: null,
  });
  return { before: snapshot(item), after: snapshot({ ...item, ...count }) };
}

/**
 * Uses pieces of a supply (`n`, 1 or more), or puts them back (`back` = "on"),
 * as the player says: the books don't say how fast anything is used up. Using
 * the last one removes the item (WW p. 17 packs, src/lib/rules/supplies.ts).
 */
async function useItemImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const n = wholeNumber(formData, "n");
  if (!Number.isInteger(n) || n < 1) throw new Error("Give a whole number, 1 or more.");
  const signed = formData.get("back") === "on" ? -n : n;
  const result = await db.transaction(async (tx) => {
    await lockForGear(tx, viewer, id);
    const item = await findItem(tx, id, str(formData, "itemId"));
    const supply = supplyOf(item);
    if (!supply) throw new Error("That item isn't marked as used up in play.");
    const count = afterUse(item, supply, signed);
    if (typeof count === "string") throw new Error(count);
    return applyCount(tx, viewer, id, item, supply, count);
  });
  await audit(viewer, "gear.used", id, result.before, result.after);
  done(id);
}

/** Sets the pieces left of a supply; 0 removes the item. */
async function setItemLeftImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const left = wholeNumber(formData, "left");
  const result = await db.transaction(async (tx) => {
    await lockForGear(tx, viewer, id);
    const item = await findItem(tx, id, str(formData, "itemId"));
    const supply = supplyOf(item);
    if (!supply) throw new Error("That item isn't marked as used up in play.");
    if (left === piecesLeft(item, supply)) return null;
    const count = countFor(supply, left);
    if (typeof count === "string") throw new Error(count);
    return applyCount(tx, viewer, id, item, supply, count);
  });
  if (result) await audit(viewer, "gear.used", id, result.before, result.after);
  done(id);
}

/**
 * Marks an item off the price list as used up in play, or not (`consumable` =
 * "on" or "off"). Price-list items are fixed by SUPPLIES (WW p. 17).
 */
async function setItemConsumableImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const value = str(formData, "consumable");
  if (value !== "on" && value !== "off") throw new Error("Choose used up or not.");
  const consumable = value === "on";
  const result = await db.transaction(async (tx) => {
    await lockForGear(tx, viewer, id);
    const item = await findItem(tx, id, str(formData, "itemId"));
    if (item.catalogKey) throw new Error("Price-list items are counted as the price list sells them.");
    if (item.consumable === consumable) return null;
    await tx.update(inventory).set({ consumable }).where(eq(inventory.id, item.id));
    return { before: { ...snapshot(item), consumable: item.consumable }, after: { ...snapshot(item), consumable } };
  });
  if (result) await audit(viewer, "gear.consumable", id, result.before, result.after);
  done(id);
}

/** Jay or an admin marks an item magic or plain again (`magic` = "on" or "off"). */
async function setItemMagicImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const magic = str(formData, "magic");
  if (magic !== "on" && magic !== "off") throw new Error("Choose magic or not magic.");
  const isMagic = magic === "on";
  const result = await db.transaction(async (tx) => {
    await lockForGear(tx, viewer, id);
    if (!can.markMagic(viewer)) throw new Error("Only Jay can mark an item as magic.");
    const item = await findItem(tx, id, str(formData, "itemId"));
    if (item.isMagic === isMagic) return null;
    await tx.update(inventory).set({ isMagic }).where(eq(inventory.id, item.id));
    return { before: snapshot(item), after: snapshot({ ...item, isMagic }) };
  });
  if (result) await audit(viewer, "gear.magic", id, result.before, result.after);
  done(id);
}

/**
 * Carries an item again or sets it down (`carried` = "on" or "off"). Only
 * carried items count toward encumbrance (WW p. 16). One set down is
 * "stashed"; one on the mount comes back as carried.
 */
async function setItemCarriedImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const carried = str(formData, "carried");
  if (carried !== "on" && carried !== "off") throw new Error("Choose carried or not carried.");
  const result = await db.transaction(async (tx) => {
    await lockForGear(tx, viewer, id);
    const item = await findItem(tx, id, str(formData, "itemId"));
    if ((item.location === "carried") === (carried === "on")) return null;
    const location = carried === "on" ? ("carried" as const) : ("stashed" as const);
    await tx.update(inventory).set({ location }).where(eq(inventory.id, item.id));
    return { before: snapshot(item), after: snapshot({ ...item, location }) };
  });
  if (result) await audit(viewer, "gear.location", id, result.before, result.after);
  done(id);
}

/**
 * Jay's ruling "staff-loss" (17 Nov 2026): spells stored in a staff or wand
 * are lost with it. When the item leaves the character's gear, each slot it
 * held is voided (an insert-only event, audited like any void).
 */
async function voidSpellsStoredIn(tx: Tx, viewer: CurrentUser, characterId: string, itemId: string) {
  const events = await tx.select().from(storedSpellEvents).where(eq(storedSpellEvents.characterId, characterId));
  for (const s of lostWithItem(slotStates(events), itemId)) {
    await tx.insert(storedSpellEvents).values({
      characterId,
      inventoryId: itemId,
      slot: s.slot,
      spell: s.spell!,
      action: "void",
      actorId: viewer.userId,
      note: LOST_WITH_ITEM_NOTE,
    });
    await writeAudit(
      viewer,
      { action: "staff.void", characterId, after: { slot: s.slot, spell: s.spell, inventoryId: itemId, note: LOST_WITH_ITEM_NOTE } },
      tx,
    );
  }
}

async function deleteItemImpl(formData: FormData) {
  const viewer = await requireUser();
  const id = str(formData, "id");
  const before = await db.transaction(async (tx) => {
    await lockForGear(tx, viewer, id);
    const item = await findItem(tx, id, str(formData, "itemId"));
    await voidSpellsStoredIn(tx, viewer, id, item.id);
    await tx.delete(inventory).where(eq(inventory.id, item.id));
    return snapshot(item);
  });
  await audit(viewer, "gear.removed", id, before, null);
  done(id);
}

export async function addCatalogItems(_prev: GearResult, formData: FormData): Promise<GearResult> {
  return guard(formData, addCatalogItemsImpl);
}

export async function addCustomItem(_prev: GearResult, formData: FormData): Promise<GearResult> {
  return guard(formData, addCustomItemImpl);
}

export async function setItemQuantity(_prev: GearResult, formData: FormData): Promise<GearResult> {
  return guard(formData, setItemQuantityImpl);
}

export async function useItem(_prev: GearResult, formData: FormData): Promise<GearResult> {
  return guard(formData, useItemImpl);
}

export async function setItemLeft(_prev: GearResult, formData: FormData): Promise<GearResult> {
  return guard(formData, setItemLeftImpl);
}

export async function setItemConsumable(_prev: GearResult, formData: FormData): Promise<GearResult> {
  return guard(formData, setItemConsumableImpl);
}

export async function setItemMagic(_prev: GearResult, formData: FormData): Promise<GearResult> {
  return guard(formData, setItemMagicImpl);
}

export async function setItemCarried(_prev: GearResult, formData: FormData): Promise<GearResult> {
  return guard(formData, setItemCarriedImpl);
}

export async function deleteItem(_prev: GearResult, formData: FormData): Promise<GearResult> {
  return guard(formData, deleteItemImpl);
}
