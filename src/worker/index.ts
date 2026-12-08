import { PgBoss } from "pg-boss";

/**
 * Background worker. Runs from the same image as the app with
 * `node dist/worker.mjs`. Jobs (upload cleanup, expiry refresh) are
 * registered here as features land.
 */
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  const boss = new PgBoss(url);
  boss.on("error", (error) => console.error("[worker]", error));
  await boss.start();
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
