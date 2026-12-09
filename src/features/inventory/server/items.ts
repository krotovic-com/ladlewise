import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  createIngredient,
  findIngredientIdsByName,
} from "@/lib/catalog/ingredients";
import { addDays, todayIn } from "@/lib/dates";
import type { Database } from "@/lib/db/client";
import {
  ingredient,
  ingredientCategory,
  inventoryEvent,
  inventoryItem,
  storageLocation,
  translations,
} from "@/lib/db/schema";

export const LOCATIONS = storageLocation.enumValues;
export type Location = (typeof LOCATIONS)[number];
export const CATEGORIES = ingredientCategory.enumValues;
export type Category = (typeof CATEGORIES)[number];

/** An item as the inventory screens show it. */
export type InventoryRow = {
  id: string;
  ingredientId: string;
  name: string;
  quantity: string;
  location: Location;
  expiresOn: string | null;
  expirySource: "ai" | "user" | null;
  addedOn: string;
};

/** One item to add, as confirmed by the person. */
export type NewItem = {
  name: string;
  quantity: string;
  location: Location;
  expiresOn: string | null;
  expirySource: "ai" | "user" | null;
  /** Catalog id when it is already known (e.g. from the shopping list). */
  ingredientId?: string;
  /** Catalog hints, used only when the ingredient is new. */
  category?: Category;
  shelfLifeDays?: number | null;
};

type Scope = { householdId: string; userId: string | null; lang: string };

/** Catalog id for a name, creating the ingredient when it is new. */
export async function ingredientIdFor(
  db: Database,
  name: string,
  lang: string,
  hints: {
    category?: Category;
    location?: Location;
    shelfLifeDays?: number | null;
    origin?: "ai" | "user";
  } = {},
): Promise<string> {
  const clean = name.trim().replace(/\s+/g, " ");
  const [existing] = await findIngredientIdsByName(db, clean, lang);
  if (existing) return existing;
  const created = await createIngredient(db, {
    name: clean,
    lang,
    origin: hints.origin ?? "user",
    category: hints.category ?? "other",
    defaultLocation: hints.location ?? null,
    shelfLifeDays: hints.shelfLifeDays ?? null,
  });
  return created.id;
}

/** Adds confirmed items and logs an "added" event for each. */
export async function addItems(
  db: Database,
  scope: Scope,
  items: NewItem[],
): Promise<string[]> {
  const ids: string[] = [];
  for (const item of items) {
    const ingredientId =
      item.ingredientId ??
      (await ingredientIdFor(db, item.name, scope.lang, {
        category: item.category,
        location: item.location,
        shelfLifeDays: item.shelfLifeDays,
        origin: item.expirySource === "ai" ? "ai" : "user",
      }));
    const [row] = await db
      .insert(inventoryItem)
      .values({
        householdId: scope.householdId,
        ingredientId,
        quantity: item.quantity.trim(),
        location: item.location,
        expiresOn: item.expiresOn,
        expirySource: item.expiresOn ? item.expirySource : null,
        addedBy: scope.userId,
      })
      .returning({ id: inventoryItem.id });
    await db.insert(inventoryEvent).values({
      householdId: scope.householdId,
      inventoryItemId: row!.id,
      kind: "added",
      quantityAfter: item.quantity.trim(),
      userId: scope.userId,
    });
    ids.push(row!.id);
  }
  return ids;
}

/** Active items with their names, soonest expiry first. */
export async function listActiveItems(
  db: Database,
  householdId: string,
  lang: string,
  fallbackLang = "cs",
): Promise<InventoryRow[]> {
  const nameKey = sql`'ingredient.' || ${inventoryItem.ingredientId} || '.name'`;
  const name = sql<string>`coalesce(
    (select ${translations.value} from ${translations} where ${translations.key} = ${nameKey} and ${translations.lang} = ${lang}),
    (select ${translations.value} from ${translations} where ${translations.key} = ${nameKey} and ${translations.lang} = ${fallbackLang}),
    ''
  )`;
  const rows = await db
    .select({
      id: inventoryItem.id,
      ingredientId: inventoryItem.ingredientId,
      name,
      quantity: inventoryItem.quantity,
      location: inventoryItem.location,
      expiresOn: inventoryItem.expiresOn,
      expirySource: inventoryItem.expirySource,
      createdAt: inventoryItem.createdAt,
    })
    .from(inventoryItem)
    .where(
      and(
        eq(inventoryItem.householdId, householdId),
        eq(inventoryItem.status, "active"),
      ),
    )
    .orderBy(
      sql`${inventoryItem.expiresOn} asc nulls last`,
      asc(inventoryItem.createdAt),
    );
  return rows.map(({ createdAt, ...row }) => ({
    ...row,
    addedOn: todayIn("Europe/Prague", createdAt),
  }));
}

