import { sql } from "drizzle-orm";
import {
  index,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const translationOrigin = pgEnum("translation_origin", [
  "seed",
  "ai",
  "user",
  "machine_translated",
]);

/**
 * Every localized text lives here, keyed by (key, lang). Other tables never
 * store localized text; they derive a key from their own id, for example
 * `recipe.<id>.title` or `ingredient.<id>.name`.
 */
export const translations = pgTable(
  "translations",
  {
    key: text("key").notNull(),
    lang: text("lang").notNull(),
    value: text("value").notNull(),
    origin: translationOrigin("origin").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.key, t.lang] }),
    // Lets a recipe's rows be read or deleted by key prefix (LIKE 'recipe.<id>.%').
    index("translations_key_prefix_idx").using(
      "btree",
      sql`${t.key} text_pattern_ops`,
    ),
  ],
);

export type Translation = typeof translations.$inferSelect;
export type NewTranslation = typeof translations.$inferInsert;
