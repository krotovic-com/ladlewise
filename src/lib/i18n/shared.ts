import { getDb } from "@/lib/db/client";
import { TranslationStore } from "./store";

const globalForI18n = globalThis as unknown as {
  ladlewiseI18n?: TranslationStore;
};

/** The app-wide translation store (shares one in-memory cache). */
export function translationStore(): TranslationStore {
  globalForI18n.ladlewiseI18n ??= new TranslationStore(getDb());
  return globalForI18n.ladlewiseI18n;
}
