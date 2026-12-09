import "server-only";

import { getAiSettingsView } from "@/lib/ai/settings";
import { monthSpendEur } from "@/lib/ai/usage";
import { getDb } from "@/lib/db";

/** Settings plus this month's spend, for the hub and the AI screen. */
export async function aiOverview(householdId: string) {
  const db = getDb();
  const [settings, spentEur] = await Promise.all([
    getAiSettingsView(db, householdId),
    monthSpendEur(db, householdId),
  ]);
  return { settings, spentEur };
}
