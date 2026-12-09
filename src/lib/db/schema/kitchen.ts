/**
 * Household data: the shared ingredient catalog, inventory, shopping list,
 * recipes, equipment, settings, AI usage, cook sessions and uploads.
 *
 * Localized texts never live here. They are rows in `translations` with
 * keys derived from ids (see `src/lib/i18n/keys.ts`), e.g.
 * `ingredient.<id>.name`, `recipe.<id>.title`, `recipe.<id>.step.<n>`.
 * Per-account free text (chat, notes) stays in plain columns.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type {
  EquipmentCapabilities,
  ModelChoices,
  TasteProfile,
} from "@/lib/db/json-types";
import { organization, user } from "./auth";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const householdId = () =>
  text("household_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });
const userRef = (name: string) =>
  text(name).references(() => user.id, { onDelete: "set null" });

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const ingredientCategory = pgEnum("ingredient_category", [
  "produce",
  "dairy",
  "meat",
  "fish",
  "bakery",
  "pantry",
  "frozen",
  "spices",
  "drinks",
  "other",
]);
export const storageLocation = pgEnum("storage_location", [
  "fridge",
  "freezer",
  "pantry",
]);
export const valueSource = pgEnum("value_source", ["ai", "user"]);
export const inventoryStatus = pgEnum("inventory_status", [
  "active",
  "used_up",
  "thrown_away",
]);
export const inventoryEventKind = pgEnum("inventory_event_kind", [
  "added",
  "edited",
  "used_some",
  "used_up",
  "thrown_away",
  "cooked",
  "reconciled",
]);
export const recipeSource = pgEnum("recipe_source", ["ai", "url"]);
export const recipePhase = pgEnum("recipe_phase", ["table", "prep", "cook"]);
export const recipeDifficulty = pgEnum("recipe_difficulty", [
  "easy",
  "medium",
  "hard",
]);
export const metricUnit = pgEnum("metric_unit", [
  "g",
  "kg",
  "ml",
  "l",
  "pcs",
  "tsp",
  "tbsp",
  "pinch",
  "to_taste",
]);
export const shoppingSource = pgEnum("shopping_source", [
  "recipe",
  "staple",
  "manual",
]);
/** Why a staple was suggested for the shopping list. */
export const shoppingReason = pgEnum("shopping_reason", [
  "ran_out",
  "running_low",
  "regular",
]);
export const shoppingStatus = pgEnum("shopping_status", [
  "open",
  "bought",
  "removed",
]);
export const aiUseCase = pgEnum("ai_use_case", [
  "photo_items",
  "photo_reconcile",
  "recipe_ideas",
  "cook_chat",
  "equipment_photo",
  "text_parsing",
]);
export const cookSessionStatus = pgEnum("cook_session_status", [
  "active",
  "finished",
  "abandoned",
]);
export const chatRole = pgEnum("chat_role", ["user", "assistant"]);
export const uploadKind = pgEnum("upload_kind", [
  "fridge",
  "shelf",
  "receipt",
  "equipment",
  "shopping_scan",
  "cook_chat",
]);

// ---------------------------------------------------------------------------
// Shared ingredient catalog (all households). Name: ingredient.<id>.name
// ---------------------------------------------------------------------------

export const ingredient = pgTable("ingredient", {
  id: id(),
  category: ingredientCategory("category").notNull().default("other"),
  defaultLocation: storageLocation("default_location"),
  /** Typical shelf life once bought, used as a hint for expiry estimates. */
  shelfLifeDays: integer("shelf_life_days"),
  createdAt: createdAt(),
});

// ---------------------------------------------------------------------------
// Inventory
// ---------------------------------------------------------------------------

