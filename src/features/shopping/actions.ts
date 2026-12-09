"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CATEGORIES, LOCATIONS } from "@/features/inventory/server/items";
import { getAiDeps } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { HOME_TIME_ZONE, isIsoDate, todayIn } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { currentLang } from "@/lib/i18n/server";
import { getStorage } from "@/lib/storage/server";
import { discardUploads, settleUploads } from "@/lib/storage/uploads";
import {
  addManualItem,
  clearBought,
  confirmPurchase,
  listOpen,
  removeItem,
  setBought,
  setQuantity,
} from "./server/list";
import { scanPurchase } from "./server/scan";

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
  revalidatePath("/shopping");
  revalidatePath("/recipes", "layout");
}

const id = z.uuid();
const quantity = z.string().max(100);
const name = z.string().trim().min(1).max(120);

export async function addItemAction(input: string) {
  const s = await scope();
  await addManualItem(getDb(), s, name.parse(input));
  changed();
}

export async function setBoughtAction(itemId: string, bought: boolean) {
  const s = await scope();
  await setBought(getDb(), s.householdId, id.parse(itemId), bought === true);
  changed();
}

export async function setQuantityAction(itemId: string, value: string) {
  const s = await scope();
  await setQuantity(
    getDb(),
    s.householdId,
    id.parse(itemId),
    quantity.parse(value),
  );
  changed();
}

export async function removeItemAction(itemId: string) {
  const s = await scope();
  await removeItem(getDb(), s.householdId, id.parse(itemId));
  changed();
}

export async function clearBoughtAction() {
  const s = await scope();
  await clearBought(getDb(), s.householdId);
  changed();
}

const uploadIds = z.array(z.uuid()).max(20);

/** Reads the photos taken after shopping and matches them to the list. */
export async function scanPurchaseAction(ids: string[]) {
  const s = await scope();
  const db = getDb();
  return scanPurchase(
    getAiDeps(),
    getStorage(),
    s,
    uploadIds.min(1).parse(ids),
    await listOpen(db, s.householdId, s.lang),
    todayIn(HOME_TIME_ZONE),
  );
}

const inventoryFields = {
  quantity,
  location: z.enum(LOCATIONS),
  expiresOn: z.string().refine(isIsoDate).nullable(),
  expirySource: z.enum(["ai", "user"]).nullable(),
  category: z.enum(CATEGORIES).optional(),
  shelfLifeDays: z.number().int().min(0).max(3650).nullable().optional(),
};

const purchaseSchema = z.object({
  bought: z.array(z.object({ listItemId: id, ...inventoryFields })).max(100),
  added: z.array(z.object({ name, ...inventoryFields })).max(100),
  tickedOnly: z.array(id).max(100),
});

/**
 * Ticks off what was bought, stocks the inventory and keeps the receipt
 * photos for 30 days.
 */
export async function confirmPurchaseAction(input: unknown, ids: string[]) {
  const s = await scope();
  const db = getDb();
  await confirmPurchase(db, s, purchaseSchema.parse(input));
  await settleUploads(db, getStorage(), s.householdId, uploadIds.parse(ids));
  changed();
  revalidatePath("/inventory");
  revalidatePath("/");
}

/** The person left the scan without confirming: drop the photos now. */
export async function discardScanAction(ids: string[]) {
  const s = await scope();
  await discardUploads(
    getDb(),
    getStorage(),
    s.householdId,
    uploadIds.parse(ids),
  );
}
