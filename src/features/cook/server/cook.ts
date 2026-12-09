import { and, asc, desc, eq, gt, inArray } from "drizzle-orm";
import { listActiveItems } from "@/features/inventory/server/items";
import type { Unit } from "@/features/recipes/amount";
import {
  getRecipe,
  setRating,
  type RecipeView,
} from "@/features/recipes/server/recipes";
import { suggestStaples } from "@/features/shopping/server/staples";
import type { Database } from "@/lib/db/client";
import {
  chatMessage,
  cookSession,
  inventoryEvent,
  inventoryItem,
} from "@/lib/db/schema";

export type Scope = {
  householdId: string;
  userId: string | null;
  lang: string;
};

/** An active session is resumed when it was started this recently. */
const RESUME_HOURS = 12;

/** Starts cooking a recipe, or resumes today's unfinished session. */
export async function startCooking(
  db: Database,
  scope: Scope,
  recipeId: string,
  now = new Date(),
): Promise<string> {
  const recipe = await getRecipe(db, scope.householdId, scope.lang, recipeId);
  if (!recipe) throw new Error("Recipe not found.");
  const [open] = await db
    .select({ id: cookSession.id })
    .from(cookSession)
    .where(
      and(
        eq(cookSession.householdId, scope.householdId),
        eq(cookSession.recipeId, recipeId),
        eq(cookSession.status, "active"),
        gt(
          cookSession.startedAt,
          new Date(now.getTime() - RESUME_HOURS * 3600_000),
        ),
      ),
    )
    .orderBy(desc(cookSession.startedAt))
    .limit(1);
  if (open) return open.id;
  const [row] = await db
    .insert(cookSession)
    .values({
      householdId: scope.householdId,
      recipeId,
      userId: scope.userId,
    })
    .returning({ id: cookSession.id });
  return row!.id;
}

export async function ownSession(
  db: Database,
  householdId: string,
  id: string,
) {
  const [row] = await db
    .select()
    .from(cookSession)
    .where(
      and(eq(cookSession.id, id), eq(cookSession.householdId, householdId)),
    );
  if (!row) throw new Error("Cook session not found.");
  return row;
}

/** An inventory item the recipe uses, offered for deduction at the end. */
export type DeductRow = {
  inventoryItemId: string;
  name: string;
  /** Quantity at home now. */
  have: string;
  amount: number | null;
  unit: Unit | null;
  note: string;
};

export type ChatEntry = {
  id: string;
  role: "user" | "assistant";
  content: string;
  hasPhoto: boolean;
};

export type CookView = {
  sessionId: string;
  status: "active" | "finished" | "abandoned";
  currentStep: number;
  recipe: RecipeView;
  deduct: DeductRow[];
  chat: ChatEntry[];
};

export async function listChat(
  db: Database,
  sessionId: string,
): Promise<ChatEntry[]> {
  const rows = await db
    .select()
    .from(chatMessage)
    .where(eq(chatMessage.cookSessionId, sessionId))
    .orderBy(asc(chatMessage.createdAt), asc(chatMessage.id));
  return rows.map((r) => ({
    id: r.id,
    role: r.role,
    content: r.content,
    hasPhoto: r.hasPhoto,
  }));
}

/** Everything cook mode needs for one session. */
export async function getCookView(
  db: Database,
  householdId: string,
  lang: string,
  sessionId: string,
): Promise<CookView | null> {
  const [session] = await db
    .select()
    .from(cookSession)
    .where(
      and(
        eq(cookSession.id, sessionId),
        eq(cookSession.householdId, householdId),
      ),
    );
  if (!session) return null;
  const [recipe, stock, chat] = await Promise.all([
    getRecipe(db, householdId, lang, session.recipeId),
    listActiveItems(db, householdId, lang),
    listChat(db, sessionId),
  ]);
  if (!recipe) return null;

  // The soonest-expiring item of each ingredient (the list is sorted so).
  const atHome = new Map<string, (typeof stock)[number]>();
  for (const item of stock) {
    if (!atHome.has(item.ingredientId)) atHome.set(item.ingredientId, item);
  }
  const deduct: DeductRow[] = [];
  const seen = new Set<string>();
  for (const ingredient of recipe.ingredients) {
    const item = atHome.get(ingredient.ingredientId);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    deduct.push({
      inventoryItemId: item.id,
      name: ingredient.name,
      have: item.quantity,
      amount: ingredient.amount,
      unit: ingredient.unit,
      note: ingredient.note,
    });
  }

  return {
    sessionId: session.id,
    status: session.status,
    currentStep: session.currentStep,
    recipe,
    deduct,
    chat,
  };
}

export async function setStep(
  db: Database,
  householdId: string,
  sessionId: string,
  step: number,
) {
  await ownSession(db, householdId, sessionId);
  await db
    .update(cookSession)
    .set({ currentStep: step })
    .where(eq(cookSession.id, sessionId));
}

/** What is left of an item after cooking; "" means it was used up. */
export type Used = { inventoryItemId: string; quantityLeft: string };

/**
 * Ends a session: deducts what was used from the inventory, saves the
 * rating (which also keeps the recipe in the cookbook) and suggests
 * restocking what ran out.
 */
export async function finishCooking(
  db: Database,
  scope: Scope,
  sessionId: string,
  input: { rating: number | null; used: Used[] },
) {
  const session = await ownSession(db, scope.householdId, sessionId);
  if (session.status !== "active") return;
  const ids = input.used.map((u) => u.inventoryItemId);
  const items = ids.length
    ? await db
        .select({ id: inventoryItem.id })
        .from(inventoryItem)
        .where(
          and(
            eq(inventoryItem.householdId, scope.householdId),
            eq(inventoryItem.status, "active"),
            inArray(inventoryItem.id, ids),
          ),
        )
    : [];
  const valid = new Set(items.map((i) => i.id));

  await db.transaction(async (tx) => {
    for (const used of input.used) {
      if (!valid.has(used.inventoryItemId)) continue;
      const left = used.quantityLeft.trim();
      await tx
        .update(inventoryItem)
        .set(left ? { quantity: left } : { status: "used_up" })
        .where(eq(inventoryItem.id, used.inventoryItemId));
      await tx.insert(inventoryEvent).values({
        householdId: scope.householdId,
        inventoryItemId: used.inventoryItemId,
        kind: left ? "cooked" : "used_up",
        quantityAfter: left || null,
        cookSessionId: sessionId,
        userId: scope.userId,
      });
    }
    await tx
      .update(cookSession)
      .set({ status: "finished", finishedAt: new Date() })
      .where(eq(cookSession.id, sessionId));
  });
  if (input.rating != null) {
    await setRating(db, scope.householdId, session.recipeId, input.rating);
  }
  await suggestStaples(db, scope.householdId);
  return session.recipeId;
}
