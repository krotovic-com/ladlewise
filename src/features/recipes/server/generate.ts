import { eq } from "drizzle-orm";
import { z } from "zod";
import { listActiveItems } from "@/features/inventory/server/items";
import { runStructured, type AiDeps } from "@/lib/ai/run";
import { daysBetween } from "@/lib/dates";
import type { Database } from "@/lib/db/client";
import { tasteProfileSchema, type TasteProfile } from "@/lib/db/json-types";
import { userSettings } from "@/lib/db/schema";
import { UNITS } from "../amount";
import {
  getRecipe,
  replaceIdeas,
  type NewRecipe,
  type NewStep,
  type Scope,
  writeSteps,
} from "./recipes";

export type IdeaFilters = {
  /** Most minutes the whole recipe may take; 60 means "an hour or more". */
  time: 15 | 30 | 60 | null;
  mood: "comfort" | "light" | null;
  /** "have": only what is at home; "few_missing": a few things to buy are fine. */
  stock: "have" | "few_missing";
};

export const IDEA_COUNT = 4;

const ingredientSchema = z.object({
  name: z.string(),
  amount: z.number().nullable(),
  unit: z.enum(UNITS).nullable(),
  note: z.string(),
  optional: z.boolean(),
  staple: z.boolean(),
});

export const ideasSchema = z.object({
  ideas: z.array(
    z.object({
      title: z.string(),
      intro: z.string(),
      totalMinutes: z.number().int(),
      difficulty: z.enum(["easy", "medium", "hard"]),
      servings: z.number().int(),
      ingredients: z.array(ingredientSchema),
    }),
  ),
});

export const stepsSchema = z.object({
  equipment: z.array(z.string()),
  prep: z.array(z.object({ text: z.string() })),
  cook: z.array(
    z.object({ text: z.string(), timerMinutes: z.number().nullable() }),
  ),
});

const INGREDIENT_RULES = `Ingredients:
- name is the plain Czech product name in the nominative, with a capital first letter ("Kuřecí prsa", "Cibule", "Smetana na vaření"). When the ingredient is in the inventory, copy the inventory name exactly.
- amount and unit are metric: g, kg, ml, l, pcs (pieces), tsp, tbsp, pinch, to_taste. Leave both null when a metric amount makes no sense and put the amount in note instead ("2 hrsti").
- note is a short Czech detail ("nakrájená", "na ozdobu") or "".
- staple is true only for basics every kitchen has: salt, pepper, cooking oil, water, sugar, flour.
- optional is true when the dish works without it.`;

export const IDEAS_SYSTEM_PROMPT = `You are the cook in a Czech household kitchen app. You suggest dinner ideas from what the household has at home.

Rules:
- Write every text in Czech. Titles are short and appetizing, like a menu ("Krémové kuřecí rizoto se špenátem"). intro is one sentence on why this dish fits today.
- Build every idea around the inventory. Use items that expire soonest first; say so in intro when you do.
- Respect the person's diets and allergies strictly. Avoid what they dislike.
- totalMinutes is realistic for the whole recipe, prep included. difficulty is easy, medium or hard for a home cook of the given skill.
- Each idea differs in main ingredient or style.
- Leave out the steps; they are written later.

${INGREDIENT_RULES}`;

export const STEPS_SYSTEM_PROMPT = `You write cooking steps for a Czech household kitchen app. The app shows them one large step per screen.

Rules:
- Write every text in Czech, in the informal imperative ("Nakrájej cibuli najemno.").
- equipment lists the pots, pans, boards and appliances to put on the counter before starting ("Velký hrnec", "Prkénko a nůž").
- prep is mise en place: every cutting, grating, measuring and mixing that can be done before the heat goes on, one short task per entry with amounts.
- cook is the cooking itself. Cooking steps never wait for prep: all chopping is already done. One clear step per entry, with heat level, times and how to tell it is done.
- timerMinutes is set on a cook step that involves waiting a set time (simmering, baking, resting), otherwise null.
- Use the amounts for the given servings. Use metric units and °C.`;

export async function loadTasteProfile(
  db: Database,
  userId: string | null,
): Promise<TasteProfile> {
  if (userId) {
    const [row] = await db
      .select({ profile: userSettings.tasteProfile })
      .from(userSettings)
      .where(eq(userSettings.userId, userId));
    if (row) return tasteProfileSchema.parse(row.profile);
  }
  return tasteProfileSchema.parse({});
}

function describeProfile(profile: TasteProfile): string {
  const list = (items: string[]) => (items.length ? items.join(", ") : "none");
  return [
    `Diets (strict): ${list(profile.diets)}`,
    `Allergies (strict): ${list(profile.allergies)}`,
    `Dislikes: ${list(profile.dislikes)}`,
    `Favourite cuisines: ${list(profile.cuisines)}`,
    `Skill: ${profile.skillLevel}`,
  ].join("\n");
}

