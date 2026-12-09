import { eq } from "drizzle-orm";
import { z } from "zod";
import { listActiveItems } from "@/features/inventory/server/items";
import { runStructured, type AiDeps } from "@/lib/ai/run";
import { daysBetween } from "@/lib/dates";
import type { Database } from "@/lib/db/client";
import {
  APPLIANCES_HEADING,
  equipmentForPrompt,
} from "@/features/equipment/server/equipment";
import { tasteProfileSchema, type TasteProfile } from "@/lib/db/json-types";
import { userSettings } from "@/lib/db/schema";
import { UNITS } from "../amount";
import { fetchPage, parseRecipeUrl, recipeTextFromHtml } from "./fetch-page";
import {
  addImportedRecipe,
  getRecipe,
  replaceIdeas,
  replaceRecipeContent,
  type RecipeView,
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

const STEP_RULES = `Steps:
- Write steps in the informal imperative ("Nakrájej cibuli najemno.").
- equipment lists the pots, pans, boards and appliances to put on the counter before starting ("Velký hrnec", "Prkénko a nůž").
- prep is mise en place: every cutting, grating, measuring and mixing that can be done before the heat goes on, one short task per entry with amounts.
- cook is the cooking itself. Cooking steps never wait for prep: all chopping is already done. One clear step per entry, with heat level, times and how to tell it is done.
- timerMinutes is set on a cook step that involves waiting a set time (simmering, baking, resting), otherwise null.
- Use metric units and °C.`;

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

const recipeFields = {
  title: z.string(),
  intro: z.string(),
  totalMinutes: z.number().int(),
  difficulty: z.enum(["easy", "medium", "hard"]),
  servings: z.number().int(),
  ingredients: z.array(ingredientSchema),
  ...stepsSchema.shape,
};

/** A whole recipe with steps, for imports and AI tweaks. */
export const fullRecipeSchema = z.object(recipeFields);
export const importSchema = z.object({
  /** False when the page holds no recipe. */
  found: z.boolean(),
  ...recipeFields,
});

export const IMPORT_SYSTEM_PROMPT = `You read a recipe from a web page and rewrite it for a Czech household kitchen app.

Rules:
- Set found to false, with empty fields, when the page holds no recipe.
- Stay faithful to the original dish, amounts and servings. Translate to Czech when the page is in another language, and convert cups, ounces and °F to metric and °C.
- title is the dish name in Czech. intro is one short sentence about the dish.
- totalMinutes is the whole time, prep included; estimate it when the page does not say.

${INGREDIENT_RULES}

${STEP_RULES}`;

export const TWEAK_SYSTEM_PROMPT = `You adjust a recipe in a Czech household kitchen app to what the cook asks ("na 4 porce", "bez lepku", "vegetariánsky", "rychleji").

Rules:
- Return the whole adjusted recipe. Change only what the request needs; keep everything else as it was.
- Recalculate amounts when servings change. Replace ingredients that the request rules out with good substitutes and say so in intro.
- Write every text in Czech.

${INGREDIENT_RULES}

${STEP_RULES}`;

type StepsData = z.infer<typeof stepsSchema>;

function toSteps(data: StepsData): NewStep[] {
  return [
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
}

function toRecipe(data: z.infer<typeof fullRecipeSchema>): NewRecipe {
  return {
    title: data.title,
    intro: data.intro,
    difficulty: data.difficulty,
    servings: Math.min(20, Math.max(1, data.servings)),
    totalMinutes: data.totalMinutes > 0 ? data.totalMinutes : null,
    ingredients: data.ingredients.filter((i) => i.name.trim()),
  };
}

export class ImportError extends Error {
  constructor(readonly code: "not_recipe") {
    super(code);
  }
}

/**
 * Reads a recipe from a web page into an unsaved recipe. Throws PageError
 * when the page cannot be read and ImportError when it holds no recipe.
 */
export async function importRecipe(
  deps: AiDeps,
  scope: Scope,
  input: string,
  { allowPrivate = false } = {},
): Promise<string> {
  const url = parseRecipeUrl(input);
  const text = recipeTextFromHtml(await fetchPage(url, { allowPrivate }));
  const { data } = await runStructured(deps, {
    householdId: scope.householdId,
    userId: scope.userId,
    useCase: "recipe_ideas",
    system: IMPORT_SYSTEM_PROMPT,
    messages: [{ role: "user", content: importPrompt(url.href, text) }],
    schema: importSchema,
    maxTokens: 8000,
  });
  if (!data.found || !data.title.trim() || data.ingredients.length === 0) {
    throw new ImportError("not_recipe");
  }
  return addImportedRecipe(
    deps.db,
    scope,
    toRecipe(data),
    toSteps(data),
    url.href,
  );
}

/** The user message for an import. Exported for fixture tooling. */
export function importPrompt(url: string, text: string): string {
  return `Page: ${url}\n\n${text}`;
}

/** The user message for a tweak. Exported for fixture tooling. */
export function tweakPrompt(recipe: RecipeView, request: string): string {
  const current = {
    title: recipe.title,
    intro: recipe.intro,
    totalMinutes: recipe.totalMinutes,
    difficulty: recipe.difficulty,
    servings: recipe.servings,
    ingredients: recipe.ingredients.map((i) => ({
      name: i.name,
      amount: i.amount,
      unit: i.unit,
      note: i.note,
      optional: i.optional,
      staple: i.staple,
    })),
    equipment: recipe.steps
      .filter((s) => s.phase === "table")
      .map((s) => s.text),
    prep: recipe.steps.filter((s) => s.phase === "prep").map((s) => s.text),
    cook: recipe.steps
      .filter((s) => s.phase === "cook")
      .map((s) => ({
        text: s.text,
        timerMinutes: s.timerSeconds ? s.timerSeconds / 60 : null,
      })),
  };
  return `Recipe:\n${JSON.stringify(current, null, 2)}\n\nRequest: ${request.trim()}`;
}

export const MAX_TWEAK_LENGTH = 200;

/** Rewrites a recipe as asked ("bez lepku") and keeps it in place. */
export async function tweakRecipe(
  deps: AiDeps,
  scope: Scope,
  recipeId: string,
  request: string,
): Promise<void> {
  const recipe = await getRecipe(
    deps.db,
    scope.householdId,
    scope.lang,
    recipeId,
  );
  if (!recipe) throw new Error("Recipe not found.");
  const { data } = await runStructured(deps, {
    householdId: scope.householdId,
    userId: scope.userId,
    useCase: "recipe_ideas",
    system: TWEAK_SYSTEM_PROMPT,
    messages: [{ role: "user", content: tweakPrompt(recipe, request) }],
    schema: fullRecipeSchema,
    maxTokens: 8000,
  });
  await replaceRecipeContent(
    deps.db,
    scope,
    recipeId,
    toRecipe(data),
    toSteps(data),
    request.slice(0, MAX_TWEAK_LENGTH),
  );
}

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
  const [items, profile, appliances] = await Promise.all([
    listActiveItems(db, scope.householdId, scope.lang),
    loadTasteProfile(db, scope.userId),
    equipmentForPrompt(db, scope.householdId),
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
    ...(appliances ? [`${APPLIANCES_HEADING}\n${appliances}`] : []),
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
export function stepsPrompt(
  recipe: {
    title: string;
    servings: number;
    ingredients: {
      name: string;
      amount: number | null;
      unit: string | null;
      note: string;
    }[];
  },
  appliances = "",
): string {
  const ingredients = recipe.ingredients.map((i) => {
    const amount = [i.amount, i.unit].filter((v) => v != null).join(" ");
    return `- ${[i.name, amount, i.note].filter(Boolean).join(" · ")}`;
  });
  return [
    `Recipe: ${recipe.title}`,
    `Servings: ${recipe.servings}`,
    `Ingredients:\n${ingredients.join("\n")}`,
    ...(appliances ? [`${APPLIANCES_HEADING}\n${appliances}`] : []),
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
  const appliances = await equipmentForPrompt(deps.db, scope.householdId);
  const { data } = await runStructured(deps, {
    householdId: scope.householdId,
    userId: scope.userId,
    useCase: "recipe_ideas",
    system: STEPS_SYSTEM_PROMPT,
    messages: [{ role: "user", content: stepsPrompt(recipe, appliances) }],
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
