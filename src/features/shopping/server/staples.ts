import { and, eq, gt, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { inventoryEvent, inventoryItem, shoppingItem } from "@/lib/db/schema";
import type { ShoppingReason } from "./list";

const DAY = 86_400_000;

/** Quantities people write when little is left. */
const LOW_QUANTITY =
  /(trochu|trocha|trošk|skoro prázdn|skoro došl|na dně|zbyt|málo|poslední|dochází)/i;

/** How far back each kind of signal counts. */
const RAN_OUT_DAYS = 14;
const REGULAR_DAYS = 42;
const REGULAR_TIMES = 3;
/** A suggestion the person removed is not repeated for this long. */
const DISMISSED_DAYS = 14;

export function isLowQuantity(quantity: string): boolean {
  return LOW_QUANTITY.test(quantity);
}

/**
 * Puts staples that are running out on the shopping list, so the person
 * does not have to remember them:
 * - ran_out: used up in the last two weeks and none left at home,
 * - running_low: the quantity at home says only a little is left,
 * - regular: added to the inventory on 3+ different days in six weeks and
 *   none left at home.
 * Things already on the list, or taken off it recently, are skipped.
 * Returns how many items were added.
 */
export async function suggestStaples(
  db: Database,
  householdId: string,
  now = new Date(),
): Promise<number> {
  const since = (days: number) => new Date(now.getTime() - days * DAY);

  const [active, ranOut, regular, listed] = await Promise.all([
    db
      .select({
        ingredientId: inventoryItem.ingredientId,
        quantity: inventoryItem.quantity,
      })
      .from(inventoryItem)
      .where(
        and(
          eq(inventoryItem.householdId, householdId),
          eq(inventoryItem.status, "active"),
        ),
      ),
    db
      .selectDistinct({ ingredientId: inventoryItem.ingredientId })
      .from(inventoryEvent)
      .innerJoin(
        inventoryItem,
        eq(inventoryItem.id, inventoryEvent.inventoryItemId),
      )
      .where(
        and(
          eq(inventoryEvent.householdId, householdId),
          eq(inventoryEvent.kind, "used_up"),
          gt(inventoryEvent.createdAt, since(RAN_OUT_DAYS)),
        ),
      ),
    db
      .select({ ingredientId: inventoryItem.ingredientId })
      .from(inventoryItem)
      .where(
        and(
          eq(inventoryItem.householdId, householdId),
          gt(inventoryItem.createdAt, since(REGULAR_DAYS)),
        ),
      )
      .groupBy(inventoryItem.ingredientId)
      .having(
        sql`count(distinct (${inventoryItem.createdAt} at time zone 'Europe/Prague')::date) >= ${REGULAR_TIMES}`,
      ),
    // Open items, and items ticked off or removed recently.
    db
      .select({ ingredientId: shoppingItem.ingredientId })
      .from(shoppingItem)
      .where(
        and(
          eq(shoppingItem.householdId, householdId),
          sql`(${shoppingItem.status} = 'open' or ${shoppingItem.doneAt} > ${since(DISMISSED_DAYS)})`,
        ),
      ),
  ]);

  const atHome = new Set(active.map((a) => a.ingredientId));
  const skip = new Set(listed.map((l) => l.ingredientId));
  const picks = new Map<string, ShoppingReason>();
  const pick = (ingredientId: string, reason: ShoppingReason) => {
    if (skip.has(ingredientId) || picks.has(ingredientId)) return;
    picks.set(ingredientId, reason);
  };
  for (const a of active) {
    if (isLowQuantity(a.quantity)) pick(a.ingredientId, "running_low");
  }
  for (const r of ranOut) {
    if (!atHome.has(r.ingredientId)) pick(r.ingredientId, "ran_out");
  }
  for (const r of regular) {
    if (!atHome.has(r.ingredientId)) pick(r.ingredientId, "regular");
  }
  if (picks.size === 0) return 0;

  await db.insert(shoppingItem).values(
    [...picks].map(([ingredientId, reason]) => ({
      householdId,
      ingredientId,
      source: "staple" as const,
      reason,
    })),
  );
  return picks.size;
}

/** Households with any inventory, for the daily run. */
export async function householdsWithInventory(db: Database) {
  const rows = await db
    .selectDistinct({ householdId: inventoryItem.householdId })
    .from(inventoryItem);
  return rows.map((r) => r.householdId);
}
