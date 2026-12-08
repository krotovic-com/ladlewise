import { Client } from "pg";
import { createDb } from "@/lib/db/client";
import { migrateAndSeed } from "@/lib/db/migrate";
import { testDatabaseUrl } from "./test-db";

/** Drops and recreates the test database, then applies all migrations. */
export default async function setup() {
  const url = new URL(testDatabaseUrl());
  const name = url.pathname.slice(1);
  if (!/^[a-z0-9_]+$/.test(name) || !name.endsWith("_test")) {
    throw new Error(
      `Refusing to recreate database "${name}": name must end in _test`,
    );
  }

  const adminUrl = new URL(url);
  adminUrl.pathname = "/postgres";
  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  await admin.query(`drop database if exists ${name} with (force)`);
  await admin.query(`create database ${name}`);
  await admin.end();

  const { db, pool } = createDb(url.toString());
  await migrateAndSeed(db, "./drizzle");
  await pool.end();
}
