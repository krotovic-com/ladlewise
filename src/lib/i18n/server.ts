import "server-only";

import { connection } from "next/server";
import { serverEnv } from "@/lib/env";
import { translationStore } from "./shared";
import type { Translator } from "./store";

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
  return translationStore().translator(lang ?? currentLang());
}

export async function getTexts(keys: string[], lang?: string) {
  await connection();
  return translationStore().texts(keys, lang ?? currentLang());
}
