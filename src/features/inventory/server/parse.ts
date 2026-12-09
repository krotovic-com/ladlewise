import { z } from "zod";
import { AiError } from "@/lib/ai/errors";
import { runStructured, type AiDeps } from "@/lib/ai/run";
import type { Database } from "@/lib/db/client";
import {
  CATEGORIES,
  type Category,
  catalogHints,
  expiryFromShelfLife,
  LOCATIONS,
  type Location,
} from "./items";

/** An item proposed for review before it is saved. */
export type DraftItem = {
  name: string;
  quantity: string;
  location: Location;
  expiresOn: string | null;
  expirySource: "ai" | "user" | null;
  category?: Category;
  shelfLifeDays?: number | null;
  /** The AI was not sure what this is. */
  uncertain: boolean;
};

export type DraftResult = {
  items: DraftItem[];
  /** "local" when the AI was skipped (no key, over budget or unavailable). */
  mode: "ai" | "local";
  reason?: "no_key" | "budget_exceeded" | "failed";
};

export const MAX_TEXT_LENGTH = 2000;

export const parsedItemsSchema = z.object({
  items: z.array(
    z.object({
      name: z.string(),
      quantity: z.string(),
      location: z.enum(LOCATIONS),
      category: z.enum(CATEGORIES),
      shelfLifeDays: z.number().int().nullable(),
      uncertain: z.boolean(),
    }),
  ),
});

export const PARSE_SYSTEM_PROMPT = `You turn a short note about groceries into inventory items for a Czech household kitchen app.

Rules:
- Write every name in Czech, in the nominative singular as a shop would label it, with a capital first letter: "Vejce", "Mléko polotučné", "Kuřecí prsa".
- Keep the quantity loose and in Czech, the way people say it: "6 ks", "asi 1 l", "cca 500 g", "půlka", "skoro plné balení". Use "" when the note gives none.
- Use metric units only.
- location is where the item is normally kept at home: fridge, freezer or pantry. Respect the note when it says where.
- shelfLifeDays is how many days from today the item typically stays good in that location, once bought. Use null for things that keep for many months (salt, rice, spices).
- category is the best fit from the list.
- Set uncertain to true when you cannot tell what the person meant.
- One entry per distinct item. Ignore words that are not groceries.`;

/** Splits a note into items without AI: one per line or comma. */
export function parseItemsLocally(text: string): DraftItem[] {
  return text
    .split(/[\n,;]+/)
    .map((part) => part.trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .map((part) => ({
      name: part.charAt(0).toLocaleUpperCase("cs") + part.slice(1),
      quantity: "",
      location: "fridge" as const,
      expiresOn: null,
      expirySource: null,
      uncertain: false,
    }));
}

/** Fills location and expiry for names the catalog already knows. */
async function withCatalogHints(
  db: Database,
  items: DraftItem[],
  lang: string,
  today: string,
): Promise<DraftItem[]> {
  const hints = await catalogHints(
    db,
    items.map((i) => i.name),
    lang,
  );
  return items.map((item) => {
    const hint = hints.get(item.name.trim().toLowerCase());
    if (!hint) return item;
    const expiresOn = expiryFromShelfLife(hint.shelfLifeDays, today);
    return {
      ...item,
      location: hint.location ?? item.location,
      expiresOn,
      expirySource: expiresOn ? "ai" : null,
    };
  });
}

/**
 * Proposes items from a free-text note. Uses Claude (the "text" model) when
 * the household has a key and budget, otherwise a plain split.
 */
export async function draftItemsFromText(
  deps: AiDeps,
  scope: { householdId: string; userId: string | null; lang: string },
  text: string,
  today: string,
): Promise<DraftResult> {
  const note = text.trim().slice(0, MAX_TEXT_LENGTH);
  if (!note) return { items: [], mode: "local" };

  try {
    const { data } = await runStructured(deps, {
      householdId: scope.householdId,
      userId: scope.userId,
      useCase: "text_parsing",
      system: PARSE_SYSTEM_PROMPT,
      messages: [{ role: "user", content: note }],
      schema: parsedItemsSchema,
      maxTokens: 2048,
    });
    const items = data.items
      .filter((item) => item.name.trim())
      .map((item) => {
        const expiresOn = expiryFromShelfLife(item.shelfLifeDays, today);
        return {
          name: item.name.trim(),
          quantity: item.quantity.trim(),
          location: item.location,
          category: item.category,
          shelfLifeDays: item.shelfLifeDays,
          expiresOn,
          expirySource: expiresOn ? ("ai" as const) : null,
          uncertain: item.uncertain,
        };
      });
    return { items, mode: "ai" };
  } catch (error) {
    const reason =
      error instanceof AiError &&
      (error.code === "no_key" || error.code === "budget_exceeded")
        ? error.code
        : "failed";
    if (reason === "failed") console.error("AI parsing failed", error);
    const items = await withCatalogHints(
      deps.db,
      parseItemsLocally(note),
      scope.lang,
      today,
    );
    return { items, mode: "local", reason };
  }
}