export const inventoryItem = pgTable(
  "inventory_item",
  {
    id: id(),
    householdId: householdId(),
    ingredientId: uuid("ingredient_id")
      .notNull()
      .references(() => ingredient.id, { onDelete: "restrict" }),
    /** Loose quantity as people say it: "about 3", "half a pack". */
    quantity: text("quantity").notNull().default(""),
    location: storageLocation("location").notNull(),
    expiresOn: date("expires_on", { mode: "string" }),
    expirySource: valueSource("expiry_source"),
    status: inventoryStatus("status").notNull().default("active"),
    addedBy: userRef("added_by"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("inventory_item_household_status_idx").on(t.householdId, t.status),
    index("inventory_item_expiry_idx")
      .on(t.householdId, t.expiresOn)
      .where(sql`${t.status} = 'active'`),
  ],
);

export const inventoryEvent = pgTable(
  "inventory_event",
  {
    id: id(),
    householdId: householdId(),
    inventoryItemId: uuid("inventory_item_id")
      .notNull()
      .references(() => inventoryItem.id, { onDelete: "cascade" }),
    kind: inventoryEventKind("kind").notNull(),
    /** Quantity left after the event, when it changed. */
    quantityAfter: text("quantity_after"),
    cookSessionId: uuid("cook_session_id").references(() => cookSession.id, {
      onDelete: "set null",
    }),
    userId: userRef("user_id"),
    createdAt: createdAt(),
  },
  (t) => [index("inventory_event_item_idx").on(t.inventoryItemId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// Recipes. Texts: recipe.<id>.title, .intro, .step.<n>, .ingredient.<n>.note
// ---------------------------------------------------------------------------

export const recipe = pgTable(
  "recipe",
  {
    id: id(),
    householdId: householdId(),
    source: recipeSource("source").notNull(),
    sourceUrl: text("source_url"),
    servings: smallint("servings").notNull(),
    totalMinutes: smallint("total_minutes"),
    difficulty: recipeDifficulty("difficulty"),
    /**
     * When the AI suggested it. Unsaved recipes of the latest suggestion
     * round are the current ideas; older unsaved ones are cleaned up.
     */
    suggestedAt: timestamp("suggested_at", { withTimezone: true }),
    /** 1 to 5 stars, null until rated. */
    rating: smallint("rating"),
    saved: boolean("saved").notNull().default(false),
    /** Language the AI wrote the texts in. */
    sourceLang: text("source_lang").notNull().default("cs"),
    createdBy: userRef("created_by"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("recipe_household_saved_idx").on(t.householdId, t.saved)],
);

export const recipeIngredient = pgTable(
  "recipe_ingredient",
  {
    id: id(),
    recipeId: uuid("recipe_id")
      .notNull()
      .references(() => recipe.id, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
    ingredientId: uuid("ingredient_id")
      .notNull()
      .references(() => ingredient.id, { onDelete: "restrict" }),
    amount: numeric("amount", { precision: 10, scale: 2, mode: "number" }),
    unit: metricUnit("unit"),
    optional: boolean("optional").notNull().default(false),
    /** Salt, oil and the like: assumed to be at home. */
    staple: boolean("staple").notNull().default(false),
  },
  (t) => [
    uniqueIndex("recipe_ingredient_position_idx").on(t.recipeId, t.position),
  ],
);

export const recipeStep = pgTable(
  "recipe_step",
  {
    id: id(),
    recipeId: uuid("recipe_id")
      .notNull()
      .references(() => recipe.id, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
    phase: recipePhase("phase").notNull(),
    timerSeconds: integer("timer_seconds"),
  },
  (t) => [uniqueIndex("recipe_step_position_idx").on(t.recipeId, t.position)],
);

// ---------------------------------------------------------------------------
// Shopping list (one per household)
// ---------------------------------------------------------------------------

export const shoppingItem = pgTable(
  "shopping_item",
  {
    id: id(),
    householdId: householdId(),
    ingredientId: uuid("ingredient_id")
      .notNull()
      .references(() => ingredient.id, { onDelete: "restrict" }),
    quantity: text("quantity").notNull().default(""),
    source: shoppingSource("source").notNull(),
    /** Set for suggested staples. */
    reason: shoppingReason("reason"),
    recipeId: uuid("recipe_id").references(() => recipe.id, {
      onDelete: "set null",
    }),
    status: shoppingStatus("status").notNull().default("open"),
    createdBy: userRef("created_by"),
    createdAt: createdAt(),
    doneAt: timestamp("done_at", { withTimezone: true }),
  },
  (t) => [
    index("shopping_item_household_status_idx").on(t.householdId, t.status),
  ],
);

// ---------------------------------------------------------------------------
// Kitchen equipment (identified from photos)
// ---------------------------------------------------------------------------

export const equipment = pgTable("equipment", {
  id: id(),
  householdId: householdId(),
  /** e.g. "oven", "induction_hob", "air_fryer" */
  applianceType: text("appliance_type").notNull(),
  brand: text("brand"),
  model: text("model"),
  capabilities: jsonb("capabilities")
    .$type<EquipmentCapabilities>()
    .notNull()
    .default({}),
  source: valueSource("source").notNull().default("ai"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

/** A person's taste profile (diets and allergies are hard rules). */
export const userSettings = pgTable("user_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  tasteProfile: jsonb("taste_profile").$type<TasteProfile>().notNull(),
  updatedAt: updatedAt(),
});

/** Claude settings, per household: who pays and how much. */
export const aiSettings = pgTable("ai_settings", {
  householdId: text("household_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  /** AES-256-GCM ciphertext; never sent to the browser. */
  encryptedApiKey: text("encrypted_api_key"),
  /** Last 4 characters of the key, to show a masked key without decrypting. */
  apiKeyHint: text("api_key_hint"),
  /** When the key last passed a check against the Anthropic API. */
  apiKeyVerifiedAt: timestamp("api_key_verified_at", { withTimezone: true }),
  models: jsonb("models").$type<ModelChoices>().notNull().default({}),
  monthlyCapEur: numeric("monthly_cap_eur", {
    precision: 8,
    scale: 2,
    mode: "number",
  })
    .notNull()
    .default(10),
  updatedAt: updatedAt(),
});

/** One row per Claude call. */
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: id(),
    householdId: householdId(),
    userId: userRef("user_id"),
    useCase: aiUseCase("use_case").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
    cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
    costEur: numeric("cost_eur", {
      precision: 10,
      scale: 4,
      mode: "number",
    }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("ai_usage_household_month_idx").on(t.householdId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// Cook mode
// ---------------------------------------------------------------------------

export const cookSession = pgTable(
  "cook_session",
  {
    id: id(),
    householdId: householdId(),
    recipeId: uuid("recipe_id")
      .notNull()
      .references(() => recipe.id, { onDelete: "cascade" }),
    userId: userRef("user_id"),
    /** Position of the step on screen. */
    currentStep: smallint("current_step").notNull().default(0),
    status: cookSessionStatus("status").notNull().default("active"),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    index("cook_session_household_status_idx").on(t.householdId, t.status),
  ],
);

export const chatMessage = pgTable(
  "chat_message",
  {
    id: id(),
    cookSessionId: uuid("cook_session_id")
      .notNull()
      .references(() => cookSession.id, { onDelete: "cascade" }),
    role: chatRole("role").notNull(),
    /** Plain text, not a translation. */
    content: text("content").notNull(),
    uploadId: uuid("upload_id").references(() => upload.id, {
      onDelete: "set null",
    }),
    /** A photo came with the message (photos are deleted once answered). */
    hasPhoto: boolean("has_photo").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("chat_message_session_idx").on(t.cookSessionId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// Uploaded photos (files live in the storage volume)
// ---------------------------------------------------------------------------

export const upload = pgTable(
  "upload",
  {
    id: id(),
    householdId: householdId(),
    kind: uploadKind("kind").notNull(),
    /** Path inside the storage root. */
    path: text("path").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    /** The cleanup job deletes the file and row after this time. */
    deleteAfter: timestamp("delete_after", { withTimezone: true }),
    createdBy: userRef("created_by"),
    createdAt: createdAt(),
  },
  (t) => [index("upload_delete_after_idx").on(t.deleteAfter)],
);
