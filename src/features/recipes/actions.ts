"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AiError, getAiDeps } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { HOME_TIME_ZONE, todayIn } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { currentLang } from "@/lib/i18n/server";
import { suggestRecipes, writeRecipeSteps } from "./server/generate";
import { addToShoppingList, setRating, setSaved } from "./server/recipes";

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
}
