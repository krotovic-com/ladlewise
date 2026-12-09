import { randomBytes } from "node:crypto";
import type { BetaMessage } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { eq, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { addItems } from "@/features/inventory/server/items";
import { PageError } from "@/features/recipes/server/fetch-page";
import {
  ImportError,
  importRecipe,
  suggestRecipes,
  tweakRecipe,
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
import { E2E_RECIPE_URL } from "../e2e/fixtures";
import { servePages } from "../e2e/global-setup";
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

const fullRecipe = (servings: number, beef: number) => ({
  title: "Svíčková na smetaně",
  intro: "Klasika.",
  totalMinutes: 180,
  difficulty: "medium",
  servings,
  ingredients: [
    {
      name: "Hovězí zadní",
      amount: beef,
      unit: "g",
      note: "",
      optional: false,
      staple: false,
    },
    {
      name: "Kuřecí prsa",
      amount: 100,
      unit: "g",
      note: "",
      optional: false,
      staple: false,
    },
  ],
  equipment: ["Pekáč"],
  prep: [{ text: "Osol maso." }],
  cook: [{ text: "Duš.", timerMinutes: 120 }],
});

describe("recipe import", () => {
  it("reads a page into an unsaved recipe with steps", async () => {
    const pages = await servePages();
    try {
      const { t, sent } = transport([{ found: true, ...fullRecipe(4, 800) }]);
      await saveApiKey(db, scope.householdId, "sk-ant-api03-chef-0000-aaaa", {
        transport: t,
        encryptionKey,
      });
      const id = await importRecipe(deps(t), scope, E2E_RECIPE_URL, {
        allowPrivate: true,
      });
      const content = String(sent[0]!.messages[0]!.content);
      expect(content).toContain(`Page: ${E2E_RECIPE_URL}`);
      expect(content).toContain("800 g hovězí zadní");

      const recipe = await getRecipe(db, scope.householdId, "cs", id);
      expect(recipe).toMatchObject({
        title: "Svíčková na smetaně",
        saved: false,
        source: "url",
        sourceUrl: E2E_RECIPE_URL,
        servings: 4,
      });
      expect(recipe!.steps.map((step) => step.phase)).toEqual([
        "table",
        "prep",
        "cook",
      ]);
      // Not an idea, not in the cookbook until saved.
      expect(await listIdeas(db, scope.householdId, "cs")).toEqual([]);
      expect(await listCookbook(db, scope.householdId, "cs")).toEqual([]);

      const { t: none } = transport([{ found: false, ...fullRecipe(1, 0) }]);
      await expect(
        importRecipe(deps(none), scope, E2E_RECIPE_URL, { allowPrivate: true }),
      ).rejects.toBeInstanceOf(ImportError);
    } finally {
      pages.close();
    }
  });

  it("refuses local addresses unless allowed", async () => {
    const { t, sent } = transport([]);
    await expect(
      importRecipe(deps(t), scope, "http://127.0.0.1:1/recept"),
    ).rejects.toMatchObject({ code: "blocked" });
    await expect(
      importRecipe(deps(t), scope, "ftp://example.com/x"),
    ).rejects.toBeInstanceOf(PageError);
    expect(sent).toHaveLength(0);
  });
});

describe("recipe tweaks", () => {
  it("rewrites the recipe in place and keeps its rating", async () => {
    const pages = await servePages();
    try {
      const { t, sent } = transport([
        { found: true, ...fullRecipe(4, 800) },
        fullRecipe(2, 400),
      ]);
      await saveApiKey(db, scope.householdId, "sk-ant-api03-chef-0000-aaaa", {
        transport: t,
        encryptionKey,
      });
      const id = await importRecipe(deps(t), scope, E2E_RECIPE_URL, {
        allowPrivate: true,
      });
      await setRating(db, scope.householdId, id, 4);
      await tweakRecipe(deps(t), scope, id, "na 2 porce");
      expect(String(sent[1]!.messages[0]!.content)).toContain(
        "Request: na 2 porce",
      );

      const recipe = await getRecipe(db, scope.householdId, "cs", id);
      expect(recipe).toMatchObject({ servings: 2, rating: 4, saved: true });
      expect(recipe!.ingredients[0]).toMatchObject({
        name: "Hovězí zadní",
        amount: 400,
      });
      expect(recipe!.ingredients[1]).toMatchObject({ have: true });
      expect(recipe!.steps).toHaveLength(3);
      expect(await listCookbook(db, scope.householdId, "cs")).toMatchObject([
        { id, tweak: "na 2 porce" },
      ]);
    } finally {
      pages.close();
    }
  });
});
