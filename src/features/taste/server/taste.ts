import { loadTasteProfile } from "@/features/recipes/server/generate";
import type { Database } from "@/lib/db";
import { tasteProfileSchema, type TasteProfile } from "@/lib/db/json-types";
import { userSettings } from "@/lib/db/schema";
import { MAX_ENTRIES, MAX_ENTRY_LENGTH } from "../presets";

export { loadTasteProfile };

/** Trims, drops empty and repeated entries (ignoring case) and caps the list. */
export function cleanList(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const item = raw.trim().replace(/\s+/g, " ").slice(0, MAX_ENTRY_LENGTH);
    const key = item.toLocaleLowerCase("cs");
    if (!item || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out.slice(0, MAX_ENTRIES);
}

export async function saveTasteProfile(
  db: Database,
  userId: string,
  input: TasteProfile,
): Promise<TasteProfile> {
  const profile = tasteProfileSchema.parse({
    ...input,
    diets: cleanList(input.diets),
    allergies: cleanList(input.allergies),
    dislikes: cleanList(input.dislikes),
    cuisines: cleanList(input.cuisines),
  });
  await db
    .insert(userSettings)
    .values({ userId, tasteProfile: profile })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: { tasteProfile: profile, updatedAt: new Date() },
    });
  return profile;
}
