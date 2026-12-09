import { createDb } from "@/lib/db/client";
import { migrateAndSeed } from "@/lib/db/migrate";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const migrationsFolder = process.env.MIGRATIONS_DIR ?? "./drizzle";
const { db, pool } = createDb(url);

try {
  await migrateAndSeed(db, migrationsFolder);
  console.log(
    `Migrations from ${migrationsFolder} applied, UI strings seeded.`,
  );
} catch (error) {
  console.error("Migration failed:", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
