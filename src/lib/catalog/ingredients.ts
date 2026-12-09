import { inArray } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { ingredient } from "@/lib/db/schema";
import { textKeys } from "@/lib/i18n/keys";
import { findKeysByText, writeTexts } from "@/lib/i18n/texts";

type NewIngredient = Omit<
  typeof ingredient.$inferInsert,
  "id" | "createdAt"
> & {
  /** Name in the language it was entered in. */
  name: string;
  lang: string;
  origin?: "ai" | "user";
};

/** Adds an ingredient to the shared catalog with its localized name. */
export async function createIngredient(db: Database, input: NewIngredient) {
  const { name, lang, origin = "ai", ...fields } = input;
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(ingredient).values(fields).returning();
    await writeTexts(
      tx,
      { [textKeys.ingredientName(row!.id)]: name.trim() },
      lang,
      origin,
    );
    return row!;
  });
}

/** Finds catalog ingredients whose name matches exactly (ignoring case). */
export async function findIngredientIdsByName(
  db: Database,
  name: string,
  lang: string,
): Promise<string[]> {
  const keys = await findKeysByText(db, "ingredient.", name, lang);
  const ids = keys
    .filter((k) => k.endsWith(".name"))
    .map((k) => k.slice("ingredient.".length, -".name".length));
  if (ids.length === 0) return [];
  // Skip names left behind by deleted ingredients.
  const existing = await db
    .select({ id: ingredient.id })
    .from(ingredient)
    .where(inArray(ingredient.id, ids));
  const found = new Set(existing.map((row) => row.id));
  return ids.filter((id) => found.has(id));
}
