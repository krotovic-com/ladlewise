"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAiDeps } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { HOME_TIME_ZONE, isIsoDate, todayIn } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { currentLang } from "@/lib/i18n/server";
import {
  addItems,
  CATEGORIES,
  findInventoryMatches,
  finishItem,
  listActiveItems,
  LOCATIONS,
  updateItem,
  recordUsedSome,
  undoAddedItems,
} from "./server/items";
import { draftItemsFromText, MAX_TEXT_LENGTH } from "./server/parse";
import { draftItemsFromPhotos } from "./server/photos";
import { reconcilePhotos } from "./server/reconcile";
import { suggestStaples } from "@/features/shopping/server/staples";
import { getStorage } from "@/lib/storage/server";
import { discardUploads, settleUploads } from "@/lib/storage/uploads";

async function scope() {
  const user = await requireUser();
  if (!user.householdId) throw new Error("The user has no household.");
  return {
    householdId: user.householdId,
    userId: user.id,
    lang: currentLang(),
  };
}

function changed() {
  revalidatePath("/inventory");
  revalidatePath("/");
}

/** Running low or out: suggest it for the shopping list. */
async function restock(householdId: string) {
  if ((await suggestStaples(getDb(), householdId)) > 0) {
    revalidatePath("/shopping");
  }
}

const isoDate = z.string().refine(isIsoDate);
const quantity = z.string().max(100);
const name = z.string().trim().min(1).max(120);

export async function draftFromTextAction(text: string) {
  const s = await scope();
  return draftItemsFromText(
    getAiDeps(),
    s,
    z
      .string()
      .max(MAX_TEXT_LENGTH * 2)
      .parse(text),
    todayIn(HOME_TIME_ZONE),
  );
}

const newItemSchema = z.object({
  name,
  quantity,
  location: z.enum(LOCATIONS),
  expiresOn: isoDate.nullable(),
  expirySource: z.enum(["ai", "user"]).nullable(),
  category: z.enum(CATEGORIES).optional(),
  shelfLifeDays: z.number().int().min(0).max(3650).nullable().optional(),
});

export async function addItemsAction(items: unknown) {
  const s = await scope();
  const parsed = z.array(newItemSchema).min(1).max(100).parse(items);
  await addItems(getDb(), s, parsed);
  changed();
}

const uploadIds = z.array(z.uuid()).max(20);

/** Recognizes items on photos uploaded with POST /api/uploads. */
export async function draftFromPhotosAction(
  ids: string[],
  kind: "fridge" | "receipt",
) {
  const s = await scope();
  return draftItemsFromPhotos(
    getAiDeps(),
    getStorage(),
    s,
    uploadIds.min(1).parse(ids),
    z.enum(["fridge", "receipt"]).parse(kind),
    todayIn(HOME_TIME_ZONE),
  );
}

/** For each found item, the same food already at home (or null). */
export async function matchInventoryAction(found: unknown) {
  const s = await scope();
  const parsed = z
    .array(z.object({ name, location: z.enum(LOCATIONS) }))
    .max(100)
    .parse(found);
  return findInventoryMatches(getDb(), s.householdId, s.lang, parsed);
}

const mergesSchema = z.array(z.object({ id: z.uuid(), quantity })).max(100);

/**
 * Saves one scan round: adds the new items, adds found quantities to items
 * already at home, and lets the round's photos go. Returns what is needed
 * to take the round back.
 */
export async function addScanRoundAction(
  items: unknown,
  merges: unknown,
  ids: string[],
) {
  const s = await scope();
  const db = getDb();
  const parsedItems = z.array(newItemSchema).max(100).parse(items);
  const parsedMerges = mergesSchema.parse(merges);
  if (parsedItems.length + parsedMerges.length === 0) {
    throw new Error("Nothing to save.");
  }
  const active = new Map(
    (await listActiveItems(db, s.householdId, s.lang)).map((i) => [i.id, i]),
  );
  const restored: { id: string; quantity: string }[] = [];
  for (const merge of parsedMerges) {
    const current = active.get(merge.id);
    if (!current) continue;
    await updateItem(db, s, merge.id, { quantity: merge.quantity });
    restored.push({ id: merge.id, quantity: current.quantity });
  }
  const added =
    parsedItems.length > 0 ? await addItems(db, s, parsedItems) : [];
  await settleUploads(db, getStorage(), s.householdId, uploadIds.parse(ids));
  changed();
  return { added, restored };
}

/** Takes back the round `addScanRoundAction` just saved. */
export async function undoScanRoundAction(undo: unknown) {
  const s = await scope();
  const { added, restored } = z
    .object({ added: z.array(z.uuid()).max(100), restored: mergesSchema })
    .parse(undo);
  await undoAddedItems(getDb(), s, added, restored);
  changed();
}

/** The person left the camera without saving: drop every photo now. */
export async function discardPhotosAction(ids: string[]) {
  const s = await scope();
  await discardUploads(
    getDb(),
    getStorage(),
    s.householdId,
    uploadIds.parse(ids),
  );
}

export async function usedSomeAction(id: string, quantityLeft: string) {
  const s = await scope();
  await recordUsedSome(
    getDb(),
    s,
    z.uuid().parse(id),
    quantity.parse(quantityLeft),
  );
  await restock(s.householdId);
  changed();
}

export async function finishItemAction(
  id: string,
  how: "used_up" | "thrown_away",
) {
  const s = await scope();
  await finishItem(
    getDb(),
    s,
    z.uuid().parse(id),
    z.enum(["used_up", "thrown_away"]).parse(how),
  );
  await restock(s.householdId);
  changed();
}

export async function updateItemAction(id: string, changes: unknown) {
  const s = await scope();
  const parsed = z
    .object({
      name: name.optional(),
      quantity: quantity.optional(),
      location: z.enum(LOCATIONS).optional(),
      expiresOn: isoDate.nullable().optional(),
    })
    .parse(changes);
  await updateItem(getDb(), s, z.uuid().parse(id), parsed);
  changed();
}

/** Compares photos of one place with the inventory; saves nothing yet. */
export async function reconcileAction(ids: string[], location: string) {
  const s = await scope();
  return reconcilePhotos(
    getAiDeps(),
    getStorage(),
    s,
    uploadIds.min(1).parse(ids),
    z.enum(LOCATIONS).parse(location),
    todayIn(HOME_TIME_ZONE),
  );
}

const reconcileChangesSchema = z.object({
  usedUp: z.array(z.uuid()).max(200),
  quantities: z.array(z.object({ id: z.uuid(), quantity })).max(200),
  added: z.array(newItemSchema).max(100),
});

/** Saves the changes the person kept after a photo check. */
export async function applyReconcileAction(changes: unknown, ids: string[]) {
  const s = await scope();
  const db = getDb();
  const { usedUp, quantities, added } = reconcileChangesSchema.parse(changes);
  for (const id of usedUp) {
    await finishItem(db, s, id, "used_up").catch(() => {
      // Already gone (e.g. changed on another phone meanwhile).
    });
  }
  for (const { id, quantity: left } of quantities) {
    await recordUsedSome(db, s, id, left).catch(() => {});
  }
  if (added.length > 0) await addItems(db, s, added);
  await settleUploads(db, getStorage(), s.householdId, uploadIds.parse(ids));
  await restock(s.householdId);
  changed();
}
