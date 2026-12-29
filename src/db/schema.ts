import {
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { AdapterAccountType } from "@auth/core/adapters";

/* ---------- Auth.js tables (shape required by @auth/drizzle-adapter) ---------- */

export const users = pgTable("user", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
});

export const accounts = pgTable(
  "account",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => [primaryKey({ columns: [account.provider, account.providerAccountId] })],
);

export const sessions = pgTable("session", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verificationToken",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (vt) => [primaryKey({ columns: [vt.identifier, vt.token] })],
);

/* ---------- App tables ---------- */

export type Role = "player" | "gm" | "admin";
/** "merged": the account was folded into another one; its sign-ins moved there. */
export type AccountStatus = "active" | "blocked" | "merged";

/** One row per signed-in person. Railway-listed admins are checked live, not stored here. */
export const profiles = pgTable("profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  role: text("role").$type<Role>().notNull().default("player"),
  status: text("status").$type<AccountStatus>().notNull().default("active"),
  // Keys of the first-time guides this person has finished or skipped (src/lib/guide.ts).
  guidesSeen: text("guides_seen").array().notNull().default(sql`'{}'::text[]`),
  // Picked on /account (src/lib/schemes.ts): a scheme key or "strife". Display only.
  colorScheme: text("color_scheme").notNull().default("eris"),
  createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
});

export type Race = "human" | "dwarf" | "elf" | "halfling";
export type Alignment = "lawful" | "neutral" | "chaotic";
export type CharacterStatus = "draft" | "submitted" | "approved" | "dead" | "retired";
export type CharacterClass = "fighting-man" | "magic-user" | "cleric" | "thief";

export type ImportFlag = { title: string; body: string; source: string };

export const characters = pgTable("characters", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  name: text("name").notNull(),
  // Null while a draft is still being built in the creation wizard.
  race: text("race").$type<Race>(),
  alignment: text("alignment").$type<Alignment>(),
  status: text("status").$type<CharacterStatus>().notNull().default("draft"),
  str: smallint("str"),
  int: smallint("int"),
  wis: smallint("wis"),
  dex: smallint("dex"),
  con: smallint("con"),
  cha: smallint("cha"),
  abilityRollId: uuid("ability_roll_id"),
  hpRollId: uuid("hp_roll_id"),
  goldRollId: uuid("gold_roll_id"),
  // A player dwarf rolls once for the 2 in 6 sight in the dark (WW p. 10; Jay's
  // ruling dwarf-darkvision). Null until rolled, and for everyone else.
  darkSightRollId: uuid("dark_sight_roll_id"),
  darkSight: boolean("dark_sight"),
  // The one magic item a new character picks (src/lib/rules/starting-items.ts;
  // Jay's rulings starting-magic-items and starting-magic-item-list). Null until
  // picked. A rolled pick keeps its roll and is final. `starting_item_inventory_id`
  // is the gear row it added (no foreign key: the player may remove the item).
  startingItem: text("starting_item"),
  startingItemRollId: uuid("starting_item_roll_id"),
  startingItemInventoryId: uuid("starting_item_inventory_id"),
  // The active class's hit points and 1st-level roll, copied from
  // character_classes by a database trigger (drizzle/0018_class_hit_points.sql).
  // Read them here; write them on the class row, never here.
  hpCurrent: smallint("hp_current"),
  hpMax: smallint("hp_max"),
  // Points of Strength and Constitution drained by undead (WW p. 56;
  // src/lib/rules/energy-drain.ts). The scores above stay as rolled or set.
  strDrained: smallint("str_drained").notNull().default(0),
  conDrained: smallint("con_drained").notNull().default(0),
  coinsGp: integer("coins_gp").notNull().default(0),
  coinsSp: integer("coins_sp").notNull().default(0),
  coinsCp: integer("coins_cp").notNull().default(0),
  deity: text("deity"),
  // Spell keys from src/lib/rules/spells.ts. `spellsKnown` held books and scrolls
  // recorded on the character (WW p. 25) before the 16 Nov 2026 rulings. Nothing
  // reads or writes it now; old rows are kept. `spellsPrepared` has one entry per
  // filled slot.
  spellsKnown: text("spells_known").array().notNull().default(sql`'{}'::text[]`),
  spellsPrepared: text("spells_prepared").array().notNull().default(sql`'{}'::text[]`),
  // A magic-user's spellbook: the only spells they prepare or store in a staff
  // (ruling magic-user-spellbook, 25 Nov 2026). The player adds and removes
  // spells at any time. Was `spells_marked`, the highlights it grew from (0017).
  spellbook: text("spellbook").array().notNull().default(sql`'{}'::text[]`),
  notes: text("notes"),
  // Abilities and maximum hit points Jay or an admin set by hand (ManualField
  // in src/lib/rules/overrides.ts). The rolls behind the old values stay in `rolls`.
  manualFields: text("manual_fields").array().notNull().default(sql`'{}'::text[]`),
  source: text("source").notNull().default("app"),
  importFlags: jsonb("import_flags").$type<ImportFlag[]>().notNull().default([]),
  // The character this one serves as a minion, a retainer in WW pp. 12-15
  // (src/lib/rules/minions.ts). Null for everyone else. Deleting the master
  // lets its minions go.
  masterId: uuid("master_id").references((): AnyPgColumn => characters.id),
  // The minion's loyalty score (WW p. 15): the master's Charisma bonus when
  // it was assigned, then whatever Jay sets. Set exactly when master_id is.
  loyalty: smallint("loyalty"),
  // Set while Jay or an admin offers a character made on a staff account to the
  // players (src/app/(app)/characters/owner-actions.ts). The first player to
  // take it becomes its owner, and this goes back to null.
  offeredAt: timestamp("offered_at", { mode: "date" }),
  deletedAt: timestamp("deleted_at", { mode: "date" }),
  createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
}, (t) => [
  index("characters_master").on(t.masterId),
  check("characters_not_own_master", sql`${t.masterId} <> ${t.id}`),
  check("characters_loyalty_with_master", sql`(${t.masterId} is null) = (${t.loyalty} is null)`),
]);

