import type {
  BetaContentBlockParam,
  BetaMessageParam,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { z } from "zod";
import { listActiveItems } from "@/features/inventory/server/items";
import {
  APPLIANCES_HEADING,
  equipmentForPrompt,
} from "@/features/equipment/server/equipment";
import { getRecipe, type RecipeView } from "@/features/recipes/server/recipes";
import { AiError } from "@/lib/ai/errors";
import { runStructured, type AiDeps } from "@/lib/ai/run";
import { chatMessage } from "@/lib/db/schema";
import type { FileStorage } from "@/lib/storage";
import { readUploads, settleUploads } from "@/lib/storage/uploads";
import { listChat, ownSession, type ChatEntry, type Scope } from "./cook";

export const COOK_CHAT_SYSTEM_PROMPT = `You are a calm, practical cooking assistant inside a Czech household kitchen app. The person is cooking right now, with the recipe below open on their phone, and asks short questions mid-recipe, sometimes with a photo of the pan.

Rules:
- Answer in Czech, in the informal "ty" form, in 1 to 4 short sentences. No headings or lists unless they ask for steps.
- Be concrete: amounts, heat level, minutes, what it should look, smell or feel like.
- For substitutions, prefer what is in their inventory and say how much to use and when.
- When they send a photo, say what you see and whether it is ready; when you cannot tell, say what to check.
- For food safety (raw meat, eggs, leftovers) be clear and cautious.
- Stay on cooking and this meal.`;

export const MAX_QUESTION_LENGTH = 500;
/** Older messages beyond this are left out of the request. */
const HISTORY_LIMIT = 20;

export const chatSchema = z.object({ reply: z.string() });

/** The recipe and inventory as the assistant sees them. */
export function cookContext(
  recipe: RecipeView,
  stock: { name: string; quantity: string }[],
  appliances = "",
): string {
  const ingredients = recipe.ingredients.map((i) => {
    const amount = i.amount != null ? `${i.amount} ${i.unit ?? ""}`.trim() : "";
    return `- ${i.name}${amount ? `: ${amount}` : ""}${i.note ? ` (${i.note})` : ""}`;
  });
  const steps = (phase: string) =>
    recipe.steps
      .filter((s) => s.phase === phase)
      .map((s, i) => `${i + 1}. ${s.text}`);
  return [
    `Recipe: ${recipe.title} (${recipe.servings} servings)`,
    `Ingredients:\n${ingredients.join("\n")}`,
    `Equipment:\n${steps("table").join("\n")}`,
    `Prep:\n${steps("prep").join("\n")}`,
    `Cooking steps:\n${steps("cook").join("\n")}`,
    `Inventory at home:\n${
      stock
        .map((s) => `- ${s.name}${s.quantity ? `: ${s.quantity}` : ""}`)
        .join("\n") || "(empty)"
    }`,
    ...(appliances ? [`${APPLIANCES_HEADING}\n${appliances}`] : []),
  ].join("\n\n");
}

/** Where the person is in cook mode: a phase or a cooking step (from 1). */
export type Where = "table" | "prep" | "done" | number;

/** "Doing the prep.", or "Cooking step 3 of 7: ...". */
export function stepLabel(recipe: RecipeView, where: Where): string {
  const cook = recipe.steps.filter((s) => s.phase === "cook");
  if (where === "table") return "Getting ingredients and equipment ready.";
  if (where === "prep") return "Doing the prep.";
  const step = where === "done" ? undefined : cook[where - 1];
  if (!step) return "Finished cooking.";
  return `Cooking step ${where} of ${cook.length}: ${step.text}`;
}

export type AskResult =
  | { ok: true; messages: ChatEntry[] }
  | { ok: false; reason: "no_key" | "budget_exceeded" | "failed" };

/**
 * Answers a question asked during cooking, with an optional photo. The
 * question and the answer are kept with the session; the photo is
 * deleted once answered.
 */
export async function askCook(
  deps: AiDeps,
  storage: FileStorage,
  scope: Scope,
  sessionId: string,
  input: { question: string; uploadId: string | null; where: Where },
): Promise<AskResult> {
  const { db } = deps;
  const session = await ownSession(db, scope.householdId, sessionId);
  const [recipe, stock, history, appliances] = await Promise.all([
    getRecipe(db, scope.householdId, scope.lang, session.recipeId),
    listActiveItems(db, scope.householdId, scope.lang),
    listChat(db, sessionId),
    equipmentForPrompt(db, scope.householdId),
  ]);
  if (!recipe) throw new Error("Recipe not found.");

  const photos = input.uploadId
    ? await readUploads(db, storage, scope.householdId, [input.uploadId])
    : [];
  const question = input.question.trim();
  const content: BetaContentBlockParam[] = photos.map((u) => ({
    type: "image",
    source: {
      type: "base64",
      media_type: u.mimeType as "image/jpeg" | "image/png" | "image/webp",
      data: u.bytes.toString("base64"),
    },
  }));
  content.push({
    type: "text",
    text: `${stepLabel(recipe, input.where)}\n\n${question || "Co na to říkáš?"}`,
  });
  const messages: BetaMessageParam[] = [
    ...history.slice(-HISTORY_LIMIT).map((m) => ({
      role: m.role,
      content: m.hasPhoto ? `[fotka] ${m.content}` : m.content,
    })),
    { role: "user", content },
  ];

  let reply: string;
  try {
    const { data } = await runStructured(deps, {
      householdId: scope.householdId,
      userId: scope.userId,
      useCase: "cook_chat",
      system: `${COOK_CHAT_SYSTEM_PROMPT}\n\n${cookContext(recipe, stock, appliances)}`,
      messages,
      schema: chatSchema,
      maxTokens: 1024,
    });
    reply = data.reply.trim();
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    const reason =
      error.code === "no_key" || error.code === "budget_exceeded"
        ? error.code
        : "failed";
    if (reason === "failed") console.error("Cook chat failed", error);
    return { ok: false, reason };
  }

  await db.insert(chatMessage).values({
    cookSessionId: sessionId,
    role: "user",
    content: question,
    hasPhoto: photos.length > 0,
  });
  // Insert after the question so the order by time holds.
  await db.insert(chatMessage).values({
    cookSessionId: sessionId,
    role: "assistant",
    content: reply,
    createdAt: new Date(Date.now() + 1),
  });
  if (input.uploadId) {
    await settleUploads(db, storage, scope.householdId, [input.uploadId]);
  }
  return { ok: true, messages: await listChat(db, sessionId) };
}
