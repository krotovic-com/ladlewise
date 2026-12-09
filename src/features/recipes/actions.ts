"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AiError, getAiDeps } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { HOME_TIME_ZONE, todayIn } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { currentLang } from "@/lib/i18n/server";
import { serverEnv } from "@/lib/env";
import { getT } from "@/lib/i18n/server";
import { formatAmount } from "./amount";
import { PageError } from "./server/fetch-page";
import {
  ImportError,
  importRecipe,
  MAX_TWEAK_LENGTH,
  suggestRecipes,
  tweakRecipe,
  writeRecipeSteps,
} from "./server/generate";
import {
  addToShoppingList,
  getRecipe,
  setRating,
  setSaved,
} from "./server/recipes";
import { unitStrings } from "./strings";

async function scope() {
  const user = await requireUser();
  if (!user.householdId) throw new Error("The user has no household.");
  return {
    householdId: user.householdId,
    userId: user.id,
    lang: currentLang(),
  };
}

export type AiOutcome =
  { ok: true } | { ok: false; error: "no_key" | "budget_exceeded" | "failed" };

function aiFailure(error: unknown): AiOutcome {
  if (
    error instanceof AiError &&
    (error.code === "no_key" || error.code === "budget_exceeded")
  ) {
    return { ok: false, error: error.code };
  }
  console.error("Recipe AI call failed", error);
  return { ok: false, error: "failed" };
}

const filtersSchema = z.object({
  time: z.union([z.literal(15), z.literal(30), z.literal(60)]).nullable(),
  mood: z.enum(["comfort", "light"]).nullable(),
  stock: z.enum(["have", "few_missing"]),
});

export async function suggestRecipesAction(
  filters: unknown,
): Promise<AiOutcome> {
  const s = await scope();
  try {
    await suggestRecipes(
      getAiDeps(),
      s,
      filtersSchema.parse(filters),
      todayIn(HOME_TIME_ZONE),
    );
  } catch (error) {
    return aiFailure(error);
  }
  revalidatePath("/recipes", "layout");
  return { ok: true };
}

export async function writeStepsAction(id: string): Promise<AiOutcome> {
  const s = await scope();
  try {
    await writeRecipeSteps(getAiDeps(), s, z.uuid().parse(id));
  } catch (error) {
    return aiFailure(error);
  }
  revalidatePath(`/recipes/${id}`);
  return { ok: true };
}

export async function setSavedAction(id: string, saved: boolean) {
  const s = await scope();
  await setSaved(
    getDb(),
    s.householdId,
    z.uuid().parse(id),
    z.boolean().parse(saved),
  );
  revalidatePath("/recipes", "layout");
}

export async function setRatingAction(id: string, rating: number | null) {
  const s = await scope();
  await setRating(
    getDb(),
    s.householdId,
    z.uuid().parse(id),
    z.number().int().min(1).max(5).nullable().parse(rating),
  );
  revalidatePath("/recipes", "layout");
}

export async function addToShoppingListAction(
  recipeId: string,
  ingredientId: string,
  quantity: string,
) {
  const s = await scope();
  await addToShoppingList(
    getDb(),
    s,
    z.uuid().parse(recipeId),
    z.uuid().parse(ingredientId),
    z.string().max(100).parse(quantity),
  );
  revalidatePath(`/recipes/${recipeId}`);
  revalidatePath("/shopping");
}

export type ImportOutcome =
  | { ok: true; id: string }
  | {
      ok: false;
      error:
        | PageError["code"]
        | ImportError["code"]
        | "no_key"
        | "budget_exceeded"
        | "failed";
    };

export async function importRecipeAction(url: string): Promise<ImportOutcome> {
  const s = await scope();
  try {
    const id = await importRecipe(
      getAiDeps(),
      s,
      z.string().min(1).max(2000).parse(url),
      { allowPrivate: serverEnv().RECIPE_IMPORT_ALLOW_PRIVATE === "1" },
    );
    return { ok: true, id };
  } catch (error) {
    if (error instanceof PageError || error instanceof ImportError) {
      return { ok: false, error: error.code };
    }
    const outcome = aiFailure(error);
    return outcome.ok ? { ok: false, error: "failed" } : outcome;
  }
}

export async function tweakRecipeAction(
  id: string,
  request: string,
): Promise<AiOutcome> {
  const s = await scope();
  try {
    await tweakRecipe(
      getAiDeps(),
      s,
      z.uuid().parse(id),
      z.string().trim().min(1).max(MAX_TWEAK_LENGTH).parse(request),
    );
  } catch (error) {
    return aiFailure(error);
  }
  revalidatePath("/recipes", "layout");
  return { ok: true };
}

/** Puts every missing (non-staple) ingredient on the shopping list. */
export async function addMissingToShoppingListAction(id: string) {
  const s = await scope();
  const recipeId = z.uuid().parse(id);
  const db = getDb();
  const [recipe, t] = await Promise.all([
    getRecipe(db, s.householdId, s.lang, recipeId),
    getT(),
  ]);
  if (!recipe) throw new Error("Recipe not found.");
  const units = unitStrings(t);
  for (const ingredient of recipe.ingredients) {
    if (ingredient.have || ingredient.staple || ingredient.onShoppingList) {
      continue;
    }
    await addToShoppingList(
      db,
      s,
      recipeId,
      ingredient.ingredientId,
      formatAmount(ingredient, 1, s.lang, units),
    );
  }
  revalidatePath("/recipes", "layout");
  revalidatePath("/shopping");
}