async function activeItem(db: Database, householdId: string, id: string) {
  const [row] = await db
    .select()
    .from(inventoryItem)
    .where(
      and(
        eq(inventoryItem.id, id),
        eq(inventoryItem.householdId, householdId),
        eq(inventoryItem.status, "active"),
      ),
    );
  if (!row) throw new Error("Inventory item not found.");
  return row;
}

/** "Used some": keeps the item with what is left. */
export async function recordUsedSome(
  db: Database,
  scope: Scope,
  id: string,
  quantityLeft: string,
) {
  await activeItem(db, scope.householdId, id);
  await db
    .update(inventoryItem)
    .set({ quantity: quantityLeft.trim() })
    .where(eq(inventoryItem.id, id));
  await db.insert(inventoryEvent).values({
    householdId: scope.householdId,
    inventoryItemId: id,
    kind: "used_some",
    quantityAfter: quantityLeft.trim(),
    userId: scope.userId,
  });
}

/** "Used up" or "thrown away": the item leaves the inventory. */
export async function finishItem(
  db: Database,
  scope: Scope,
  id: string,
  how: "used_up" | "thrown_away",
) {
  await activeItem(db, scope.householdId, id);
  await db
    .update(inventoryItem)
    .set({ status: how })
    .where(eq(inventoryItem.id, id));
  await db.insert(inventoryEvent).values({
    householdId: scope.householdId,
    inventoryItemId: id,
    kind: how,
    userId: scope.userId,
  });
}

export type ItemChanges = {
  name?: string;
  quantity?: string;
  location?: Location;
  /** null clears the date. A person's date always wins over the AI's. */
  expiresOn?: string | null;
};

export async function updateItem(
  db: Database,
  scope: Scope,
  id: string,
  changes: ItemChanges,
) {
  const current = await activeItem(db, scope.householdId, id);
  const set: Partial<typeof inventoryItem.$inferInsert> = {};
  if (changes.name !== undefined && changes.name.trim()) {
    set.ingredientId = await ingredientIdFor(db, changes.name, scope.lang, {
      location: changes.location ?? current.location,
    });
  }
  if (changes.quantity !== undefined) set.quantity = changes.quantity.trim();
  if (changes.location !== undefined) set.location = changes.location;
  if (changes.expiresOn !== undefined) {
    set.expiresOn = changes.expiresOn;
    set.expirySource = changes.expiresOn ? "user" : null;
  }
  if (Object.keys(set).length === 0) return;
  await db.update(inventoryItem).set(set).where(eq(inventoryItem.id, id));
  await db.insert(inventoryEvent).values({
    householdId: scope.householdId,
    inventoryItemId: id,
    kind: "edited",
    quantityAfter: set.quantity ?? null,
    userId: scope.userId,
  });
}

/** Catalog details for names that already exist, keyed by lowercased name. */
export async function catalogHints(
  db: Database,
  names: string[],
  lang: string,
): Promise<
  Map<string, { location: Location | null; shelfLifeDays: number | null }>
> {
  const result = new Map<
    string,
    { location: Location | null; shelfLifeDays: number | null }
  >();
  for (const name of names) {
    const [id] = await findIngredientIdsByName(db, name.trim(), lang);
    if (!id) continue;
    const [row] = await db
      .select({
        location: ingredient.defaultLocation,
        shelfLifeDays: ingredient.shelfLifeDays,
      })
      .from(ingredient)
      .where(inArray(ingredient.id, [id]));
    if (row) result.set(name.trim().toLowerCase(), row);
  }
  return result;
}

/** Expiry from a shelf life, counted from today in the household's zone. */
export function expiryFromShelfLife(
  shelfLifeDays: number | null | undefined,
  today: string,
): string | null {
  return shelfLifeDays == null ? null : addDays(today, shelfLifeDays);
}
