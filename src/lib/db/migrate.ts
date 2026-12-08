import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { Database } from "./client";
import { seedUiStrings } from "@/lib/i18n/seed";

/** Applies pending SQL migrations, then refreshes the seeded UI strings. */
export async function migrateAndSeed(
  db: Database,
  migrationsFolder: string,
): Promise<void> {
  await migrate(db, { migrationsFolder });
  await seedUiStrings(db);
}
