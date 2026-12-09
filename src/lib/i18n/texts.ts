import { and, eq, like, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { translations, type NewTranslation } from "@/lib/db/schema";

type Executor = Pick<Database, "insert" | "delete" | "select">;
type Origin = NewTranslation["origin"];

/** Writes data texts (insert or replace) in one language. */
export async function writeTexts(
  db: Executor,
  texts: Record<string, string>,
  lang: string,
  origin: Origin,
): Promise<void> {
  const rows = Object.entries(texts).map(([key, value]) => ({
    key,
    lang,
    value,
    origin,
  }));
  if (rows.length === 0) return;
  await db
    .insert(translations)
    .values(rows)
    .onConflictDoUpdate({
      target: [translations.key, translations.lang],
      set: {
        value: sql`excluded.value`,
        origin: sql`excluded.origin`,
        updatedAt: sql`now()`,
      },
    });
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Deletes every text whose key starts with `prefix`, in all languages. */
export async function deleteTextsWithPrefix(
  db: Executor,
  prefix: string,
): Promise<void> {
  await db
    .delete(translations)
    .where(like(translations.key, `${escapeLike(prefix)}%`));
}

/** Deletes one key in all languages. */
export async function deleteText(db: Executor, key: string): Promise<void> {
  await db.delete(translations).where(eq(translations.key, key));
}

/** Finds keys under `prefix` whose text in `lang` equals `value` (ignoring case). */
export async function findKeysByText(
  db: Executor,
  prefix: string,
  value: string,
  lang: string,
): Promise<string[]> {
  const rows = await db
    .select({ key: translations.key })
    .from(translations)
    .where(
      and(
        like(translations.key, `${escapeLike(prefix)}%`),
        eq(translations.lang, lang),
        sql`lower(${translations.value}) = lower(${value.trim()})`,
      ),
    );
  return rows.map((r) => r.key);
}
