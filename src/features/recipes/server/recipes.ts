import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  lt,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { ingredientIdFor } from "@/features/inventory/server/items";
import { deleteRecipe } from "@/lib/catalog/recipes";
import type { Database } from "@/lib/db/client";
import {
  cookSession,
  inventoryItem,
  recipe,
  recipeIngredient,
  recipeStep,
  shoppingItem,
  translations,
} from "@/lib/db/schema";
import { textKeys } from "@/lib/i18n/keys";
import { writeTexts } from "@/lib/i18n/texts";
import type { Unit } from "../amount";

export type Scope = {
  householdId: string;
  userId: string | null;
  lang: string;
};
export type Difficulty = "easy" | "medium" | "hard";
export type Phase = "table" | "prep" | "cook";

export type NewIngredient = {
  name: string;
  amount: number | null;
  unit: Unit | null;
  note: string;
  optional: boolean;
  staple: boolean;
};
export type NewRecipe = {
  title: string;
  intro: string;
  totalMinutes: number | null;
  difficulty: Difficulty | null;
  servings: number;
  ingredients: NewIngredient[];
};
export type NewStep = {
  phase: Phase;
  text: string;
  timerSeconds: number | null;
};

/** Texts of many keys in one language, with a fallback language. */
async function texts(
  db: Database,
  keys: string[],
  lang: string,
  fallbackLang = "cs",
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (keys.length === 0) return result;
  const rows = await db
    .select({
      key: translations.key,
      lang: translations.lang,
      value: translations.value,
    })
    .from(translations)
    .where(
      and(
        inArray(translations.key, keys),
        inArray(translations.lang, [lang, fallbackLang]),
      ),
    );
  for (const row of rows) {
    if (row.lang === lang || !result.has(row.key)) {
      result.set(row.key, row.value);
    }
  }
  return result;
}

/** Ingredient ids the household has in its inventory now. */
async function ingredientsAtHome(db: Database, householdId: string) {
  const rows = await db
    .selectDistinct({ id: inventoryItem.ingredientId })
    .from(inventoryItem)
    .where(
      and(
        eq(inventoryItem.householdId, householdId),
        eq(inventoryItem.status, "active"),
      ),
    );
  return new Set(rows.map((r) => r.id));
}

async function insertRecipe(
  db: Database,
  scope: Scope,
  data: NewRecipe,
  extra: { source: "ai" | "url"; sourceUrl?: string; suggestedAt?: Date },
): Promise<string> {
  const ingredientIds: string[] = [];
  for (const ingredient of data.ingredients) {
    ingredientIds.push(
      await ingredientIdFor(db, ingredient.name, scope.lang, { origin: "ai" }),
    );
  }
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(recipe)
      .values({
        householdId: scope.householdId,
        source: extra.source,
        sourceUrl: extra.sourceUrl ?? null,
        servings: data.servings,
        totalMinutes: data.totalMinutes,
        difficulty: data.difficulty,
        suggestedAt: extra.suggestedAt ?? null,
        sourceLang: scope.lang,
        createdBy: scope.userId,
      })
      .returning({ id: recipe.id });
    const id = row!.id;
    if (data.ingredients.length > 0) {
      await tx.insert(recipeIngredient).values(
        data.ingredients.map((ingredient, position) => ({
          recipeId: id,
          position,
          ingredientId: ingredientIds[position]!,
          amount: ingredient.amount,
          unit: ingredient.unit,
          optional: ingredient.optional,
          staple: ingredient.staple,
        })),
      );
    }
    const values: Record<string, string> = {
      [textKeys.recipeTitle(id)]: data.title.trim(),
    };
    if (data.intro.trim()) values[textKeys.recipeIntro(id)] = data.intro.trim();
    data.ingredients.forEach((ingredient, position) => {
      if (ingredient.note.trim()) {
        values[textKeys.recipeIngredientNote(id, position)] =
          ingredient.note.trim();
      }
    });
    await writeTexts(tx, values, scope.lang, "ai");
    return id;
  });
}

/**
 * Stores a new round of AI ideas. Unsaved ideas from earlier rounds go,
 * unless someone cooked them.
 */
