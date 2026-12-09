import { and, eq, like, notInArray, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { translations } from "@/lib/db/schema";
import { cs, SOURCE_LANG } from "./strings/cs";

/**
 * Writes the bundled UI strings to the translations table. Seed rows are
 * updated when their text changes and removed when their key is gone; rows
 * edited by a person (origin `user`) are never overwritten.
 */
export async function seedUiStrings(db: Database): Promise<void> {
  const entries = Object.entries(cs);
  await db.transaction(async (tx) => {
    await tx
      .insert(translations)
      .values(
        entries.map(([key, value]) => ({
          key,
          lang: SOURCE_LANG,
          value,
          origin: "seed" as const,
        })),
      )
      .onConflictDoUpdate({
        target: [translations.key, translations.lang],
        set: { value: sql`excluded.value`, updatedAt: sql`now()` },
        setWhere: sql`${translations.origin} = 'seed' and ${translations.value} is distinct from excluded.value`,
      });

    await tx.delete(translations).where(
      and(
        eq(translations.origin, "seed"),
        like(translations.key, "ui.%"),
        notInArray(
          translations.key,
          entries.map(([key]) => key),
        ),
      ),
    );
  });
}
