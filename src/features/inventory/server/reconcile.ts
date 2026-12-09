import type { BetaContentBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { z } from "zod";
import { AiError } from "@/lib/ai/errors";
import { runStructured, type AiDeps } from "@/lib/ai/run";
import type { FileStorage } from "@/lib/storage";
import { readUploads } from "@/lib/storage/uploads";
import {
  CATEGORIES,
  expiryFromShelfLife,
  listActiveItems,
  LOCATIONS,
  type Location,
} from "./items";
import type { DraftItem } from "./parse";

export const RECONCILE_SYSTEM_PROMPT = `You compare photos of one storage place in a Czech household (fridge, freezer or pantry) with the kitchen app's inventory list for that place, so the person can bring the list up to date.

For every numbered item on the list, answer in "known":
- seen "yes" when you can see it. Put a new loose Czech quantity in quantity only when it clearly differs from the list ("půlka", "skoro prázdné", "2 ks"); otherwise "".
- seen "no" only when the part of the shelf where it would be is clearly visible and it is not there.
- seen "unsure" when it could be hidden, out of frame, or you cannot tell. When in doubt, use "unsure": wrongly removing food is worse than missing a change.

In "newItems" list food you can see that is not on the list, with the same rules as for a new inventory:
- Names in Czech, nominative singular, capital first letter ("Vejce", "Mléko polotučné").
- Loose Czech quantity ("6 ks", "asi 1 l", "půlka"), or "".
- location is where it is kept: fridge, freezer or pantry.
- shelfLifeDays from today for the item as it looks now, or null for things that keep for months.
- uncertain true when you are guessing what it is.
- Never invent items you cannot see.`;

export const reconcileSchema = z.object({
  known: z.array(
    z.object({
      n: z.number().int(),
      seen: z.enum(["yes", "no", "unsure"]),
      quantity: z.string(),
    }),
  ),
  newItems: z.array(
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

export type ReconcileResult = {
  mode: "ai" | "local";
  reason?: "no_key" | "budget_exceeded" | "failed";
  /** On the list, but not on the photos. */
  gone: { id: string; name: string; quantity: string }[];
  /** Still there, with less (or more) than the list says. */
  changed: { id: string; name: string; from: string; to: string }[];
  /** On the photos, but not on the list. */
  added: DraftItem[];
};

/** The numbered list the model compares the photos with. */
export function reconcilePrompt(
  location: Location,
  items: { name: string; quantity: string }[],
): string {
  const list = items.map(
    (item, i) =>
      `${i + 1}. ${item.name}${item.quantity ? ` · ${item.quantity}` : ""}`,
  );
  return [
    `Storage place: ${location}`,
    `Inventory list:\n${list.join("\n") || "(empty)"}`,
    "Compare the photos with this list.",
  ].join("\n\n");
}

/**
 * Compares photos of one place (fridge, freezer, pantry) with what the
 * inventory says is there, using the "vision" model. Nothing is saved: the
 * person confirms the proposed changes first.
 */
export async function reconcilePhotos(
  deps: AiDeps,
  storage: FileStorage,
  scope: { householdId: string; userId: string | null; lang: string },
  uploadIds: string[],
  location: Location,
  today: string,
): Promise<ReconcileResult> {
  const [uploads, all] = await Promise.all([
    readUploads(deps.db, storage, scope.householdId, uploadIds),
    listActiveItems(deps.db, scope.householdId, scope.lang),
  ]);
  // Sorted by name, so the numbered list (and the request) is stable.
  const items = all
    .filter((item) => item.location === location)
    .sort((a, b) => a.name.localeCompare(b.name, "cs"));
  const content: BetaContentBlockParam[] = uploads.map((u) => ({
    type: "image",
    source: {
      type: "base64",
      media_type: u.mimeType as "image/jpeg" | "image/png" | "image/webp",
      data: u.bytes.toString("base64"),
    },
  }));
  content.push({ type: "text", text: reconcilePrompt(location, items) });

  try {
    const { data } = await runStructured(deps, {
      householdId: scope.householdId,
      userId: scope.userId,
      useCase: "photo_reconcile",
      system: RECONCILE_SYSTEM_PROMPT,
      messages: [{ role: "user", content }],
      schema: reconcileSchema,
      maxTokens: 4096,
    });
    const gone: ReconcileResult["gone"] = [];
    const changed: ReconcileResult["changed"] = [];
    const answered = new Set<number>();
    for (const entry of data.known) {
      const item = items[entry.n - 1];
      if (!item || answered.has(entry.n)) continue;
      answered.add(entry.n);
      const to = entry.quantity.trim();
      if (entry.seen === "no") {
        gone.push({ id: item.id, name: item.name, quantity: item.quantity });
      } else if (entry.seen === "yes" && to && to !== item.quantity) {
        changed.push({ id: item.id, name: item.name, from: item.quantity, to });
      }
    }
    const known = new Set(items.map((i) => i.name.toLocaleLowerCase("cs")));
    const added = data.newItems
      .filter((item) => item.name.trim())
      .filter((item) => !known.has(item.name.trim().toLocaleLowerCase("cs")))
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
    return { mode: "ai", gone, changed, added };
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    const reason =
      error.code === "no_key" || error.code === "budget_exceeded"
        ? error.code
        : "failed";
    if (reason === "failed") console.error("Photo reconcile failed", error);
    return { mode: "local", reason, gone: [], changed: [], added: [] };
  }
}
