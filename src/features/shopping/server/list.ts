import { and, asc, eq, gt, inArray, or } from "drizzle-orm";
import {
  addItems,
  ingredientIdFor,
  type NewItem,
} from "@/features/inventory/server/items";
import type { Database } from "@/lib/db/client";
import { shoppingItem } from "@/lib/db/schema";
import { textKeys } from "@/lib/i18n/keys";
import { loadTexts } from "@/lib/i18n/texts";

export type Scope = {
  householdId: string;
  userId: string | null;
  lang: string;
};

export type ShoppingSource = "recipe" | "staple" | "manual";
export type ShoppingReason = "ran_out" | "running_low" | "regular";

/** A row as the shopping list shows it. */
export type ShoppingRow = {
  id: string;
  ingredientId: string;
  name: string;
  quantity: string;
  source: ShoppingSource;
  reason: ShoppingReason | null;
  recipeTitle: string;
  bought: boolean;
};

/** Ticked items stay visible (crossed out) for this long. */
export const BOUGHT_VISIBLE_HOURS = 12;

/**
 * Open items plus the ones ticked off recently, in the order they were
 * added.
 */
export async function listShopping(
  db: Database,
  householdId: string,
  lang: string,
  now = new Date(),
): Promise<ShoppingRow[]> {
  const since = new Date(now.getTime() - BOUGHT_VISIBLE_HOURS * 3600_000);
  const rows = await db
    .select()
    .from(shoppingItem)
    .where(
      and(
        eq(shoppingItem.householdId, householdId),
        or(
          eq(shoppingItem.status, "open"),
          and(
            eq(shoppingItem.status, "bought"),
            gt(shoppingItem.doneAt, since),
          ),
        ),
      ),
    )
    .orderBy(asc(shoppingItem.createdAt), asc(shoppingItem.id));
  const names = await loadTexts(
    db,
    [
      ...new Set(rows.map((r) => textKeys.ingredientName(r.ingredientId))),
      ...new Set(
        rows.flatMap((r) =>
          r.recipeId ? [textKeys.recipeTitle(r.recipeId)] : [],
        ),
      ),
    ],
    lang,
  );
  return rows.map((row) => ({
    id: row.id,
    ingredientId: row.ingredientId,
    name: names.get(textKeys.ingredientName(row.ingredientId)) ?? "",
    quantity: row.quantity,
    source: row.source,
    reason: row.reason,
    recipeTitle: row.recipeId
      ? (names.get(textKeys.recipeTitle(row.recipeId)) ?? "")
      : "",
    bought: row.status === "bought",
  }));
}

/** Open items only, for matching against a receipt. */
export async function listOpen(
  db: Database,
  householdId: string,
  lang: string,
): Promise<ShoppingRow[]> {
  return (await listShopping(db, householdId, lang)).filter((r) => !r.bought);
}

async function openItemFor(
  db: Database,
  householdId: string,
  ingredientId: string,
) {
  const [row] = await db
    .select({ id: shoppingItem.id })
    .from(shoppingItem)
    .where(
      and(
        eq(shoppingItem.householdId, householdId),
        eq(shoppingItem.ingredientId, ingredientId),
        eq(shoppingItem.status, "open"),
      ),
    );
  return row;
}

/** Adds a typed item; an item already on the list is left as it is. */
export async function addManualItem(
  db: Database,
  scope: Scope,
  name: string,
  quantity = "",
): Promise<string> {
  const ingredientId = await ingredientIdFor(db, name, scope.lang);
  const open = await openItemFor(db, scope.householdId, ingredientId);
  if (open) return open.id;
  const [row] = await db
    .insert(shoppingItem)
    .values({
      householdId: scope.householdId,
      ingredientId,
      quantity: quantity.trim(),
      source: "manual",
      createdBy: scope.userId,
    })
    .returning({ id: shoppingItem.id });
  return row!.id;
}

function own(householdId: string, ids: string[]) {
  return and(
    eq(shoppingItem.householdId, householdId),
    inArray(shoppingItem.id, ids),
  );
}

/** Ticks an item off (bought) or puts it back on the list. */
export async function setBought(
  db: Database,
  householdId: string,
  id: string,
  bought: boolean,
) {
  await db
    .update(shoppingItem)
    .set(
      bought
        ? { status: "bought", doneAt: new Date() }
        : { status: "open", doneAt: null },
    )
    .where(
      and(
        own(householdId, [id]),
        inArray(shoppingItem.status, ["open", "bought"]),
      ),
    );
}

export async function setQuantity(
  db: Database,
  householdId: string,
  id: string,
  quantity: string,
) {
  await db
    .update(shoppingItem)
    .set({ quantity: quantity.trim() })
    .where(own(householdId, [id]));
}

/** Takes an item off the list without buying it. */
export async function removeItem(
  db: Database,
  householdId: string,
  id: string,
) {
  await db
    .update(shoppingItem)
    .set({ status: "removed", doneAt: new Date() })
    .where(and(own(householdId, [id]), eq(shoppingItem.status, "open")));
}

/** Hides the ticked items now instead of after a few hours. */
export async function clearBought(db: Database, householdId: string) {
  await db
    .update(shoppingItem)
    .set({ status: "removed" })
    .where(
      and(
        eq(shoppingItem.householdId, householdId),
        eq(shoppingItem.status, "bought"),
      ),
    );
}

/** A list item the receipt confirmed, going into the inventory. */
export type BoughtItem = Omit<NewItem, "name" | "ingredientId"> & {
  listItemId: string;
};

/**
 * Confirms a shopping scan: matched list items are ticked off and added to
 * the inventory, new finds are added to the inventory, and items the
 * person ticked by hand are only ticked off.
 */
export async function confirmPurchase(
  db: Database,
  scope: Scope,
  input: { bought: BoughtItem[]; added: NewItem[]; tickedOnly: string[] },
) {
  const listIds = [
    ...new Set([...input.bought.map((b) => b.listItemId), ...input.tickedOnly]),
  ];
  const listed = listIds.length
    ? await db
        .select({
          id: shoppingItem.id,
          ingredientId: shoppingItem.ingredientId,
        })
        .from(shoppingItem)
        .where(
          and(own(scope.householdId, listIds), eq(shoppingItem.status, "open")),
        )
    : [];
  const ingredientOf = new Map(listed.map((r) => [r.id, r.ingredientId]));

  await db.transaction(async (tx) => {
    const inventory: NewItem[] = [];
    for (const item of input.bought) {
      const ingredientId = ingredientOf.get(item.listItemId);
      if (!ingredientId) continue;
      const { quantity, location, expiresOn, expirySource } = item;
      inventory.push({
        name: "",
        ingredientId,
        quantity,
        location,
        expiresOn,
        expirySource,
      });
    }
    inventory.push(...input.added);
    if (inventory.length > 0) await addItems(tx as Database, scope, inventory);
    if (ingredientOf.size > 0) {
      await tx
        .update(shoppingItem)
        .set({ status: "bought", doneAt: new Date() })
        .where(own(scope.householdId, [...ingredientOf.keys()]));
    }
  });
}
