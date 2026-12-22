"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { Panel } from "@/components/ui";
import { gearGroups, type GearGroup } from "@/lib/gear-groups";
import { bandFor, carriedUnits, unknownUnitItems } from "@/lib/rules/encumbrance";
import { ITEM_MAX_QUANTITY, ITEM_MAX_UNITS, ITEM_NAME_MAX } from "@/lib/rules/equipment";
import { maxPieces, piecesLeft, rowLabel, type Supply } from "@/lib/rules/supplies";
import type { WeaponView } from "@/lib/rules/weapons";
import {
  addCatalogItems,
  addCustomItem,
  deleteItem,
  setItemCarried,
  setItemConsumable,
  setItemMagic,
  setItemQuantity,
  type GearResult,
} from "../gear-actions";
import { PickedFields, pickedTotals, PriceListRows, PriceSearch, type PriceRow } from "../PriceList";
import { UseButton } from "./SupplyUse";
import { WeaponName } from "./WeaponWindow";

export type GearItem = {
  id: string;
  name: string;
  /** `inventory.kind`: Weapon, Armor or Gear. Picks the item's group. */
  kind: string;
  quantity: number;
  encUnits: number | null;
  isMagic: boolean;
  location: string;
  /** The staff or wand that stores spells (WW p. 7), set on the Spell staff card. */
  isSpellFocus: boolean;
  /** Set when the class can't use the price-list item (classAllows). It may still carry it. */
  warn: string | null;
  notes: string | null;
  /** The item the character picked to start with (src/lib/rules/starting-items.ts). */
  starting: boolean;
  /** A carried weapon on WW p. 21: its name opens the weapon window. */
  weapon: WeaponView | null;
  /** Set when the item is used up in play (src/lib/rules/supplies.ts): it is counted by the piece. */
  supply: Supply | null;
  /** Pieces used from the opened pack (`inventory.used`). */
  used: number;
  /** Off the price list, so the player says whether it is used up (`inventory.consumable`). */
  offList: boolean;
};

const idle: GearResult = { error: null, at: 0 };
const inputCls = "min-h-11 min-w-0 rounded-xl border border-line-2 bg-ink px-3 text-[15px] text-parchment";
const plainButton = "min-h-11 rounded-xl border border-line-2 px-4 text-sm font-semibold text-soft hover:border-lime";
const limeButton = "min-h-11 rounded-xl bg-lime px-4 text-sm font-semibold text-lime-ink hover:brightness-110 disabled:opacity-60";
/**
 * The add forms submit through a transition rather than `<form action>`, so
 * React doesn't reset the form afterwards and what was typed or ticked stays
 * after a problem.
 */