export async function replaceIdeas(
  db: Database,
  scope: Scope,
  ideas: NewRecipe[],
  now = new Date(),
): Promise<string[]> {
  const stale = await db
    .select({ id: recipe.id })
    .from(recipe)
    .where(
      and(
        eq(recipe.householdId, scope.householdId),
        eq(recipe.saved, false),
        or(
          and(isNotNull(recipe.suggestedAt), lt(recipe.suggestedAt, now)),
          // Imports nobody kept for a day.
          and(
            eq(recipe.source, "url"),
            lt(recipe.createdAt, new Date(now.getTime() - 24 * 3600 * 1000)),
          ),
        ),
        notExists(
          db
            .select({ one: sql`1` })
            .from(cookSession)
            .where(eq(cookSession.recipeId, recipe.id)),
        ),
      ),
    );
  for (const { id } of stale) await deleteRecipe(db, id);
  const ids: string[] = [];
  for (const idea of ideas) {
    ids.push(
      await insertRecipe(db, scope, idea, { source: "ai", suggestedAt: now }),
    );
  }
  return ids;
}

/** A recipe read from a web page, unsaved until the person keeps it. */
export async function addImportedRecipe(
  db: Database,
  scope: Scope,
  data: NewRecipe,
  steps: NewStep[],
  sourceUrl: string,
): Promise<string> {
  const id = await insertRecipe(db, scope, data, { source: "url", sourceUrl });
  await writeSteps(db, scope, id, steps);
  return id;
}

/**
 * Replaces a recipe's content with an AI-adjusted version, keeping its id,
 * rating and place in the cookbook. `tweak` is what the person asked for.
 */
export async function replaceRecipeContent(
  db: Database,
  scope: Scope,
  id: string,
  data: NewRecipe,
  steps: NewStep[],
  tweak: string,
) {
  await ownRecipe(db, scope.householdId, id);
  const ingredientIds: string[] = [];
  for (const ingredient of data.ingredients) {
    ingredientIds.push(
      await ingredientIdFor(db, ingredient.name, scope.lang, { origin: "ai" }),
    );
  }
  await db.transaction(async (tx) => {
    await tx
      .update(recipe)
      .set({
        servings: data.servings,
        totalMinutes: data.totalMinutes,
        difficulty: data.difficulty,
      })
      .where(eq(recipe.id, id));
    await tx.delete(recipeIngredient).where(eq(recipeIngredient.recipeId, id));
    await tx
      .delete(translations)
      .where(
        sql`${translations.key} like ${`recipe.${id}.ingredient.%`} or ${translations.key} = ${textKeys.recipeIntro(id)}`,
      );
    if (data.ingredients.length > 0) {
      await tx.insert(recipeIngredient).values(
        data.ingredients.map((ingredient, position) => ({
          recipeId: id,
          position,
          ingredientId: ingredientIds[position]!,
          amount: ingredient.amount,
          unit: ingredient.unit,
          optional: ingredient.optional,
          staple: ingredient.staple,
        })),
      );
    }
    const values: Record<string, string> = {
      [textKeys.recipeTitle(id)]: data.title.trim(),
      [textKeys.recipeTweak(id)]: tweak.trim(),
    };
    if (data.intro.trim()) values[textKeys.recipeIntro(id)] = data.intro.trim();
    data.ingredients.forEach((ingredient, position) => {
      if (ingredient.note.trim()) {
        values[textKeys.recipeIngredientNote(id, position)] =
          ingredient.note.trim();
      }
    });
    await writeTexts(tx, values, scope.lang, "ai");
  });
  await writeSteps(db, scope, id, steps);
}

export type RecipeCard = {
  id: string;
  title: string;
  totalMinutes: number | null;
  difficulty: Difficulty | null;
  servings: number;
  rating: number | null;
  source: "ai" | "url";
  cookedCount: number;
  /** What the AI was asked to change, if anything. */
  tweak: string;
  /** Names of ingredients from the inventory. */
  uses: string[];
  /** Names of ingredients to buy (staples are left out). */
  missing: { name: string; optional: boolean }[];
};

