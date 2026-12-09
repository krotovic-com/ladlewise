import { and, eq, inArray, like, max } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { translations } from "@/lib/db/schema";
import { interpolate, type TranslateParams } from "./format";
import { SOURCE_LANG, type UiKey } from "./strings/cs";

export type Translator = (key: UiKey, params?: TranslateParams) => string;

type CacheEntry = {
  strings: Map<string, string>;
  version: string | null;
  checkedAt: number;
};

const UI_PREFIX = "ui.%";

/**
 * Reads translations from the database. UI strings are cached in memory per
 * language and reloaded when their newest `updated_at` changes. A missing
 * row falls back to the source language (Czech), then to the key itself.
 */
export class TranslationStore {
  private cache = new Map<string, CacheEntry>();

  constructor(
    private readonly db: Database,
    private readonly options: { recheckMs?: number; now?: () => number } = {},
  ) {}

  private now() {
    return this.options.now?.() ?? Date.now();
  }

  private async uiVersion(lang: string): Promise<string | null> {
    const [row] = await this.db
      .select({ v: max(translations.updatedAt) })
      .from(translations)
      .where(
        and(eq(translations.lang, lang), like(translations.key, UI_PREFIX)),
      );
    return row?.v ? row.v.toISOString() : null;
  }

  private async uiStrings(lang: string): Promise<Map<string, string>> {
    const recheckMs = this.options.recheckMs ?? 30_000;
    const entry = this.cache.get(lang);
    if (entry && this.now() - entry.checkedAt < recheckMs) return entry.strings;

    const version = await this.uiVersion(lang);
    if (entry && entry.version === version) {
      entry.checkedAt = this.now();
      return entry.strings;
    }

    const rows = await this.db
      .select({ key: translations.key, value: translations.value })
      .from(translations)
      .where(
        and(eq(translations.lang, lang), like(translations.key, UI_PREFIX)),
      );
    const strings = new Map(rows.map((r) => [r.key, r.value]));
    this.cache.set(lang, { strings, version, checkedAt: this.now() });
    return strings;
  }

  /** Returns a `t()` function for UI strings in the given language. */
  async translator(lang: string): Promise<Translator> {
    const primary = await this.uiStrings(lang);
    const fallback =
      lang === SOURCE_LANG ? primary : await this.uiStrings(SOURCE_LANG);
    return (key, params) =>
      interpolate(primary.get(key) ?? fallback.get(key) ?? key, params);
  }

  /**
   * Looks up data texts such as `recipe.<id>.title` (not cached). Missing
   * keys fall back to the source language and are left out if still missing.
   */
  async texts(keys: string[], lang: string): Promise<Map<string, string>> {
    if (keys.length === 0) return new Map();
    const langs = lang === SOURCE_LANG ? [lang] : [lang, SOURCE_LANG];
    const rows = await this.db
      .select({
        key: translations.key,
        lang: translations.lang,
        value: translations.value,
      })
      .from(translations)
      .where(
        and(inArray(translations.key, keys), inArray(translations.lang, langs)),
      );

    const result = new Map<string, string>();
    for (const row of rows) {
      if (row.lang === lang || !result.has(row.key))
        result.set(row.key, row.value);
    }
    return result;
  }
}