/**
 * Elves keep a row per class, fighting-man and magic-user, each with its own
 * XP and hit points (Woundwort's Warren p. 10); everyone else has one row.
 * `active` marks the class being played: exactly one per character.
 */
export const characterClasses = pgTable(
  "character_classes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    class: text("class").$type<CharacterClass>().notNull(),
    xp: integer("xp").notNull().default(0),
    active: boolean("active").notNull().default(true),
    // The level this class's hit points already covered when it entered the app:
    // 1 for a new character, the sheet's level for an import. Later levels each
    // get a hit_dice row (WW p. 6).
    baseHpLevel: smallint("base_hp_level").notNull().default(1),
    // This class's hit points (WW p. 10: an elf keeps them per class). Null until
    // its 1st-level roll (`hp_roll_id`, Jay's ruling elf-second-class-hp: one per
    // class at creation) or an imported sheet gives them. A trigger copies the
    // active row's three values to characters (0018_class_hit_points.sql).
    hpMax: smallint("hp_max"),
    hpCurrent: smallint("hp_current"),
    hpRollId: uuid("hp_roll_id"),
  },
  (t) => [
    uniqueIndex("character_classes_class").on(t.characterId, t.class),
    uniqueIndex("character_classes_one_active").on(t.characterId).where(sql`${t.active}`),
  ],
);

export type ItemLocation = "carried" | "stashed" | "mount";

export const inventory = pgTable("inventory", {
  id: uuid("id").primaryKey().defaultRandom(),
  characterId: uuid("character_id")
    .notNull()
    .references(() => characters.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  kind: text("kind").notNull(),
  quantity: smallint("quantity").notNull().default(1),
  // Units from Woundwort's Warren p. 18. Null = not known (an imported item with no weight entered).
  encUnits: smallint("enc_units"),
  catalogKey: text("catalog_key"),
  isMagic: boolean("is_magic").notNull().default(false),
  magicBonus: smallint("magic_bonus"),
  location: text("location").$type<ItemLocation>().notNull().default("carried"),
  notes: text("notes"),
  // The staff or wand that stores spells (WW p. 7). True on at most one item per
  // character; null or false otherwise.
  isSpellFocus: boolean("is_spell_focus"),
  // The class kit (src/lib/rules/class-kits.ts) that added the row, so taking a
  // kit again replaces its lines that aren't on the price list. Null otherwise.
  classKit: text("class_kit").$type<CharacterClass>(),
  // Supplies (src/lib/rules/supplies.ts, WW p. 17): pieces used from the opened
  // pack, so pieces left = quantity × pack size − used. Always 0 for an item
  // that isn't used up or comes one piece at a time.
  used: smallint("used").notNull().default(0),
  // An item off the price list that is used up in play, counted one piece per
  // item. Price-list items get this from SUPPLIES instead.
  consumable: boolean("consumable").notNull().default(false),
  // A spellbook or prayer scroll bought for a level of spells (WW p. 25,
  // src/lib/rules/spell-books.ts): the spell level it holds. Null otherwise.
  spellBookLevel: smallint("spell_book_level"),
}, (t) => [
  uniqueIndex("inventory_one_spell_focus").on(t.characterId).where(sql`${t.isSpellFocus}`),
  check("inventory_used_range", sql`${t.used} >= 0`),
  check("inventory_spell_book_level_range", sql`${t.spellBookLevel} between 1 and 9`),
]);

export type RollPurpose = "abilities" | "hp" | "gold" | "level-hp" | "dark-sight" | "magic-item" | "play";

/** Insert-only. Every die is kept. */
export const rolls = pgTable("rolls", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  characterId: uuid("character_id").references(() => characters.id),
  purpose: text("purpose").$type<RollPurpose>().notNull(),
  formula: text("formula").notNull(),
  dice: jsonb("dice").$type<number[][]>().notNull(),
  totals: jsonb("totals").$type<number[]>().notNull(),
  createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
});

