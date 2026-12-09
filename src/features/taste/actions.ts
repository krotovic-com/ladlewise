"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { tasteProfileSchema } from "@/lib/db/json-types";
import { MAX_ENTRIES, MAX_ENTRY_LENGTH } from "./presets";
import { saveTasteProfile } from "./server/taste";

const list = z.array(z.string().max(MAX_ENTRY_LENGTH * 2)).max(MAX_ENTRIES * 2);

export async function saveTasteProfileAction(input: unknown) {
  const user = await requireUser();
  const profile = tasteProfileSchema
    .extend({ diets: list, allergies: list, dislikes: list, cuisines: list })
    .parse(input);
  await saveTasteProfile(getDb(), user.id, profile);
  revalidatePath("/settings", "layout");
}
