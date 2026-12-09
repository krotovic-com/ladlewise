import { eq, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedOwner } from "@/lib/auth/seed-owner";
import {
  createIngredient,
  findIngredientIdsByName,
} from "@/lib/catalog/ingredients";
import { deleteRecipe } from "@/lib/catalog/recipes";
import { tasteProfileSchema } from "@/lib/db/json-types";
import * as s from "@/lib/db/schema";
import { textKeys } from "@/lib/i18n/keys";
import { TranslationStore } from "@/lib/i18n/store";
import { writeTexts } from "@/lib/i18n/texts";
import { connectTestDb } from "./test-db";

const { db, pool } = connectTestDb();

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await db.delete(s.organization);
  await db.delete(s.user);
  await db.delete(s.ingredient);
  await db
    .delete(s.translations)
    .where(like(s.translations.key, "ingredient.%"));
  await db.delete(s.translations).where(like(s.translations.key, "recipe.%"));
});

async function household() {
  return seedOwner(db, {
    email: "cook@example.com",
    name: "Cook",
    household: "Kuchyně",
  });
}

describe("ingredient catalog", () => {
  it("stores names in translations and finds them ignoring case", async () => {
    const carrot = await createIngredient(db, {
      name: "Mrkev",
      lang: "cs",
      category: "produce",
      defaultLocation: "fridge",
    });

    const name = await new TranslationStore(db).texts(
      [textKeys.ingredientName(carrot.id)],
      "cs",
    );
    expect(name.get(textKeys.ingredientName(carrot.id))).toBe("Mrkev");
    expect(await findIngredientIdsByName(db, " mrkev ", "cs")).toEqual([
      carrot.id,
    ]);
    expect(await findIngredientIdsByName(db, "Cibule", "cs")).toEqual([]);
  });

  it("cannot be deleted while an inventory item uses it", async () => {
    const { userId, householdId } = await household();
    const milk = await createIngredient(db, {
      name: "Mléko",
      lang: "cs",
      category: "dairy",
    });
    await db.insert(s.inventoryItem).values({
      householdId,
      ingredientId: milk.id,
      quantity: "půl litru",
      location: "fridge",
      expiresOn: "2026-12-12",
      expirySource: "ai",
      addedBy: userId,
    });

    await expect(
      db.delete(s.ingredient).where(eq(s.ingredient.id, milk.id)),
    ).rejects.toThrow();
  });
});

describe("household data", () => {
  it("is deleted with its household", async () => {
    const { userId, householdId } = await household();
    const egg = await createIngredient(db, { name: "Vejce", lang: "cs" });
    const [item] = await db
      .insert(s.inventoryItem)
      .values({
        householdId,
        ingredientId: egg.id,
        quantity: "asi 6",
        location: "fridge",
      })
      .returning();
    await db.insert(s.inventoryEvent).values({
      householdId,
      inventoryItemId: item!.id,
      kind: "added",
      userId,
    });
    await db.insert(s.shoppingItem).values({
      householdId,
      ingredientId: egg.id,
      source: "manual",
      quantity: "10",
    });
    await db.insert(s.aiSettings).values({ householdId });

    await db.delete(s.organization).where(eq(s.organization.id, householdId));

    expect(await db.select().from(s.inventoryItem)).toHaveLength(0);
    expect(await db.select().from(s.inventoryEvent)).toHaveLength(0);
    expect(await db.select().from(s.shoppingItem)).toHaveLength(0);
    expect(await db.select().from(s.aiSettings)).toHaveLength(0);
    // The shared catalog stays.
    expect(await db.select().from(s.ingredient)).toHaveLength(1);
  });

  it("defaults the AI spend cap to 10 EUR", async () => {
    const { householdId } = await household();
    const [settings] = await db
      .insert(s.aiSettings)
      .values({ householdId })
      .returning();
    expect(settings).toMatchObject({
      monthlyCapEur: 10,
      models: {},
      encryptedApiKey: null,
    });
  });
});

describe("recipes", () => {
  it("keeps texts in translations and removes them with the recipe", async () => {
    const { userId, householdId } = await household();
    const onion = await createIngredient(db, { name: "Cibule", lang: "cs" });
    const [r] = await db
      .insert(s.recipe)
      .values({
        householdId,
        source: "ai",
        servings: 2,
        totalMinutes: 30,
        createdBy: userId,
      })
      .returning();
    await db.insert(s.recipeIngredient).values({
      recipeId: r!.id,
      position: 1,
      ingredientId: onion.id,
      amount: 1.5,
      unit: "pcs",
    });
    await db.insert(s.recipeStep).values([
      { recipeId: r!.id, position: 1, phase: "prep" },
      { recipeId: r!.id, position: 2, phase: "cook", timerSeconds: 300 },
    ]);
    await writeTexts(
      db,
      {
        [textKeys.recipeTitle(r!.id)]: "Cibulačka",
        [textKeys.recipeStep(r!.id, 1)]: "Nakrájejte cibuli.",
        [textKeys.recipeStep(r!.id, 2)]: "Duste 5 minut.",
      },
      "cs",
      "ai",
    );

    const [ing] = await db.select().from(s.recipeIngredient);
    expect(ing?.amount).toBe(1.5);

    await deleteRecipe(db, r!.id);

    expect(await db.select().from(s.recipeStep)).toHaveLength(0);
    expect(await db.select().from(s.recipeIngredient)).toHaveLength(0);
    expect(
      await db
        .select()
        .from(s.translations)
        .where(like(s.translations.key, "recipe.%")),
    ).toHaveLength(0);
  });

  it("rejects two steps at the same position", async () => {
    const { householdId } = await household();
    const [r] = await db
      .insert(s.recipe)
      .values({
        householdId,
        source: "url",
        sourceUrl: "https://example.com",
        servings: 4,
      })
      .returning();
    await db
      .insert(s.recipeStep)
      .values({ recipeId: r!.id, position: 1, phase: "table" });
    await expect(
      db
        .insert(s.recipeStep)
        .values({ recipeId: r!.id, position: 1, phase: "prep" }),
    ).rejects.toThrow();
  });
});

describe("taste profile", () => {
  it("fills defaults and round-trips through JSON", async () => {
    const { userId } = await household();
    const profile = tasteProfileSchema.parse({ allergies: ["arašídy"] });
    await db.insert(s.userSettings).values({ userId, tasteProfile: profile });

    const [row] = await db.select().from(s.userSettings);
    expect(row?.tasteProfile).toEqual({
      diets: [],
      allergies: ["arašídy"],
      dislikes: [],
      cuisines: [],
      servings: 2,
      skillLevel: "intermediate",
    });
  });
});