async function cards(
  db: Database,
  householdId: string,
  lang: string,
  rows: (typeof recipe.$inferSelect)[],
): Promise<RecipeCard[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [ingredients, atHome, cooked] = await Promise.all([
    db
      .select()
      .from(recipeIngredient)
      .where(inArray(recipeIngredient.recipeId, ids))
      .orderBy(asc(recipeIngredient.position)),
    ingredientsAtHome(db, householdId),
    db
      .select({
        recipeId: cookSession.recipeId,
        count: sql<number>`count(*)::int`,
      })
      .from(cookSession)
      .where(
        and(
          inArray(cookSession.recipeId, ids),
          eq(cookSession.status, "finished"),
        ),
      )
      .groupBy(cookSession.recipeId),
  ]);
  const names = await texts(
    db,
    [
      ...ids.map(textKeys.recipeTitle),
      ...ids.map(textKeys.recipeTweak),
      ...new Set(
        ingredients.map((i) => textKeys.ingredientName(i.ingredientId)),
      ),
    ],
    lang,
  );
  const cookedBy = new Map(cooked.map((c) => [c.recipeId, c.count]));
  return rows.map((row) => {
    const own = ingredients.filter((i) => i.recipeId === row.id);
    const name = (i: (typeof own)[number]) =>
      names.get(textKeys.ingredientName(i.ingredientId)) ?? "";
    return {
      id: row.id,
      title: names.get(textKeys.recipeTitle(row.id)) ?? "",
      totalMinutes: row.totalMinutes,
      difficulty: row.difficulty,
      servings: row.servings,
      rating: row.rating,
      source: row.source,
      cookedCount: cookedBy.get(row.id) ?? 0,
      tweak: names.get(textKeys.recipeTweak(row.id)) ?? "",
      uses: own.filter((i) => atHome.has(i.ingredientId)).map(name),
      missing: own
        .filter((i) => !atHome.has(i.ingredientId) && !i.staple)
        .map((i) => ({ name: name(i), optional: i.optional })),
    };
  });
}

/** The latest round of unsaved AI ideas. */
export async function listIdeas(
  db: Database,
  householdId: string,
  lang: string,
) {
  const latest = db
    .select({ at: sql`max(${recipe.suggestedAt})` })
    .from(recipe)
    .where(and(eq(recipe.householdId, householdId), eq(recipe.saved, false)));
  const rows = await db
    .select()
    .from(recipe)
    .where(
      and(
        eq(recipe.householdId, householdId),
        eq(recipe.saved, false),
        sql`${recipe.suggestedAt} = (${latest})`,
      ),
    )
    .orderBy(asc(recipe.createdAt));
  return cards(db, householdId, lang, rows);
}

/** Saved recipes, newest first. */
export async function listCookbook(
  db: Database,
  householdId: string,
  lang: string,
) {
  const rows = await db
    .select()
    .from(recipe)
    .where(and(eq(recipe.householdId, householdId), eq(recipe.saved, true)))
    .orderBy(desc(recipe.createdAt));
  return cards(db, householdId, lang, rows);
}

export type RecipeIngredientView = {
  position: number;
  ingredientId: string;
  name: string;
  amount: number | null;
  unit: Unit | null;
  note: string;
  optional: boolean;
  staple: boolean;
  have: boolean;
  onShoppingList: boolean;
};
export type RecipeView = {
  id: string;
  title: string;
  intro: string;
  servings: number;
  totalMinutes: number | null;
  difficulty: Difficulty | null;
  rating: number | null;
  saved: boolean;
  source: "ai" | "url";
  sourceUrl: string | null;
  ingredients: RecipeIngredientView[];
  steps: {
    position: number;
    phase: Phase;
    text: string;
    timerSeconds: number | null;
  }[];
};

