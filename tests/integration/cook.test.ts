import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { BetaMessage } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { eq, like } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { askCook, stepLabel } from "@/features/cook/server/chat";
import {
  finishCooking,
  getCookView,
  setStep,
  startCooking,
} from "@/features/cook/server/cook";
import { addItems, listActiveItems } from "@/features/inventory/server/items";
import {
  addImportedRecipe,
  getRecipe,
  listCookbook,
} from "@/features/recipes/server/recipes";
import { listShopping } from "@/features/shopping/server/list";
import { saveApiKey } from "@/lib/ai/settings";
import type { ClaudeRequest, ClaudeTransport } from "@/lib/ai/transport";
import { seedOwner } from "@/lib/auth/seed-owner";
import * as s from "@/lib/db/schema";
import { localStorage } from "@/lib/storage";
import { createUpload } from "@/lib/storage/uploads";
import { connectTestDb } from "./test-db";

const { db, pool } = connectTestDb();
afterAll(async () => {
  await pool.end();
});

const encryptionKey = randomBytes(32);
let scope: { householdId: string; userId: string; lang: string };
let recipeId: string;
let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "ladlewise-cook-"));
  await db.delete(s.organization);
  await db.delete(s.user);
  await db.delete(s.ingredient);
  await db
    .delete(s.translations)
    .where(like(s.translations.key, "ingredient.%"));
  await db.delete(s.translations).where(like(s.translations.key, "recipe.%"));
  const owner = await seedOwner(db, {
    email: "cook@example.com",
    name: "Cook",
    household: "Cook test",
  });
  scope = { ...owner, lang: "cs" };
  recipeId = await addImportedRecipe(
    db,
    scope,
    {
      title: "Kuřecí rizoto",
      intro: "",
      totalMinutes: 40,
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
          name: "Cibule",
          amount: 1,
          unit: "pcs",
          note: "",
          optional: false,
          staple: false,
        },
        {
          name: "Parmazán",
          amount: 40,
          unit: "g",
          note: "",
          optional: false,
          staple: false,
        },
      ],
    },
    [
      { phase: "table", text: "Pánev", timerSeconds: null },
      { phase: "prep", text: "Nakrájej cibuli.", timerSeconds: null },
      { phase: "cook", text: "Osmahni cibuli.", timerSeconds: null },
      { phase: "cook", text: "Opeč kuře.", timerSeconds: 360 },
    ],
    "https://example.com/rizoto",
  );
  await addItems(db, scope, [
    {
      name: "Kuřecí prsa",
      quantity: "300 g",
      location: "fridge",
      expiresOn: "2026-12-10",
      expirySource: "user",
    },
    {
      name: "Kuřecí prsa",
      quantity: "500 g",
      location: "freezer",
      expiresOn: "2027-03-01",
      expirySource: "user",
    },
    {
      name: "Cibule",
      quantity: "3 ks",
      location: "pantry",
      expiresOn: null,
      expirySource: null,
    },
  ]);
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("cook sessions", () => {
  it("starts once and resumes the same session", async () => {
    const a = await startCooking(db, scope, recipeId);
    await setStep(db, scope.householdId, a, 3);
    expect(await startCooking(db, scope, recipeId)).toBe(a);
    // A session from yesterday is not resumed.
    const tomorrow = new Date(Date.now() + 24 * 3600_000);
    expect(await startCooking(db, scope, recipeId, tomorrow)).not.toBe(a);

    const view = await getCookView(db, scope.householdId, "cs", a);
    expect(view?.currentStep).toBe(3);
    expect(view?.recipe.title).toBe("Kuřecí rizoto");
  });

  it("offers the soonest-expiring item of each ingredient for deduction", async () => {
    const id = await startCooking(db, scope, recipeId);
    const view = await getCookView(db, scope.householdId, "cs", id);
    expect(view?.deduct.map((d) => [d.name, d.have, d.amount, d.unit])).toEqual(
      [
        ["Kuřecí prsa", "300 g", 300, "g"],
        ["Cibule", "3 ks", 1, "pcs"],
      ],
    );
  });

  it("deducts, rates and suggests restocking what ran out", async () => {
    const id = await startCooking(db, scope, recipeId);
    const view = (await getCookView(db, scope.householdId, "cs", id))!;
    await finishCooking(db, scope, id, {
      rating: 4,
      used: [
        { inventoryItemId: view.deduct[0]!.inventoryItemId, quantityLeft: "" },
        {
          inventoryItemId: view.deduct[1]!.inventoryItemId,
          quantityLeft: "2 ks",
        },
      ],
    });

    const stock = await listActiveItems(db, scope.householdId, "cs");
    expect(stock.map((i) => [i.name, i.quantity])).toEqual([
      ["Kuřecí prsa", "500 g"],
      ["Cibule", "2 ks"],
    ]);
    const events = await db
      .select({ kind: s.inventoryEvent.kind })
      .from(s.inventoryEvent)
      .where(eq(s.inventoryEvent.cookSessionId, id));
    expect(events.map((e) => e.kind).sort()).toEqual(["cooked", "used_up"]);

    const recipe = await getRecipe(db, scope.householdId, "cs", recipeId);
    expect(recipe?.rating).toBe(4);
    const [card] = await listCookbook(db, scope.householdId, "cs");
    expect(card?.cookedCount).toBe(1);
    // Chicken is still in the freezer, so nothing goes on the list.
    expect(await listShopping(db, scope.householdId, "cs")).toEqual([]);

    // Finishing twice does nothing.
    await finishCooking(db, scope, id, { rating: 1, used: [] });
    expect(
      (await getRecipe(db, scope.householdId, "cs", recipeId))?.rating,
    ).toBe(4);
  });

  it("refuses another household's session", async () => {
    const id = await startCooking(db, scope, recipeId);
    const other = await seedOwner(db, {
      email: "other@example.com",
      name: "Other",
      household: "Other",
    });
    expect(await getCookView(db, other.householdId, "cs", id)).toBeNull();
    await expect(setStep(db, other.householdId, id, 1)).rejects.toThrow();
  });
});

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
        usage: { input_tokens: 1000, output_tokens: 100 },
        content: [{ type: "text", text: JSON.stringify(reply) }],
      } as unknown as BetaMessage;
    },
    verifyKey: async () => true,
  };
  return { t, sent };
}

