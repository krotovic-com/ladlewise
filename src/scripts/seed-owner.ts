import { parseArgs } from "node:util";
import { seedOwner } from "@/lib/auth/seed-owner";
import { createDb } from "@/lib/db/client";

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    name: { type: "string" },
    household: { type: "string", default: "Domácnost" },
  },
});

if (!values.email || !values.name) {
  console.error(
    'Usage: seed-owner --email you@example.com --name "Your name" [--household "Name"]',
  );
  process.exit(1);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const { db, pool } = createDb(url);
try {
  const result = await seedOwner(db, {
    email: values.email,
    name: values.name,
    household: values.household!,
  });
  console.log(
    `Owner ready: user ${result.userId}, household ${result.householdId}.`,
  );
  console.log("Sign in with the email link, then add a passkey.");
} catch (error) {
  console.error("Seeding the owner failed:", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