/**
 * Spells stored in a magic-user's staff or wand (WW pp. 5, 7). Insert-only
 * (trigger in drizzle/0013_spell_staff.sql): a slot's state is its latest event.
 * `inventory_id` has no foreign key on purpose: removing the item deletes its
 * row, and the trigger would refuse the change a foreign key needs. The card
 * warns when the item is gone instead. `created_at` uses clock_timestamp() so
 * events written after waiting on the character's row lock sort after the
 * event that held it.
 */
export const storedSpellEvents = pgTable(
  "stored_spell_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id),
    inventoryId: uuid("inventory_id"),
    slot: smallint("slot").notNull(),
    // The spell loaded, released or voided (a key from src/lib/rules/spells.ts).
    spell: text("spell").notNull(),
    action: text("action").$type<"load" | "release" | "void">().notNull(),
    actorId: text("actor_id")
      .notNull()
      .references(() => users.id),
    note: text("note"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().default(sql`clock_timestamp()`),
  },
  (t) => [
    index("stored_spell_events_slot").on(t.characterId, t.slot, t.createdAt),
    check("stored_spell_events_slot_check", sql`${t.slot} in (1, 2)`),
    check("stored_spell_events_action_check", sql`${t.action} in ('load', 'release', 'void')`),
  ],
);

/**
 * An ability score changed for a time, for example by a Strength spell (WW
 * p. 45): src/lib/rules/temporary.ts. The score on `characters` stays as it
 * is; `amount` (signed) sits beside it while the change is in force. Ending a
 * change sets `ended_at` and keeps the row, so who added and ended it stays on
 * record.
 */
export const temporaryChanges = pgTable(
  "temporary_changes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id),
    ability: text("ability").$type<"str" | "int" | "wis" | "dex" | "con" | "cha">().notNull(),
    amount: smallint("amount").notNull(),
    // What causes it, as typed on the sheet ("Strength spell, 8 game hours").
    reason: text("reason").notNull(),
    addedBy: text("added_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { mode: "date" }),
    endedBy: text("ended_by").references(() => users.id),
  },
  (t) => [
    index("temporary_changes_open").on(t.characterId).where(sql`${t.endedAt} is null`),
    check("temporary_changes_ability_check", sql`${t.ability} in ('str', 'int', 'wis', 'dex', 'con', 'cha')`),
    check("temporary_changes_amount_check", sql`${t.amount} between -15 and 15 and ${t.amount} <> 0`),
  ],
);

/**
 * The sheet's change history: each change made in play (hit points, coins,
 * XP, energy drain, scores for a time or for good, supplies used), with what
 * it needs to be undone (src/lib/rules/history.ts). Insert-only, enforced by
 * a trigger. An undo is a new row whose `undoes` names the change it reverses;
 * the unique index lets a change be undone once.
 */
export type SheetChangeKind = "hp" | "coins" | "xp" | "drain" | "temp_added" | "temp_ended" | "score" | "supply";

export const sheetChanges = pgTable(
  "sheet_changes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    kind: text("kind").$type<SheetChangeKind>().notNull(),
    detail: jsonb("detail").$type<Record<string, unknown>>().notNull(),
    undoes: uuid("undoes").references((): AnyPgColumn => sheetChanges.id),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().default(sql`clock_timestamp()`),
  },
  (t) => [
    index("sheet_changes_character").on(t.characterId, t.createdAt),
    uniqueIndex("sheet_changes_undone_once").on(t.undoes),
    check(
      "sheet_changes_kind_check",
      sql`${t.kind} in ('hp', 'coins', 'xp', 'drain', 'temp_added', 'temp_ended', 'score', 'supply')`,
    ),
  ],
);