describe("cook chat", () => {
  it("describes where the cook is", async () => {
    const recipe = (await getRecipe(db, scope.householdId, "cs", recipeId))!;
    expect(stepLabel(recipe, "prep")).toBe("Doing the prep.");
    expect(stepLabel(recipe, 2)).toBe("Cooking step 2 of 2: Opeč kuře.");
    expect(stepLabel(recipe, "done")).toBe("Finished cooking.");
  });

  it("answers with the recipe, inventory and history, and keeps a photo only until answered", async () => {
    const id = await startCooking(db, scope, recipeId);
    const { t, sent } = transport([
      { reply: "Mléko a kousek másla." },
      { reply: "Ještě minutu." },
    ]);
    await saveApiKey(db, scope.householdId, "sk-ant-api03-cook-0000-aaaa", {
      transport: t,
      encryptionKey,
    });
    const deps = { db, transport: t, encryptionKey, usdToEur: 1 };
    const storage = localStorage(root);

    const first = await askCook(deps, storage, scope, id, {
      question: "Čím nahradím smetanu?",
      uploadId: null,
      where: 1,
    });
    expect(first).toMatchObject({ ok: true });

    const photo = await createUpload(db, storage, {
      householdId: scope.householdId,
      userId: scope.userId,
      kind: "cook_chat",
      mimeType: "image/jpeg",
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
    });
    const second = await askCook(deps, storage, scope, id, {
      question: "Je to hotové?",
      uploadId: photo.id,
      where: 2,
    });
    expect(second.ok && second.messages).toEqual([
      expect.objectContaining({
        role: "user",
        content: "Čím nahradím smetanu?",
      }),
      expect.objectContaining({
        role: "assistant",
        content: "Mléko a kousek másla.",
      }),
      expect.objectContaining({ role: "user", hasPhoto: true }),
      expect.objectContaining({ role: "assistant", content: "Ještě minutu." }),
    ]);

    const request = sent[1]!;
    expect(String(request.system)).toContain("Recipe: Kuřecí rizoto");
    expect(String(request.system)).toContain("- Cibule: 3 ks");
    expect(request.messages).toHaveLength(3);
    const last = JSON.stringify(request.messages[2]);
    expect(last).toContain('"type":"image"');
    expect(last).toContain("Cooking step 2 of 2: Opeč kuře.");
    // The photo is gone once answered.
    const left = await db
      .select()
      .from(s.upload)
      .where(eq(s.upload.id, photo.id));
    expect(left).toEqual([]);
  });

  it("reports a missing key without saving the question", async () => {
    const id = await startCooking(db, scope, recipeId);
    const { t, sent } = transport([]);
    const result = await askCook(
      { db, transport: t, encryptionKey, usdToEur: 1 },
      localStorage(root),
      scope,
      id,
      { question: "Ahoj", uploadId: null, where: "table" },
    );
    expect(result).toEqual({ ok: false, reason: "no_key" });
    expect(sent).toHaveLength(0);
    const view = await getCookView(db, scope.householdId, "cs", id);
    expect(view?.chat).toEqual([]);
  });
});
