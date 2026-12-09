import { rm } from "node:fs/promises";
import { eq } from "drizzle-orm";
import { seedOwner } from "@/lib/auth/seed-owner";
import { createDb } from "@/lib/db/client";
import {
  aiSettings,
  aiUsage,
  inventoryItem,
  passkey,
  session,
} from "@/lib/db/schema";
import { encryptionKey } from "@/lib/ai/crypto";
import { saveApiKey } from "@/lib/ai/settings";
import { replayTransport } from "@/lib/ai/transport";
import { E2E_AUTH_SECRET, E2E_COOK, E2E_OUTBOX, E2E_OWNER } from "./fixtures";

/** Seeds the e2e owner account, resets its passkeys and empties the outbox. */
export default async function globalSetup() {
  await rm(E2E_OUTBOX, { recursive: true, force: true });
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set for e2e tests");
  const { db, pool } = createDb(url);
  const { userId, householdId } = await seedOwner(db, E2E_OWNER);
  // Start every run without passkeys or sessions so reruns behave the same.
  await db.delete(passkey).where(eq(passkey.userId, userId));
  await db.delete(session).where(eq(session.userId, userId));
  // No API key yet, and 3,20 € already spent this month (as in the design).
  await db.delete(aiSettings).where(eq(aiSettings.householdId, householdId));
  await db.delete(aiUsage).where(eq(aiUsage.householdId, householdId));
  await db.insert(aiUsage).values({
    householdId,
    userId,
    useCase: "recipe_ideas",
    model: "claude-sonnet-5-5",
    inputTokens: 1000,
    outputTokens: 500,
    costEur: 3.2,
  });

  // The cook starts with an empty inventory and a (replayed) API key.
  const cook = await seedOwner(db, E2E_COOK);
  await db.delete(session).where(eq(session.userId, cook.userId));
  await db
    .delete(inventoryItem)
    .where(eq(inventoryItem.householdId, cook.householdId));
  await db.delete(aiUsage).where(eq(aiUsage.householdId, cook.householdId));
  await saveApiKey(db, cook.householdId, "sk-ant-e2e-cook-key-0000-c00k", {
    transport: replayTransport("unused"),
    encryptionKey: encryptionKey({ BETTER_AUTH_SECRET: E2E_AUTH_SECRET }),
  });
  await pool.end();
}