/**
 * The hit points added for one new level of one class: a rolled hit die
 * (WW p. 6), or from 10th level a fixed amount with no roll (WW pp. 7-9), so
 * `roll_id` is null then. `gain` is what it added to maximum hit points; at
 * least 1 (Jay's ruling hit-die-floor). Rows from before that ruling may hold
 * null for a total below 1, which added nothing.
 */
export const hitDice = pgTable(
  "hit_dice",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id),
    class: text("class").$type<CharacterClass>().notNull(),
    level: smallint("level").notNull(),
    rollId: uuid("roll_id").references(() => rolls.id),
    gain: smallint("gain"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    // Set when Jay takes this die's level away (Take levels away on the sheet).
    // The row stays as the record; only dice with no lost_at count.
    lostAt: timestamp("lost_at", { mode: "date" }),
  },
  // One counted die per level; a level lost and earned back gets a new row.
  (t) => [uniqueIndex("hit_dice_level").on(t.characterId, t.class, t.level).where(sql`${t.lostAt} is null`)],
);

/** A GM or admin lets a player roll one purpose again for one character. */
export const rollGrants = pgTable("roll_grants", {
  id: uuid("id").primaryKey().defaultRandom(),
  characterId: uuid("character_id")
    .notNull()
    .references(() => characters.id),
  purpose: text("purpose").$type<Exclude<RollPurpose, "play" | "level-hp" | "dark-sight" | "magic-item">>().notNull(),
  grantedBy: text("granted_by")
    .notNull()
    .references(() => users.id),
  reason: text("reason"),
  createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  usedRollId: uuid("used_roll_id"),
  usedAt: timestamp("used_at", { mode: "date" }),
});

export const rulings = pgTable("rulings", {
  key: text("key").primaryKey(),
  question: text("question").notNull(),
  sources: text("sources").notNull(),
  answer: text("answer"),
  status: text("status").$type<"pending" | "decided">().notNull().default("pending"),
  decidedBy: text("decided_by").references(() => users.id),
  decidedAt: timestamp("decided_at", { mode: "date" }),
});

export const gmClaims = pgTable("gm_claims", {
  id: uuid("id").primaryKey().defaultRandom(),
  codeHash: text("code_hash").notNull().unique(),
  note: text("note"),
  createdBy: text("created_by")
    .notNull()
    .references(() => users.id),
  createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { mode: "date" }).notNull(),
  usedBy: text("used_by").references(() => users.id),
  usedAt: timestamp("used_at", { mode: "date" }),
});

export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorId: text("actor_id").references(() => users.id),
  actorRole: text("actor_role").$type<Role | "system">().notNull(),
  characterId: uuid("character_id").references(() => characters.id),
  targetUserId: text("target_user_id").references(() => users.id),
  action: text("action").notNull(),
  before: jsonb("before"),
  after: jsonb("after"),
  createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
});

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

/**
 * A character sheet a player uploaded to bring an existing character in.
 * The file is kept so Jay can check the imported numbers against it.
 * `fields` holds the form fields read from a fillable PDF (empty for images).
 * `characterId` is set once the player sends the imported character to Jay.
 */
export const sheetUploads = pgTable("sheet_uploads", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  characterId: uuid("character_id").references(() => characters.id),
  filename: text("filename").notNull(),
  contentType: text("content_type").notNull(),
  size: integer("size").notNull(),
  data: bytea("data").notNull(),
  fields: jsonb("fields").$type<Record<string, string>>().notNull().default({}),
  createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
});

/**
 * One picture per character, shown on the sheet and party cards. The server
 * re-encodes every upload (src/lib/portraits.ts), so the stored bytes are never
 * the file the player sent. Replacing or removing it overwrites or drops this row.
 */
export const characterPortraits = pgTable("character_portraits", {
  characterId: uuid("character_id")
    .primaryKey()
    .references(() => characters.id, { onDelete: "cascade" }),
  contentType: text("content_type").notNull(),
  size: integer("size").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  data: bytea("data").notNull(),
  updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
});

/** Server-owned settings, e.g. the Auth.js signing secret generated on first boot. */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
});
