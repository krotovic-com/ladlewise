import "server-only";

import { connection } from "next/server";
import { getDb } from "@/lib/db/client";
import { serverEnv } from "@/lib/env";
import { TranslationStore, type Translator } from "./store";

const globalForI18n = globalThis as unknown as {
  ladlewiseI18n?: TranslationStore;
};

function store(): TranslationStore {
  globalForI18n.ladlewiseI18n ??= new TranslationStore(getDb());
  return globalForI18n.ladlewiseI18n;
}

/** The app's single, global language. Becomes a stored setting later. */
export function currentLang(): string {
  return serverEnv().DEFAULT_LANG;
}

/**
 * Returns `t()` for UI strings. Translations are read per request (never
 * during the build), so the database is not needed at build time.
 */
export async function getT(lang?: string): Promise<Translator> {
  await connection();
  return store().translator(lang ?? currentLang());
}

export async function getTexts(keys: string[], lang?: string) {
  await connection();
  return store().texts(keys, lang ?? currentLang());
}
