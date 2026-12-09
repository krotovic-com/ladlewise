"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAiDeps } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { currentLang } from "@/lib/i18n/server";
import { getStorage } from "@/lib/storage/server";
import { askCook, MAX_QUESTION_LENGTH, type Where } from "./server/chat";
import { finishCooking, setStep, startCooking } from "./server/cook";

async function scope() {
  const user = await requireUser();
  if (!user.householdId) throw new Error("The user has no household.");
  return {
    householdId: user.householdId,
    userId: user.id,
    lang: currentLang(),
  };
}

const id = z.uuid();

/** "Začít vařit": opens cook mode for the recipe. */
export async function startCookingAction(recipeId: string) {
  const s = await scope();
  const sessionId = await startCooking(getDb(), s, id.parse(recipeId));
  redirect(`/cook/${sessionId}`);
}

export async function setStepAction(sessionId: string, step: number) {
  const s = await scope();
  await setStep(
    getDb(),
    s.householdId,
    id.parse(sessionId),
    z.number().int().min(0).max(200).parse(step),
  );
}

export async function askCookAction(
  sessionId: string,
  question: string,
  uploadId: string | null,
  where: Where,
) {
  const s = await scope();
  return askCook(getAiDeps(), getStorage(), s, id.parse(sessionId), {
    question: z.string().max(MAX_QUESTION_LENGTH).parse(question),
    uploadId: id.nullable().parse(uploadId),
    where: z
      .union([
        z.enum(["table", "prep", "done"]),
        z.number().int().min(1).max(200),
      ])
      .parse(where),
  });
}

const finishSchema = z.object({
  rating: z.number().int().min(1).max(5).nullable(),
  used: z
    .array(z.object({ inventoryItemId: id, quantityLeft: z.string().max(100) }))
    .max(100),
});

export async function finishCookingAction(sessionId: string, input: unknown) {
  const s = await scope();
  const recipeId = await finishCooking(
    getDb(),
    s,
    id.parse(sessionId),
    finishSchema.parse(input),
  );
  revalidatePath("/inventory");
  revalidatePath("/shopping");
  revalidatePath("/");
  revalidatePath("/recipes", "layout");
  redirect(recipeId ? `/recipes/${recipeId}` : "/recipes/cookbook");
}
