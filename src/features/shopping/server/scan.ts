import type { BetaContentBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { z } from "zod";
import {
  CATEGORIES,
  type Category,
  expiryFromShelfLife,
  LOCATIONS,
  type Location,
} from "@/features/inventory/server/items";
import { AiError } from "@/lib/ai/errors";
import { runStructured, type AiDeps } from "@/lib/ai/run";
import type { FileStorage } from "@/lib/storage";
import { readUploads } from "@/lib/storage/uploads";
import type { ShoppingRow } from "./list";

export const SCAN_SYSTEM_PROMPT = `You look at photos taken after grocery shopping in a Czech household: a shop receipt (Albert, Billa, Kaufland, Lidl, Penny, Tesco, Globus, Rohlik and others) or the groceries themselves. You list what was bought and match it to the household's shopping list.

Reading receipts:
- Receipt lines are short and abbreviated, often without diacritics: "MLEKO POLOTUC. 1,5% 1L" is "Mléko polotučné", "KUR.PRSA" is "Kuřecí prsa", "JOG.BIL." is "Bílý jogurt". Expand them to normal Czech names; drop brand names unless they identify the product.
- receiptText is the line exactly as printed on the receipt, or a short Czech label of what you see when there is no receipt.
- Skip anything that is not food or drink (bags, drugstore, deposits "záloha", discounts "sleva", totals, payment lines). Merge repeated lines of the same product.
- shop is the shop name from the receipt header ("Albert", "Lidl"), or null.

Matching:
- listNumber is the number of the shopping list entry this purchase covers, or null when it was not on the list. A purchase covers an entry when it is the same kind of food, even if more specific ("Parmigiano Reggiano" covers "Parmazán", "Banány volné" covers "Banány"). Use each list number at most once.
- Do not match on a vague guess; leave listNumber null instead.

Every item:
- name in Czech, nominative singular, as a shop would label it, with a capital first letter. For a matched item use the list entry's name.
- quantity is loose and in Czech: "2 ks", "1 l", "500 g". Use metric units. "" when you cannot tell.
- location is where it is kept at home: fridge, freezer or pantry.
- shelfLifeDays is how many days from today it typically stays good there; null for things that keep for many months.
- category is the best fit from the list.
- Set uncertain to true when you cannot decode the line with confidence.`;

export const scanSchema = z.object({
  shop: z.string().nullable(),
  items: z.array(
    z.object({
      name: z.string(),
      receiptText: z.string(),
      quantity: z.string(),
      location: z.enum(LOCATIONS),
      category: z.enum(CATEGORIES),
      shelfLifeDays: z.number().int().nullable(),
      listNumber: z.number().int().nullable(),
      uncertain: z.boolean(),
    }),
  ),
});

/** Something bought, as the review screen shows it. */
export type ScanItem = {
  name: string;
  receiptText: string;
  quantity: string;
  location: Location;
  category: Category;
  shelfLifeDays: number | null;
  expiresOn: string | null;
  uncertain: boolean;
};

export type ScanMatch = ScanItem & { listItemId: string };

export type ScanResult =
  | {
      mode: "ai";
      shop: string | null;
      /** Purchases that cover a list entry. */
      matched: ScanMatch[];
      /** Purchases that were not on the list. */
      added: ScanItem[];
    }
  | { mode: "local"; reason: "no_key" | "budget_exceeded" | "failed" };

/** The list as the model sees it: numbered from 1, in list order. */
export function listPrompt(list: Pick<ShoppingRow, "name" | "quantity">[]) {
  if (list.length === 0) return "The shopping list is empty.";
  const lines = list.map(
    (item, i) =>
      `${i + 1}. ${item.name}${item.quantity ? ` (${item.quantity})` : ""}`,
  );
  return `Shopping list:\n${lines.join("\n")}`;
}

/**
 * Reads photos of a receipt or of the groceries and matches the purchases
 * to the open shopping list, using the "vision" model.
 */
export async function scanPurchase(
  deps: AiDeps,
  storage: FileStorage,
  scope: { householdId: string; userId: string | null },
  uploadIds: string[],
  list: ShoppingRow[],
  today: string,
): Promise<ScanResult> {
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
    text: `${listPrompt(list)}\n\nList what was bought and match it to the list.`,
  });

  try {
    const { data } = await runStructured(deps, {
      householdId: scope.householdId,
      userId: scope.userId,
      useCase: "photo_items",
      system: SCAN_SYSTEM_PROMPT,
      messages: [{ role: "user", content }],
      schema: scanSchema,
      maxTokens: 4096,
    });
    const matched: ScanMatch[] = [];
    const added: ScanItem[] = [];
    const used = new Set<number>();
    for (const raw of data.items) {
      const name = raw.name.trim();
      if (!name) continue;
      const item: ScanItem = {
        name,
        receiptText: raw.receiptText.trim(),
        quantity: raw.quantity.trim(),
        location: raw.location,
        category: raw.category,
        shelfLifeDays: raw.shelfLifeDays,
        expiresOn: expiryFromShelfLife(raw.shelfLifeDays, today),
        uncertain: raw.uncertain,
      };
      const entry =
        raw.listNumber == null ? undefined : list[raw.listNumber - 1];
      if (entry && !used.has(raw.listNumber!)) {
        used.add(raw.listNumber!);
        matched.push({ ...item, name: entry.name, listItemId: entry.id });
      } else {
        added.push(item);
      }
    }
    return { mode: "ai", shop: data.shop?.trim() || null, matched, added };
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    const reason =
      error.code === "no_key" || error.code === "budget_exceeded"
        ? error.code
        : "failed";
    if (reason === "failed") console.error("Shopping scan failed", error);
    return { mode: "local", reason };
  }
}