const submitWith = (action: (fd: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const fd = new FormData(e.currentTarget);
  startTransition(() => action(fd));
};

const units = (n: number) => `${n} unit${n === 1 ? "" : "s"}`;

function Problem({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="rounded-lg border border-ember-edge bg-ember-wash px-3 py-2 text-sm text-ember">
      {text}
    </p>
  );
}

/** Carried weight of a row, as the encumbrance total counts it (magic counts 0, campaign ruling). Blank when not carried. */
function rowUnits(i: GearItem) {
  if (i.location !== "carried") return "";
  if (i.isMagic) return "0";
  if (i.encUnits === null) return "?";
  return String(i.encUnits * i.quantity);
}

/** A group's units, beside its title, so the number column explains itself. */
function groupUnits(g: GearGroup<GearItem>) {
  if (g.key === "elsewhere") return "not counted";
  return `${g.floor ? "at least " : ""}${units(g.units)}`;
}

/**
 * The Gear panel on the character sheet, a full-width row. Everyone sees the
 * list, grouped into weapons, armor and gear; the groups flow into two or
 * three columns as the screen widens, each column about as wide as a phone.
 * The player who owns the character, Jay and admins get a Carried switch on
 * each item (only carried gear counts, WW p. 16) and an Edit button
 * (can.editGear): adding sits at the top, and each item gets its quantity and
 * a remove button on its own row.
 */
export function GearPanel({
  id,
  items,
  catalog,
  canEdit,
  staff,
}: {
  id: string;
  items: GearItem[];
  catalog: PriceRow[];
  canEdit: boolean;
  staff: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const groups = gearGroups(items);

  return (
    <Panel
      title={`Gear · ${items.length}`}
      className="min-w-0"
      aside={
        canEdit && (
          <button
            type="button"
            onClick={() => setEditing((e) => !e)}
            aria-expanded={editing}
            className={`min-h-9 rounded-lg px-3 text-[13px] font-semibold ${
              editing ? "bg-lime text-lime-ink" : "border border-line-2 text-soft hover:border-lime"
            }`}
          >
            {editing ? "Done" : "Edit gear"}
          </button>
        )
      }
    >
      {editing && <AddBar id={id} catalog={catalog} items={items} staff={staff} />}

      {items.length === 0 ? (
        <p className="text-sm text-muted">Nothing carried.</p>
      ) : (
        // Newspaper columns: a long group carries on in the next column; a row or a heading never splits.
        <div className="gap-x-10 md:columns-2 xl:columns-3">
          {groups.map((g) => (
            <section key={g.key} aria-labelledby={`gear-${g.key}-${id}`} className="mt-4 first:mt-0">
              <h3
                id={`gear-${g.key}-${id}`}
                className="flex break-inside-avoid break-after-avoid items-baseline justify-between gap-3 border-b border-rule pb-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-subtle"
              >
                <span>{g.title}</span>
                <span className="font-normal normal-case tracking-normal">{groupUnits(g)}</span>
              </h3>
              <ul className="divide-y divide-rule">
                {g.items.map((i) =>
                  editing ? (
                    <EditRow key={i.id} characterId={id} item={i} staff={staff} />
                  ) : (
                    <ViewRow key={i.id} characterId={id} item={i} canEdit={canEdit} />
                  ),
                )}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Panel>
  );
}

function ItemMeta({ item }: { item: GearItem }) {
  return (
    <>
      {item.isMagic && <span className="text-xs text-lime">Magic: counts 0</span>}
      {item.starting && <span className="text-xs text-subtle">Starting item (Jay&apos;s ruling)</span>}
      {item.notes && <span className="text-xs text-muted">{item.notes}</span>}
      {item.isSpellFocus && <span className="text-xs text-lime">Spell focus: stores spells</span>}
      {item.location !== "carried" && <span className="text-xs text-subtle">{item.location === "mount" ? "On the mount" : "Stashed"}</span>}
      {item.warn && <span className="text-xs text-amber">Carried, not used: {item.warn}</span>}
    </>
  );
}

/**
 * An on/off button in the look of a switch, for one item's setting. `quiet`
 * keeps the usual "on" plain, for a switch on every row.
 */
function Switch({ on, label, title, text, quiet = false }: { on: boolean; label: string; title: string; text: string; quiet?: boolean }) {
  return (
    <button
      type="submit"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={title}
      className={`flex min-h-9 flex-none items-center gap-2 rounded-lg border px-2.5 text-[13px] ${
        on && !quiet ? "border-lime-edge bg-lime-wash text-lime" : `border-line-2 hover:border-lime ${on ? "text-soft" : "text-muted"}`
      }`}
    >
      <span aria-hidden="true" className={`relative h-4 w-7 rounded-full transition-colors ${on ? "bg-lime" : "bg-line-2"}`}>
        <span className={`absolute top-0.5 size-3 rounded-full bg-ink transition-[left] ${on ? "left-3.5" : "left-0.5"}`} />
      </span>
      {text}
    </button>
  );
}

/**
 * Carried or set down. Only carried gear counts toward encumbrance (WW p. 16);
 * an item set down moves to "Not carried".
 */
function CarriedSwitch({ characterId, item, action }: { characterId: string; item: GearItem; action: (fd: FormData) => void }) {
  const carried = item.location === "carried";
  return (
    <form action={action} className="flex-none">
      <input type="hidden" name="id" value={characterId} />
      <input type="hidden" name="itemId" value={item.id} />
      <input type="hidden" name="carried" value={carried ? "off" : "on"} />
      <Switch
        on={carried}
        label={`${item.name} is carried`}
        title="Only carried gear counts toward encumbrance (Woundwort's Warren p. 16)"
        text="Carried"
        quiet
      />
    </form>
  );
}

function ViewRow({ characterId, item, canEdit }: { characterId: string; item: GearItem; canEdit: boolean }) {
  const [carriedState, carriedAction] = useActionState(setItemCarried, idle);
  return (
    <li className="flex break-inside-avoid flex-col gap-2 py-2 text-[15px]">
      <div className="flex items-center gap-3">
        <span className="flex min-w-0 flex-1 flex-col">
          <span>
            {item.quantity > 1 && !item.supply && <span className="font-mono text-muted">{item.quantity} × </span>}
            {item.weapon ? <WeaponName weapon={item.weapon} /> : item.name}
          </span>
          {item.supply && <span className="text-xs text-muted">{rowLabel(item, item.supply)}</span>}
          <ItemMeta item={item} />
        </span>
        {canEdit && item.supply && (
          <UseButton characterId={characterId} target={{ itemId: item.id, name: item.name, quantity: item.quantity, used: item.used, supply: item.supply }} />
        )}
        {canEdit && <CarriedSwitch characterId={characterId} item={item} action={carriedAction} />}
        <span className="w-6 flex-none text-right font-mono" title="Encumbrance units">
          {rowUnits(item)}
        </span>
      </div>
      <Problem text={carriedState.error} />
    </li>
  );
}

/** The two ways to add: the price list in a dialog, or anything else in a short form. */
function AddBar({ id, catalog, items, staff }: { id: string; catalog: PriceRow[]; items: GearItem[]; staff: boolean }) {
  const [other, setOther] = useState(false);
  return (
    <div className="flex flex-col gap-3 border-b border-rule pb-4">
      <div className="flex flex-wrap gap-2">
        <AddFromList id={id} catalog={catalog} items={items} />
        <button
          type="button"
          onClick={() => setOther((o) => !o)}
          aria-expanded={other}
          className={`${plainButton} ${other ? "border-lime text-lime" : ""}`}
        >
          Add other item
        </button>
      </div>
      {other && <AddOther id={id} staff={staff} />}
    </div>
  );
}

function EditRow({ characterId, item, staff }: { characterId: string; item: GearItem; staff: boolean }) {
  const [qtyState, qtyAction] = useActionState(setItemQuantity, idle);
  const [magicState, magicAction] = useActionState(setItemMagic, idle);
  const [delState, delAction] = useActionState(deleteItem, idle);
  const [carriedState, carriedAction] = useActionState(setItemCarried, idle);
  const [usedUpState, usedUpAction] = useActionState(setItemConsumable, idle);
  // A supply sold in packs is counted by the piece (WW p. 17): the stepper changes pieces left.
  const byPiece = item.supply !== null && item.supply.size > 1;
  const count = byPiece ? piecesLeft(item, item.supply!) : item.quantity;
  const most = byPiece ? maxPieces(item.supply!) : ITEM_MAX_QUANTITY;
  const [qty, setQty] = useState(String(count));
  const form = useRef<HTMLFormElement>(null);

  // Follow the saved count after a step, or after a change made elsewhere.
  const [savedQty, setSavedQty] = useState(count);
  if (savedQty !== count) {
    setSavedQty(count);
    setQty(String(count));
  }

  const commit = () => {
    if (qty !== String(count)) form.current?.requestSubmit();
  };

  // Removing can't be undone by the player for these: ask first.
  const removeWarning = [
    item.isMagic ? "Only Jay can add a magic item back." : "",
    item.isSpellFocus ? "The spells stored in it are lost with it (Jay's ruling)." : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <li className="flex break-inside-avoid flex-col gap-2 py-2.5">
      <div className="flex items-center gap-2">
        <span className="flex min-w-0 flex-1 flex-col text-[15px]">
          <span className="break-words">{item.name}</span>
          {item.supply && <span className="text-xs text-muted">{rowLabel(item, item.supply)}</span>}
          {!item.isMagic && (
            <span className="text-xs text-subtle">
              {item.encUnits === null
                ? "Weight unknown"
                : item.encUnits === 0
                  ? "No weight"
                  : `${units(item.encUnits)} ${byPiece ? `a ${item.supply!.pack[0]}` : "each"}`}
            </span>
          )}
          <ItemMeta item={item} />
          <span className="mt-1.5 flex flex-wrap gap-2">
            <CarriedSwitch characterId={characterId} item={item} action={carriedAction} />
            {staff && (
              <form action={magicAction}>
                <input type="hidden" name="id" value={characterId} />
                <input type="hidden" name="itemId" value={item.id} />
                <input type="hidden" name="magic" value={item.isMagic ? "off" : "on"} />
                <Switch on={item.isMagic} label={`${item.name} is magic`} title="Magic gear counts 0 units (campaign ruling)" text="Magic" />
              </form>
            )}
            {item.offList && (
              <form action={usedUpAction}>
                <input type="hidden" name="id" value={characterId} />
                <input type="hidden" name="itemId" value={item.id} />
                <input type="hidden" name="consumable" value={item.supply ? "off" : "on"} />
                <Switch
                  on={item.supply !== null}
                  label={`${item.name} is used up in play`}
                  title="Used up in play: it gets a Use button and is counted by the piece"
                  text="Used up"
                />
              </form>
            )}
          </span>
        </span>
        <form ref={form} action={qtyAction} className="flex flex-none items-center">
          <input type="hidden" name="id" value={characterId} />
          <input type="hidden" name="itemId" value={item.id} />
          {byPiece && <input type="hidden" name="counts" value="pieces" />}
          <button
            type="submit"
            name="step"
            value="-1"
            disabled={count <= 1}
            aria-label={`One fewer ${item.name}`}
            className="size-11 rounded-l-xl border border-line-2 text-lg text-muted hover:text-lime disabled:opacity-30"
          >
            −
          </button>
          <input
            type="number"
            inputMode="numeric"
            name="quantity"
            min={1}
            max={most}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              // Enter would press the first button (−); save the typed number instead.
              if (e.key === "Enter") {
                e.preventDefault();
                commit();
              }
            }}
            aria-label={`How many ${item.name}`}
            className="h-11 w-12 border-y border-line-2 bg-ink text-center font-mono text-[15px] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          />
          <button
            type="submit"
            name="step"
            value="1"
            disabled={count >= most}
            aria-label={`One more ${item.name}`}
            className="size-11 rounded-r-xl border border-line-2 text-lg text-muted hover:text-lime disabled:opacity-30"
          >
            +
          </button>
        </form>
        <form
          action={delAction}
          className="flex-none"
          onSubmit={(e) => {
            if (removeWarning && !confirm(`Remove ${item.name}? ${removeWarning}`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={characterId} />
          <input type="hidden" name="itemId" value={item.id} />
          <button
            type="submit"
            aria-label={`Remove ${item.name}`}
            title="Remove"
            className="size-11 rounded-xl border border-line-2 text-lg text-muted hover:border-ember hover:text-ember"
          >
            ×
          </button>
        </form>
      </div>
      <Problem text={qtyState.error ?? magicState.error ?? carriedState.error ?? usedUpState.error ?? delState.error} />
    </li>
  );
}

/**
 * The price list (WW p. 17) in a dialog: tick everything wanted, set how many,
 * and add it all at once. The footer shows what the character would then carry
 * (WW pp. 16, 18, 60).
 */
function AddFromList({ id, catalog, items }: { id: string; catalog: PriceRow[]; items: GearItem[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(addCatalogItems, idle);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState("");
  // The reply that was current when the dialog opened: an older problem isn't shown again.
  const [openedAt, setOpenedAt] = useState(0);

  // Close after a successful add. After a problem the dialog stays open with the picks.
  useEffect(() => {
    if (state.at && !state.error) dialog.current?.close();
  }, [state]);

  const open = () => {
    setQty({});
    setFilter("");
    setOpenedAt(state.at);
    dialog.current?.showModal();
  };

  const { picked, units: adding, gp, gpOpen } = pickedTotals(catalog, qty);
  const after = carriedUnits(items) + adding;
  const floor = unknownUnitItems(items) > 0;
  const band = bandFor(after);
  const titleId = `gear-add-${id}`;

  return (
    <>
      <button type="button" onClick={open} className={limeButton}>
        Add from price list
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-0 h-dvh max-h-none w-full max-w-none bg-surface text-parchment backdrop:bg-black/70 sm:m-auto sm:h-[85dvh] sm:max-w-[760px] sm:rounded-2xl sm:border sm:border-line"
      >
        <form onSubmit={submitWith(action)} className="flex h-full flex-col">
          <input type="hidden" name="id" value={id} />
          <PickedFields picked={picked} qty={qty} />

          <div className="flex flex-col gap-3 border-b border-line px-5 pb-4 pt-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id={titleId} className="font-display text-3xl text-parchment-2">
                Add gear
              </h2>
              <span className="text-xs text-subtle">Woundwort&apos;s Warren pp. 17, 18</span>
            </div>
            <p className="text-sm text-muted">
              Tick everything you want and set how many. Items you already carry go up in number. Weight is in units (p. 18).
            </p>
            <PriceSearch value={filter} onChange={setFilter} />
          </div>

          <div className="flex-1 overflow-y-auto px-5 pb-3">
            <PriceListRows
              rows={catalog}
              filter={filter}
              qty={qty}
              max={ITEM_MAX_QUANTITY}
              onQty={(key, n) => setQty((q) => ({ ...q, [key]: n }))}
            />
          </div>

          <div className="flex flex-col gap-3 border-t border-line bg-surface-2 px-5 py-4">
            {state.at !== openedAt && <Problem text={state.error} />}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm" aria-live="polite">
                <div>
                  {picked.length === 0
                    ? "Nothing ticked yet. Carrying "
                    : `${picked.length} item${picked.length === 1 ? "" : "s"}, ${units(adding)}. Then `}
                  {floor ? "at least " : ""}
                  <span className="font-mono">{after}</span> units: {band.name}
                  {band.move ? `, move ${band.move}` : ", can't move"}.
                </div>
                <div className="text-xs text-subtle">
                  {picked.length > 0 && `Price list total ${gp} gp${gpOpen ? " plus items priced by Jay" : ""}. `}
                  Adding gear doesn&apos;t change your coins.
                </div>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => dialog.current?.close()} className={plainButton}>
                  Cancel
                </button>
                <button type="submit" disabled={pending || picked.length === 0} className={limeButton}>
                  {pending ? "Adding…" : picked.length > 1 ? `Add ${picked.length} items` : "Add"}
                </button>
              </div>
            </div>
          </div>
        </form>
      </dialog>
    </>
  );
}

/** Loot, a magic item, anything not on the price list. A blank weight stays unknown. */
function AddOther({ id, staff }: { id: string; staff: boolean }) {
  const [state, action, pending] = useActionState(addCustomItem, idle);
  const [name, setName] = useState("");
  const [qty, setQty] = useState("1");
  const [weight, setWeight] = useState("");
  const [magic, setMagic] = useState(false);
  const [usedUp, setUsedUp] = useState(false);

  // Clear the form after a successful add; keep what was typed after a problem.
  const [seenAt, setSeenAt] = useState(0);
  if (state.at !== seenAt) {
    setSeenAt(state.at);
    if (!state.error) {
      setName("");
      setQty("1");
      setWeight("");
      setMagic(false);
      setUsedUp(false);
    }
  }

  return (
    <form onSubmit={submitWith(action)} className="flex max-w-xl flex-col gap-2 rounded-xl border border-line p-3">
      <input type="hidden" name="id" value={id} />
      <span className="text-sm font-semibold">Something not on the price list</span>
      <input
        name="name"
        required
        maxLength={ITEM_NAME_MAX}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Item name"
        aria-label="Item name"
        className={inputCls}
      />
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs text-subtle">
          How many
          <input
            type="number"
            inputMode="numeric"
            name="quantity"
            min={1}
            max={ITEM_MAX_QUANTITY}
            required
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className={`${inputCls} w-20 text-center font-mono`}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-subtle">
          Units each
          <input
            type="number"
            inputMode="numeric"
            name="units"
            min={0}
            max={ITEM_MAX_UNITS}
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            placeholder="?"
            aria-describedby={`gear-units-${id}`}
            className={`${inputCls} w-20 text-center font-mono`}
          />
        </label>
        <button type="submit" disabled={pending} className={`${limeButton} ml-auto`}>
          {pending ? "Adding…" : "Add"}
        </button>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name="consumable" checked={usedUp} onChange={(e) => setUsedUp(e.target.checked)} className="size-5 accent-lime" />
        Used up in play (gives it a Use button)
      </label>
      {staff && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="magic" checked={magic} onChange={(e) => setMagic(e.target.checked)} className="size-5 accent-lime" />
          Magic item (counts 0 units, campaign ruling)
        </label>
      )}
      <p id={`gear-units-${id}`} className="text-xs text-subtle">
        Leave units blank if you don&apos;t know them; the encumbrance total then shows as a floor.
      </p>
      <Problem text={state.error} />
    </form>
  );
}
