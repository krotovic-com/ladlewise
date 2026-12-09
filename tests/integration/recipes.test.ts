import { randomBytes } from "node:crypto";
import type { BetaMessage } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { eq, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { addItems } from "@/features/inventory/server/items";
import {
  suggestRecipes,
  writeRecipeSteps,
} from "@/features/recipes/server/generate";
import {
  addToShoppingList,
  getRecipe,
  listCookbook,
  listIdeas,
  setRating,
  type NewRecipe,
} from "@/features/recipes/server/recipes";
import type { AiDeps } from "@/lib/ai/run";
import { saveApiKey } from "@/lib/ai/settings";
import type { ClaudeRequest, ClaudeTransport } from "@/lib/ai/transport";
import { seedOwner } from "@/lib/auth/seed-owner";
import * as s from "@/lib/db/schema";
import { connectTestDb } from "./test-db";

const { db, pool } = connectTestDb();
afterAll(async () => {
  await pool.end();
});

const encryptionKey = randomBytes(32);
let scope: { householdId: string; userId: string; lang: string };

function transport(replies: object[]) {
  const sent: ClaudeRequest[] = [];
  const t: ClaudeTransport = {
    async send(_key, request) {
      sent.push(request);
      const reply = replies.shift();
      if (!reply) throw new Error("No reply left");
      return {
        id: "msg",
        type: "message",
        role: "assistant",
        model: request.model,
        stop_reason: "end_turn",
        usage: { input_tokens: 1000, output_tokens: 500 },
        content: [{ type: "text", text: JSON.stringify(reply) }],
      } as unknown as BetaMessage;
    },
    verifyKey: async () => true,
  };
  return { t, sent };
}
const deps = (t: ClaudeTransport): AiDeps => ({
  db,
  transport: t,
  encryptionKey,
  usdToEur: 1,
});

const idea = (title: string): NewRecipe & { difficulty: "easy" } => ({
  title,
  intro: "Spotřebuje kuře.",
  totalMinutes: 30,
  difficulty: "easy",
  servings: 2,
  ingredients: [
    {
      name: "Kuřecí prsa",
      amount: 300,
      unit: "g",
      note: "",
      optional: false,
      staple: false,
    },
    {
      name: "Parmazán",
      amount: 40,
      unit: "g",
      note: "",
      optional: true,
      staple: false,
    },
    {
      name: "Sůl",
      amount: null,
      unit: "to_taste",
      note: "",
      optional: false,
      staple: true,
    },
  ],
});

beforeEach(async () => {
  await db.delete(s.organization);
  await db.delete(s.user);
  await db.delete(s.ingredient);
  await db
    .delete(s.translations)
    .where(like(s.translations.key, "ingredient.%"));
  await db.delete(s.translations).where(like(s.translations.key, "recipe.%"));
  const owner = await seedOwner(db, {
    email: "chef@example.com",
    name: "Chef",
    household: "Recipes test",
  });
  scope = { ...owner, lang: "cs" };
  await addItems(db, scope, [
    {
      name: "Kuřecí prsa",
      quantity: "500 g",
      location: "fridge",
      expiresOn: "2026-12-10",
      expirySource: "user",
    },
  ]);
});

describe("recipe ideas", () => {
  it("asks the recipe model with the inventory and stores the ideas", async () => {
    const { t, sent } = transport([{ ideas: [idea("Kuřecí rizoto")] }]);
    await saveApiKey(db, scope.householdId, "sk-ant-api03-chef-0000-aaaa", {
      transport: t,
      encryptionKey,
    });
    await suggestRecipes(
      deps(t),
      scope,
      { time: 30, mood: null, stock: "have" },
      "2026-12-09",
    );
    const prompt = String(sent[0]!.messages[0]!.content);
    expect(sent[0]!.model).toBe("claude-sonnet-5-5");
    expect(prompt).toContain("- Kuřecí prsa · 500 g · use within 1 days");
    expect(prompt).toContain("Time: at most 30 minutes");

    const ideas = await listIdeas(db, scope.householdId, "cs");
    expect(ideas).toMatchObject([
      {
        title: "Kuřecí rizoto",
        uses: ["Kuřecí prsa"],
        missing: [{ name: "Parmazán", optional: true }],
      },
    ]);
  });

  it("replaces old ideas but keeps saved ones", async () => {
    const { t } = transport([
      { ideas: [idea("První"), idea("Druhý")] },
      { ideas: [idea("Třetí")] },
    ]);
    await saveApiKey(db, scope.householdId, "sk-ant-api03-chef-0000-aaaa", {
      transport: t,
      encryptionKey,
    });
    const filters = { time: null, mood: null, stock: "have" } as const;
    await suggestRecipes(deps(t), scope, filters, "2026-12-09");
    const [first] = await listIdeas(db, scope.householdId, "cs");
    await setRating(db, scope.householdId, first!.id, 5);
    await suggestRecipes(deps(t), scope, filters, "2026-12-09");

    expect(
      (await listIdeas(db, scope.householdId, "cs")).map((r) => r.title),
    ).toEqual(["Třetí"]);
    expect(await listCookbook(db, scope.householdId, "cs")).toMatchObject([
      { title: "První", rating: 5 },
    ]);
    const texts = await db
      .select()
      .from(s.translations)
      .where(like(s.translations.key, "recipe.%.title"));
    expect(texts.map((r) => r.value).sort()).toEqual(["První", "Třetí"]);
  });

  it("writes the steps once and puts missing items on the shopping list", async () => {
    const { t, sent } = transport([
      { ideas: [idea("Kuřecí rizoto")] },
      {
        equipment: ["Hrnec"],
        prep: [{ text: "Nakrájej kuře." }],
        cook: [{ text: "Duš 15 minut.", timerMinutes: 15 }],
      },
    ]);
    await saveApiKey(db, scope.householdId, "sk-ant-api03-chef-0000-aaaa", {
      transport: t,
      encryptionKey,
    });
    await suggestRecipes(
      deps(t),
      scope,
      { time: null, mood: null, stock: "have" },
      "2026-12-09",
    );
    const [card] = await listIdeas(db, scope.householdId, "cs");
    await writeRecipeSteps(deps(t), scope, card!.id);
    await writeRecipeSteps(deps(t), scope, card!.id);
    expect(sent).toHaveLength(2);
    expect(String(sent[1]!.messages[0]!.content)).toContain(
      "- Kuřecí prsa · 300 g",
    );

    const recipe = await getRecipe(db, scope.householdId, "cs", card!.id);
    expect(recipe!.steps).toEqual([
      { position: 0, phase: "table", text: "Hrnec", timerSeconds: null },
      {
        position: 1,
        phase: "prep",
        text: "Nakrájej kuře.",
        timerSeconds: null,
      },
      { position: 2, phase: "cook", text: "Duš 15 minut.", timerSeconds: 900 },
    ]);
    const parmesan = recipe!.ingredients.find((i) => i.name === "Parmazán")!;
    expect(parmesan).toMatchObject({ have: false, onShoppingList: false });
    await addToShoppingList(db, scope, card!.id, parmesan.ingredientId, "40 g");
    await addToShoppingList(db, scope, card!.id, parmesan.ingredientId, "40 g");
    const list = await db
      .select()
      .from(s.shoppingItem)
      .where(eq(s.shoppingItem.householdId, scope.householdId));
    expect(list).toMatchObject([{ quantity: "40 g", source: "recipe" }]);
    const again = await getRecipe(db, scope.householdId, "cs", card!.id);
    expect(again!.ingredients.find((i) => i.name === "Parmazán")).toMatchObject(
      {
        onShoppingList: true,
      },
    );
  });
});
