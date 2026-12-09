import { eq } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import type { ModelSlot } from "@/lib/db/json-types";
import { aiSettings } from "@/lib/db/schema";
import { decryptSecret, encryptSecret } from "./crypto";
import { effectiveModels, isKnownModel, type ModelId } from "./models";
import type { ClaudeTransport } from "./transport";

export const DEFAULT_MONTHLY_CAP_EUR = 10;
export const CAP_STEP_EUR = 5;
export const MIN_CAP_EUR = 5;
export const MAX_CAP_EUR = 200;

/** What the settings page may show. The key itself never leaves the server. */
export type AiSettingsView = {
  hasKey: boolean;
  keyHint: string | null;
  verifiedAt: Date | null;
  models: Record<ModelSlot, ModelId>;
  monthlyCapEur: number;
};

async function row(db: Database, householdId: string) {
  const [found] = await db
    .select()
    .from(aiSettings)
    .where(eq(aiSettings.householdId, householdId));
  return found;
}

export async function getAiSettingsView(
  db: Database,
  householdId: string,
): Promise<AiSettingsView> {
  const found = await row(db, householdId);
  return {
    hasKey: Boolean(found?.encryptedApiKey),
    keyHint: found?.encryptedApiKey ? found.apiKeyHint : null,
    verifiedAt: found?.encryptedApiKey ? found.apiKeyVerifiedAt : null,
    models: effectiveModels(found?.models ?? {}),
    monthlyCapEur: found?.monthlyCapEur ?? DEFAULT_MONTHLY_CAP_EUR,
  };
}

/** The decrypted key, for server-side calls only. */
export async function loadApiKey(
  db: Database,
  householdId: string,
  encryptionKey: Buffer,
): Promise<string | null> {
  const found = await row(db, householdId);
  return found?.encryptedApiKey
    ? decryptSecret(found.encryptedApiKey, encryptionKey)
    : null;
}

export async function loadAiSettingsRow(db: Database, householdId: string) {
  return row(db, householdId);
}

async function upsert(
  db: Database,
  householdId: string,
  values: Partial<typeof aiSettings.$inferInsert>,
) {
  await db
    .insert(aiSettings)
    .values({ householdId, ...values })
    .onConflictDoUpdate({ target: aiSettings.householdId, set: values });
}

export type SaveKeyResult = { ok: true } | { ok: false; reason: "invalid" };

/** Checks the key with Anthropic, then stores it encrypted. */
export async function saveApiKey(
  db: Database,
  householdId: string,
  apiKey: string,
  deps: { transport: ClaudeTransport; encryptionKey: Buffer },
): Promise<SaveKeyResult> {
  const key = apiKey.trim();
  if (key.length < 20 || !(await deps.transport.verifyKey(key))) {
    return { ok: false, reason: "invalid" };
  }
  await upsert(db, householdId, {
    encryptedApiKey: encryptSecret(key, deps.encryptionKey),
    apiKeyHint: key.slice(-4),
    apiKeyVerifiedAt: new Date(),
  });
  return { ok: true };
}

export async function removeApiKey(db: Database, householdId: string) {
  await upsert(db, householdId, {
    encryptedApiKey: null,
    apiKeyHint: null,
    apiKeyVerifiedAt: null,
  });
}

export async function setModel(
  db: Database,
  householdId: string,
  slot: ModelSlot,
  model: string,
): Promise<void> {
  if (!isKnownModel(model)) throw new Error(`Unknown model: ${model}`);
  const found = await row(db, householdId);
  await upsert(db, householdId, {
    models: { ...(found?.models ?? {}), [slot]: model },
  });
}

/** Stores the cap, rounded to the stepper's steps and kept in range. */
export async function setMonthlyCap(
  db: Database,
  householdId: string,
  capEur: number,
): Promise<number> {
  const rounded = Math.round(capEur / CAP_STEP_EUR) * CAP_STEP_EUR;
  const cap = Math.min(MAX_CAP_EUR, Math.max(MIN_CAP_EUR, rounded));
  await upsert(db, householdId, { monthlyCapEur: cap });
  return cap;
}

/** "sk-ant-••••••••••••3f9a" */
export function maskKey(hint: string): string {
  return `sk-ant-${"•".repeat(12)}${hint}`;
}
