import { rm } from "node:fs/promises";
import { eq } from "drizzle-orm";
import { seedOwner } from "@/lib/auth/seed-owner";
import { createDb } from "@/lib/db/client";
import { passkey, session } from "@/lib/db/schema";
import { E2E_OUTBOX, E2E_OWNER } from "./fixtures";

/** Seeds the e2e owner account, resets its passkeys and empties the outbox. */
export default async function globalSetup() {
  await rm(E2E_OUTBOX, { recursive: true, force: true });
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set for e2e tests");
  const { db, pool } = createDb(url);
  const { userId } = await seedOwner(db, E2E_OWNER);
  // Start every run without passkeys or sessions so reruns behave the same.
  await db.delete(passkey).where(eq(passkey.userId, userId));
  await db.delete(session).where(eq(session.userId, userId));
  await pool.end();
}
