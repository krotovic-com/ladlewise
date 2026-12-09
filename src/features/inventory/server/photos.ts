import type { BetaContentBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { AiError } from "@/lib/ai/errors";
import { runStructured, type AiDeps } from "@/lib/ai/run";
import type { FileStorage } from "@/lib/storage";
import { readUploads } from "@/lib/storage/uploads";
import { expiryFromShelfLife } from "./items";
import { type DraftResult, parsedItemsSchema } from "./parse";

export type PhotoKind = "fridge" | "receipt";

const COMMON_RULES = `Rules for every item:
- Write every name in Czech, in the nominative singular as a shop would label it, with a capital first letter: "Vejce", "Mléko polotučné", "Kuřecí prsa".
- Keep the quantity loose and in Czech, the way people say it: "6 ks", "asi 1 l", "cca 500 g", "půlka", "skoro plné balení". Use "" when you cannot tell.
- Use metric units only.
- location is where the item is kept at home: fridge, freezer or pantry.
- shelfLifeDays is how many days from today the item typically stays good there. Use null for things that keep for many months (salt, rice, spices).
- category is the best fit from the list.
- One entry per distinct product. Never invent items you cannot see.`;

export const FRIDGE_SYSTEM_PROMPT = `You look at a photo of a fridge, freezer or pantry shelf in a Czech household and list the food in it for a kitchen inventory app.

- List food and drinks only. Ignore containers you cannot see into unless the label tells what is inside.
- Estimate how much is left in opened packages ("půlka", "skoro prázdné").
- shelfLifeDays is from today for the item as it looks now; opened or cut items keep shorter.
- Set uncertain to true when the item is partly hidden, blurry or you are guessing what it is.

${COMMON_RULES}`;

export const RECEIPT_SYSTEM_PROMPT = `You read a photo of a shop receipt from a Czech shop (Albert, Billa, Kaufland, Lidl, Penny, Tesco, Globus, Rohlik and others) and list the groceries that were bought, for a kitchen inventory app.

- Receipt lines are short and abbreviated, often without diacritics: "MLEKO POLOTUC. 1,5% 1L" is "Mléko polotučné", "KUR.PRSA" is "Kuřecí prsa", "JOG.BIL." is "Bílý jogurt", "RAJC.CHERRY" is "Cherry rajčata". Expand them to normal Czech names; drop brand names unless they identify the product.
- Use the quantity on the receipt: "2 x" gives "2 ks", weights like "0,512 kg" give "512 g", a pack size in the line name gives "1 l" or "500 g".
- Skip anything that is not food or drink (bags, drugstore, deposits "záloha", discounts "sleva", totals, payment lines).
- Merge repeated lines of the same product into one item.
- Set uncertain to true when you cannot decode the abbreviation with confidence.

${COMMON_RULES}`;

/**
 * Proposes items from one or more photos the household uploaded, using the
 * "vision" model. Without a key or budget there is no fallback: photos need AI.
 */
export async function draftItemsFromPhotos(
  deps: AiDeps,
  storage: FileStorage,
  scope: { householdId: string; userId: string | null },
  uploadIds: string[],
  kind: PhotoKind,
  today: string,
): Promise<DraftResult> {
  const uploads = await readUploads(
    deps.db,
    storage,
    scope.householdId,
    uploadIds,
  );
  const content: BetaContentBlockParam[] = uploads.map((u) => ({
    type: "image",
    source: {
      type: "base64",
      media_type: u.mimeType as "image/jpeg" | "image/png" | "image/webp",
      data: u.bytes.toString("base64"),
    },
  }));
  content.push({
    type: "text",
    text:
      kind === "receipt"
        ? "List the groceries on this receipt."
        : "List the food you can see.",
  });

  try {
    const { data } = await runStructured(deps, {
      householdId: scope.householdId,
      userId: scope.userId,
      useCase: "photo_items",
      system: kind === "receipt" ? RECEIPT_SYSTEM_PROMPT : FRIDGE_SYSTEM_PROMPT,
      messages: [{ role: "user", content }],
      schema: parsedItemsSchema,
      maxTokens: 4096,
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
    if (!(error instanceof AiError)) throw error;
    const reason =
      error.code === "no_key" || error.code === "budget_exceeded"
        ? error.code
        : "failed";
    if (reason === "failed") console.error("Photo recognition failed", error);
    return { items: [], mode: "local", reason };
  }
}
