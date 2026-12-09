import { PgBoss } from "pg-boss";
import { createDb } from "@/lib/db/client";
import { serverEnv } from "@/lib/env";
import { localStorage } from "@/lib/storage";
import { deleteExpiredUploads } from "@/lib/storage/uploads";

const CLEANUP_UPLOADS = "cleanup-uploads";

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