function describeFilters(filters: IdeaFilters): string {
  const time =
    filters.time === 15
      ? "at most 15 minutes"
      : filters.time === 30
        ? "at most 30 minutes"
        : filters.time === 60
          ? "an hour or more is fine"
          : "any";
  const mood =
    filters.mood === "comfort"
      ? "comfort food"
      : filters.mood === "light"
        ? "something light"
        : "any";
  const stock =
    filters.stock === "have"
      ? "only what is at home (staples are fine)"
      : "at most two or three things to buy";
  return `Time: ${time}\nMood: ${mood}\nIngredients: ${stock}`;
}

/** The user message for an ideas request. Exported for fixture tooling. */
export async function ideasPrompt(
  db: Database,
  scope: Scope,
  filters: IdeaFilters,
  today: string,
): Promise<string> {
  const [items, profile] = await Promise.all([
    listActiveItems(db, scope.householdId, scope.lang),
    loadTasteProfile(db, scope.userId),
  ]);
  const inventory = items.map((item) => {
    const parts = [item.name];
    if (item.quantity) parts.push(item.quantity);
    if (item.expiresOn) {
      const days = daysBetween(today, item.expiresOn);
      parts.push(days < 0 ? "expired" : `use within ${days} days`);
    }
    return `- ${parts.join(" · ")}`;
  });
  return [
    `Suggest ${IDEA_COUNT} recipes for ${profile.servings} servings.`,
    `Inventory, soonest to expire first:\n${inventory.join("\n") || "- (empty)"}`,
    `Wishes:\n${describeFilters(filters)}`,
    `Taste profile:\n${describeProfile(profile)}`,
  ].join("\n\n");
}

/** Asks Claude for recipe ideas from the inventory and stores them. */
export async function suggestRecipes(
  deps: AiDeps,
  scope: Scope,
  filters: IdeaFilters,
  today: string,
): Promise<string[]> {
  const prompt = await ideasPrompt(deps.db, scope, filters, today);
  const { data } = await runStructured(deps, {
    householdId: scope.householdId,
    userId: scope.userId,
    useCase: "recipe_ideas",
    system: IDEAS_SYSTEM_PROMPT,
    messages: [{ role: "user", content: prompt }],
    schema: ideasSchema,
    maxTokens: 8000,
  });
  const ideas: NewRecipe[] = data.ideas
    .filter((idea) => idea.title.trim() && idea.ingredients.length > 0)
    .map((idea) => ({
      ...idea,
      servings: Math.min(20, Math.max(1, idea.servings)),
      totalMinutes: idea.totalMinutes > 0 ? idea.totalMinutes : null,
      ingredients: idea.ingredients.filter((i) => i.name.trim()),
    }));
  return replaceIdeas(deps.db, scope, ideas);
}

/** The user message for a steps request. Exported for fixture tooling. */
export function stepsPrompt(recipe: {
  title: string;
  servings: number;
  ingredients: {
    name: string;
    amount: number | null;
    unit: string | null;
    note: string;
  }[];
}): string {
  const ingredients = recipe.ingredients.map((i) => {
    const amount = [i.amount, i.unit].filter((v) => v != null).join(" ");
    return `- ${[i.name, amount, i.note].filter(Boolean).join(" · ")}`;
  });
  return [
    `Recipe: ${recipe.title}`,
    `Servings: ${recipe.servings}`,
    `Ingredients:\n${ingredients.join("\n")}`,
  ].join("\n\n");
}

/** Writes the steps of a recipe that has none yet. */
export async function writeRecipeSteps(
  deps: AiDeps,
  scope: Scope,
  recipeId: string,
): Promise<void> {
  const recipe = await getRecipe(
    deps.db,
    scope.householdId,
    scope.lang,
    recipeId,
  );
  if (!recipe) throw new Error("Recipe not found.");
  if (recipe.steps.length > 0) return;
  const { data } = await runStructured(deps, {
    householdId: scope.householdId,
    userId: scope.userId,
    useCase: "recipe_ideas",
    system: STEPS_SYSTEM_PROMPT,
    messages: [{ role: "user", content: stepsPrompt(recipe) }],
    schema: stepsSchema,
    maxTokens: 6000,
  });
  const steps: NewStep[] = [
    ...data.equipment
      .filter((text) => text.trim())
      .map((text) => ({ phase: "table" as const, text, timerSeconds: null })),
    ...data.prep
      .filter((s) => s.text.trim())
      .map((s) => ({
        phase: "prep" as const,
        text: s.text,
        timerSeconds: null,
      })),
    ...data.cook
      .filter((s) => s.text.trim())
      .map((s) => ({
        phase: "cook" as const,
        text: s.text,
        timerSeconds:
          s.timerMinutes && s.timerMinutes > 0
            ? Math.round(s.timerMinutes * 60)
            : null,
      })),
  ];
  await writeSteps(deps.db, scope, recipeId, steps);
}
