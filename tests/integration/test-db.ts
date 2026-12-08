import { createDb } from "@/lib/db/client";

/** Database used by integration tests. Recreated by the global setup. */
export function testDatabaseUrl(): string {
  return (
    process.env.TEST_DATABASE_URL ??
    "postgres://ladlewise:ladlewise@localhost:5432/ladlewise_test"
  );
}

export function connectTestDb() {
  return createDb(testDatabaseUrl());
}
