import { eq } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { recipe } from "@/lib/db/schema";
import { textKeys } from "@/lib/i18n/keys";
import { deleteTextsWithPrefix } from "@/lib/i18n/texts";

/** Deletes a recipe with its steps, ingredients and all its texts. */
export async function deleteRecipe(
  db: Database,
  recipeId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(recipe).where(eq(recipe.id, recipeId));
    await deleteTextsWithPrefix(tx, textKeys.recipePrefix(recipeId));
  });
}
