import { PgBoss } from "pg-boss";
import {
  householdsWithInventory,
  suggestStaples,
} from "@/features/shopping/server/staples";
import { createDb } from "@/lib/db/client";
import { serverEnv } from "@/lib/env";
import { localStorage } from "@/lib/storage";
import { deleteExpiredUploads } from "@/lib/storage/uploads";

const CLEANUP_UPLOADS = "cleanup-uploads";
const SUGGEST_STAPLES = "suggest-staples";

/**
 * Background worker. Runs from the same image as the app with
 * `node dist/worker.mjs`. Jobs are registered here as features land.
 */
async function main() {
  const env = serverEnv();
  const { db } = createDb(env.DATABASE_URL);
  const storage = localStorage(env.UPLOADS_DIR);

  const boss = new PgBoss(env.DATABASE_URL);
  boss.on("error", (error) => console.error("[worker]", error));
  await boss.start();

  // Photos past their retention time (unconfirmed after a day, receipts
  // after 30 days). Hourly is plenty.
  await boss.createQueue(CLEANUP_UPLOADS);
  await boss.schedule(CLEANUP_UPLOADS, "17 * * * *");
  await boss.work(CLEANUP_UPLOADS, async () => {
    const count = await deleteExpiredUploads(db, storage);
    if (count > 0) console.log(`[worker] deleted ${count} expired uploads`);
  });

  // Staples bought regularly that are gone from the inventory go on the
  // shopping list. Ran-out and running-low items are added right away by
  // the inventory actions; this catches the "regular" ones once a day.
  await boss.createQueue(SUGGEST_STAPLES);
  await boss.schedule(SUGGEST_STAPLES, "5 5 * * *", null, {
    tz: "Europe/Prague",
  });
  await boss.work(SUGGEST_STAPLES, async () => {
    let total = 0;
    for (const householdId of await householdsWithInventory(db)) {
      total += await suggestStaples(db, householdId);
    }
    if (total > 0) console.log(`[worker] suggested ${total} staples`);
  });

  console.log("[worker] started");

  const stop = async (signal: string) => {
    console.log(`[worker] ${signal} received, stopping`);
    await boss.stop({ graceful: true, timeout: 20_000 });
    process.exit(0);
  };
  process.on("SIGTERM", () => void stop("SIGTERM"));
  process.on("SIGINT", () => void stop("SIGINT"));
}

main().catch((error) => {
  console.error("[worker] failed to start", error);
  process.exit(1);
});