export async function getRecipe(
  db: Database,
  householdId: string,
  lang: string,
  id: string,
): Promise<RecipeView | null> {
  const [row] = await db
    .select()
    .from(recipe)
    .where(and(eq(recipe.id, id), eq(recipe.householdId, householdId)));
  if (!row) return null;
  const [ingredients, steps, atHome, shopping] = await Promise.all([
    db
      .select()
      .from(recipeIngredient)
      .where(eq(recipeIngredient.recipeId, id))
      .orderBy(asc(recipeIngredient.position)),
    db
      .select()
      .from(recipeStep)
      .where(eq(recipeStep.recipeId, id))
      .orderBy(asc(recipeStep.position)),
    ingredientsAtHome(db, householdId),
    db
      .selectDistinct({ id: shoppingItem.ingredientId })
      .from(shoppingItem)
      .where(
        and(
          eq(shoppingItem.householdId, householdId),
          eq(shoppingItem.status, "open"),
        ),
      ),
  ]);
  const listed = new Set(shopping.map((s) => s.id));
  const t = await texts(
    db,
    [
      textKeys.recipeTitle(id),
      textKeys.recipeIntro(id),
      ...ingredients.map((i) => textKeys.ingredientName(i.ingredientId)),
      ...ingredients.map((i) => textKeys.recipeIngredientNote(id, i.position)),
      ...steps.map((s) => textKeys.recipeStep(id, s.position)),
    ],
    lang,
  );
  return {
    id,
    title: t.get(textKeys.recipeTitle(id)) ?? "",
    intro: t.get(textKeys.recipeIntro(id)) ?? "",
    servings: row.servings,
    totalMinutes: row.totalMinutes,
    difficulty: row.difficulty,
    rating: row.rating,
    saved: row.saved,
    source: row.source,
    sourceUrl: row.sourceUrl,
    ingredients: ingredients.map((i) => ({
      position: i.position,
      ingredientId: i.ingredientId,
      name: t.get(textKeys.ingredientName(i.ingredientId)) ?? "",
      amount: i.amount,
      unit: i.unit,
      note: t.get(textKeys.recipeIngredientNote(id, i.position)) ?? "",
      optional: i.optional,
      staple: i.staple,
      have: atHome.has(i.ingredientId),
      onShoppingList: listed.has(i.ingredientId),
    })),
    steps: steps.map((s) => ({
      position: s.position,
      phase: s.phase,
      text: t.get(textKeys.recipeStep(id, s.position)) ?? "",
      timerSeconds: s.timerSeconds,
    })),
  };
}

async function ownRecipe(db: Database, householdId: string, id: string) {
  const [row] = await db
    .select({ id: recipe.id })
    .from(recipe)
    .where(and(eq(recipe.id, id), eq(recipe.householdId, householdId)));
  if (!row) throw new Error("Recipe not found.");
}

/** Replaces the recipe's steps (equipment, prep and cooking). */
export async function writeSteps(
  db: Database,
  scope: Scope,
  id: string,
  steps: NewStep[],
) {
  await ownRecipe(db, scope.householdId, id);
  await db.transaction(async (tx) => {
    await tx.delete(recipeStep).where(eq(recipeStep.recipeId, id));
    await tx
      .delete(translations)
      .where(sql`${translations.key} like ${`recipe.${id}.step.%`}`);
    if (steps.length === 0) return;
    await tx.insert(recipeStep).values(
      steps.map((step, position) => ({
        recipeId: id,
        position,
        phase: step.phase,
        timerSeconds: step.timerSeconds,
      })),
    );
    await writeTexts(
      tx,
      Object.fromEntries(
        steps.map((step, position) => [
          textKeys.recipeStep(id, position),
          step.text.trim(),
        ]),
      ),
      scope.lang,
      "ai",
    );
  });
}

export async function setSaved(
  db: Database,
  householdId: string,
  id: string,
  saved: boolean,
) {
  await ownRecipe(db, householdId, id);
  await db.update(recipe).set({ saved }).where(eq(recipe.id, id));
}

/** Rating a recipe also keeps it in the cookbook. */
export async function setRating(
  db: Database,
  householdId: string,
  id: string,
  rating: number | null,
) {
  await ownRecipe(db, householdId, id);
  await db
    .update(recipe)
    .set(rating == null ? { rating } : { rating, saved: true })
    .where(eq(recipe.id, id));
}

/** Puts one recipe ingredient on the shopping list (once). */
export async function addToShoppingList(
  db: Database,
  scope: Scope,
  recipeId: string,
  ingredientId: string,
  quantity: string,
) {
  await ownRecipe(db, scope.householdId, recipeId);
  const [open] = await db
    .select({ id: shoppingItem.id })
    .from(shoppingItem)
    .where(
      and(
        eq(shoppingItem.householdId, scope.householdId),
        eq(shoppingItem.ingredientId, ingredientId),
        eq(shoppingItem.status, "open"),
      ),
    );
  if (open) return;
  await db.insert(shoppingItem).values({
    householdId: scope.householdId,
    ingredientId,
    quantity,
    source: "recipe",
    recipeId,
    createdBy: scope.userId,
  });
}
