import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { serverEnv } from "@/lib/env";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;

export function createDb(connectionString: string): {
  db: Database;
  pool: Pool;
} {
  const pool = new Pool({ connectionString, max: 10 });
  return { db: drizzle(pool, { schema }), pool };
}

// Reuse one pool across hot reloads in development.
const globalForDb = globalThis as unknown as {
  ladlewiseDb?: { db: Database; pool: Pool };
};

/** The app-wide database client. Created on first use. */
export function getDb(): Database {
  if (!globalForDb.ladlewiseDb) {
    globalForDb.ladlewiseDb = createDb(serverEnv().DATABASE_URL);
  }
  return globalForDb.ladlewiseDb.db;
}
