"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getEncryptionKey, getTransport } from "@/lib/ai";
import { saveApiKey, setModel, setMonthlyCap } from "@/lib/ai/settings";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { MODEL_SLOTS } from "@/lib/db/json-types";

async function currentHouseholdId(): Promise<string> {
  const user = await requireUser();
  if (!user.householdId) throw new Error("The user has no household.");
  return user.householdId;
}

function changed() {
  // The hub shows the AI summary, so refresh both screens.
  revalidatePath("/settings", "layout");
}

export async function saveApiKeyAction(
  apiKey: string,
): Promise<{ ok: boolean }> {
  const householdId = await currentHouseholdId();
  const key = z.string().max(500).parse(apiKey);
  const result = await saveApiKey(getDb(), householdId, key, {
    transport: getTransport(),
    encryptionKey: getEncryptionKey(),
  });
  if (result.ok) changed();
  return { ok: result.ok };
}

export async function setModelAction(slot: string, model: string) {
  const householdId = await currentHouseholdId();
  await setModel(
    getDb(),
    householdId,
    z.enum(MODEL_SLOTS).parse(slot),
    z.string().parse(model),
  );
  changed();
}

export async function setMonthlyCapAction(capEur: number): Promise<number> {
  const householdId = await currentHouseholdId();
  const cap = await setMonthlyCap(
    getDb(),
    householdId,
    z.number().finite().parse(capEur),
  );
  changed();
  return cap;
}
