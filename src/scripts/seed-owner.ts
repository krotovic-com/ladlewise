import { parseArgs } from "node:util";
import { seedOwner } from "@/lib/auth/seed-owner";
import { createSignInLink } from "@/lib/auth/sign-in-link";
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
  const link = await createSignInLink(db, {
    email: values.email,
    appUrl: process.env.APP_URL ?? "http://localhost:3000",
    secret: process.env.BETTER_AUTH_SECRET,
  });
  if (link) {
    console.log(
      `\nOne-time sign-in link (valid ${link.expiresInMinutes} minutes, works once):\n${link.url}\n`,
    );
    console.log(
      "Open it, then add a passkey in Settings. Run this command again for a new link.",
    );
  }
} catch (error) {
  console.error("Seeding the owner failed:", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
