import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { BetaMessage } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { and, eq, like } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  addItems,
  finishItem,
  listActiveItems,
} from "@/features/inventory/server/items";
import {
  addImportedRecipe,
  addToShoppingList,
} from "@/features/recipes/server/recipes";
import {
  addManualItem,
  clearBought,
  confirmPurchase,
  listOpen,
  listShopping,
  removeItem,
  setBought,
} from "@/features/shopping/server/list";
import { listPrompt, scanPurchase } from "@/features/shopping/server/scan";
import {
  isLowQuantity,
  suggestStaples,
} from "@/features/shopping/server/staples";
import type { AiDeps } from "@/lib/ai/run";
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
let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "ladlewise-shopping-"));
  await db.delete(s.organization);
  await db.delete(s.user);
  await db.delete(s.ingredient);
  await db
    .delete(s.translations)
    .where(like(s.translations.key, "ingredient.%"));
  await db.delete(s.translations).where(like(s.translations.key, "recipe.%"));
  const owner = await seedOwner(db, {
    email: "shopper@example.com",
    name: "Shopper",
    household: "Shopping test",
  });
  scope = { ...owner, lang: "cs" };
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const names = (rows: { name: string }[]) => rows.map((r) => r.name);

describe("shopping list", () => {
  it("lists items by source with the recipe title, and dedupes typed items", async () => {
    const recipeId = await addImportedRecipe(
      db,
      scope,
      {
        title: "Kuřecí rizoto",
        intro: "",
        totalMinutes: 30,
        difficulty: "easy",
        servings: 2,
        ingredients: [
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
      [],
      "https://example.com/rizoto",
    );
    const [parmazan] = await db
      .select()
      .from(s.recipeIngredient)
      .where(eq(s.recipeIngredient.recipeId, recipeId));
    await addToShoppingList(
      db,
      scope,
      recipeId,
      parmazan!.ingredientId,
      "40 g",
    );
    await addManualItem(db, scope, "Banány");
    await addManualItem(db, scope, "  banány ");

    const rows = await listShopping(db, scope.householdId, "cs");
    expect(rows).toMatchObject([
      {
        name: "Parmazán",
        quantity: "40 g",
        source: "recipe",
        recipeTitle: "Kuřecí rizoto",
        bought: false,
      },
      { name: "Banány", source: "manual", recipeTitle: "", bought: false },
    ]);
  });

  it("ticks off, puts back, removes and clears", async () => {
    const a = await addManualItem(db, scope, "Banány");
    const b = await addManualItem(db, scope, "Chléb kváskový");
    const c = await addManualItem(db, scope, "Koriandr");

    await setBought(db, scope.householdId, b, true);
    let rows = await listShopping(db, scope.householdId, "cs");
    expect(rows.find((r) => r.id === b)?.bought).toBe(true);
    expect(names(await listOpen(db, scope.householdId, "cs"))).toEqual([
      "Banány",
      "Koriandr",
    ]);

    // Bought items disappear after a while.
    const later = new Date(Date.now() + 13 * 3600_000);
    expect(
      names(await listShopping(db, scope.householdId, "cs", later)),
    ).toEqual(["Banány", "Koriandr"]);

    await setBought(db, scope.householdId, b, false);
    await removeItem(db, scope.householdId, c);
    rows = await listShopping(db, scope.householdId, "cs");
    expect(rows.map((r) => [r.name, r.bought])).toEqual([
      ["Banány", false],
      ["Chléb kváskový", false],
    ]);

    await setBought(db, scope.householdId, a, true);
    await clearBought(db, scope.householdId);
    expect(names(await listShopping(db, scope.householdId, "cs"))).toEqual([
      "Chléb kváskový",
    ]);
  });

  it("only changes the household's own items", async () => {
    const id = await addManualItem(db, scope, "Banány");
    const other = await seedOwner(db, {
      email: "other@example.com",
      name: "Other",
      household: "Other",
    });
    await setBought(db, other.householdId, id, true);
    await removeItem(db, other.householdId, id);
    expect((await listShopping(db, scope.householdId, "cs"))[0]?.bought).toBe(
      false,
    );
  });
});

describe("staple suggestions", () => {
  it("recognizes quantities that mean little is left", () => {
    expect(isLowQuantity("už jen trocha")).toBe(true);
    expect(isLowQuantity("skoro prázdná lahev")).toBe(true);
    expect(isLowQuantity("na dně")).toBe(true);
    expect(isLowQuantity("500 g")).toBe(false);
    expect(isLowQuantity("")).toBe(false);
  });

  it("suggests what ran out, runs low or is bought regularly", async () => {
    const [eggs] = await addItems(db, scope, [
      {
        name: "Vejce",
        quantity: "6 ks",
        location: "fridge",
        expiresOn: null,
        expirySource: null,
      },
      {
        name: "Olivový olej",
        quantity: "už jen trocha",
        location: "pantry",
        expiresOn: null,
        expirySource: null,
      },
    ]);
    await finishItem(db, scope, eggs!, "used_up");

    // Milk bought on three different days, none at home now.
    for (const days of [30, 20, 10]) {
      const [id] = await addItems(db, scope, [
        {
          name: "Mléko polotučné",
          quantity: "1 l",
          location: "fridge",
          expiresOn: null,
          expirySource: null,
        },
      ]);
      await db
        .update(s.inventoryItem)
        .set({
          createdAt: new Date(Date.now() - days * 86_400_000),
          status: "used_up",
        })
        .where(eq(s.inventoryItem.id, id!));
    }
    // Already on the list: not suggested twice.
    await addManualItem(db, scope, "Máslo");
    const [butter] = await addItems(db, scope, [
      {
        name: "Máslo",
        quantity: "zbytek",
        location: "fridge",
        expiresOn: null,
        expirySource: null,
      },
    ]);
    expect(butter).toBeDefined();

    expect(await suggestStaples(db, scope.householdId)).toBe(3);
    const rows = await listShopping(db, scope.householdId, "cs");
    expect(
      rows
        .filter((r) => r.source === "staple")
        .map((r) => [r.name, r.reason])
        .sort(),
    ).toEqual([
      ["Mléko polotučné", "regular"],
      ["Olivový olej", "running_low"],
      ["Vejce", "ran_out"],
    ]);

    // Nothing new the second time, and removed suggestions stay away.
    expect(await suggestStaples(db, scope.householdId)).toBe(0);
    const eggRow = rows.find((r) => r.name === "Vejce")!;
    await removeItem(db, scope.householdId, eggRow.id);
    expect(await suggestStaples(db, scope.householdId)).toBe(0);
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
        usage: { input_tokens: 1000, output_tokens: 500 },
        content: [{ type: "text", text: JSON.stringify(reply) }],
      } as unknown as BetaMessage;
    },
    verifyKey: async () => true,
  };
  return { t, sent };
}

describe("shopping scan", () => {
  it("numbers the list for the model", () => {
    expect(listPrompt([])).toBe("The shopping list is empty.");
    expect(
      listPrompt([
        { name: "Máslo", quantity: "" },
        { name: "Banány", quantity: "1 kg" },
      ]),
    ).toBe("Shopping list:\n1. Máslo\n2. Banány (1 kg)");
  });

  it("matches a receipt to the list and stocks the inventory", async () => {
    const butter = await addManualItem(db, scope, "Máslo");
    const tomatoes = await addManualItem(db, scope, "Cherry rajčata");
    const coriander = await addManualItem(db, scope, "Koriandr");
    const list = await listOpen(db, scope.householdId, "cs");

    const { t, sent } = transport([
      {
        shop: "Albert",
        items: [
          {
            name: "Máslo",
            receiptText: "MASLO 82% 250G",
            quantity: "250 g",
            location: "fridge",
            category: "dairy",
            shelfLifeDays: 30,
            listNumber: 1,
            uncertain: false,
          },
          {
            name: "Cherry rajčata",
            receiptText: "RAJC.CHERRY 250G",
            quantity: "250 g",
            location: "fridge",
            category: "produce",
            shelfLifeDays: 5,
            listNumber: 2,
            uncertain: false,
          },
          {
            name: "Bílý jogurt",
            receiptText: "JOG.BILY 3% 150G",
            quantity: "2 ks",
            location: "fridge",
            category: "dairy",
            shelfLifeDays: 10,
            listNumber: null,
            uncertain: false,
          },
          {
            // A second match for the same entry counts as new.
            name: "Máslo",
            receiptText: "MASLO 82% 250G",
            quantity: "250 g",
            location: "fridge",
            category: "dairy",
            shelfLifeDays: 30,
            listNumber: 1,
            uncertain: false,
          },
        ],
      },
    ]);
    const deps: AiDeps = { db, transport: t, encryptionKey, usdToEur: 1 };
    await saveApiKey(db, scope.householdId, "sk-ant-api03-shop-0000-aaaa", {
      transport: t,
      encryptionKey,
    });
    const storage = localStorage(root);
    const upload = await createUpload(db, storage, {
      householdId: scope.householdId,
      userId: scope.userId,
      kind: "receipt",
      mimeType: "image/jpeg",
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]),
    });

    const result = await scanPurchase(
      deps,
      storage,
      scope,
      [upload.id],
      list,
      "2026-12-09",
    );
    const text = JSON.stringify(sent[0]!.messages);
    expect(text).toContain("1. Máslo\\n2. Cherry rajčata\\n3. Koriandr");
    expect(result).toMatchObject({
      mode: "ai",
      shop: "Albert",
      matched: [
        { name: "Máslo", listItemId: butter, expiresOn: "2027-01-08" },
        { name: "Cherry rajčata", listItemId: tomatoes },
      ],
      added: [{ name: "Bílý jogurt" }, { name: "Máslo" }],
    });
    if (result.mode !== "ai") throw new Error("unreachable");

    const fields = (i: (typeof result.matched)[number]) => ({
      quantity: i.quantity,
      location: i.location,
      expiresOn: i.expiresOn,
      expirySource: "ai" as const,
    });
    await confirmPurchase(db, scope, {
      // The tomatoes were not bought after all.
      bought: [{ listItemId: butter, ...fields(result.matched[0]!) }],
      added: [
        {
          name: "Bílý jogurt",
          ...fields(result.added[0]! as (typeof result.matched)[number]),
          location: "fridge",
        },
      ],
      tickedOnly: [coriander],
    });

    const open = await listOpen(db, scope.householdId, "cs");
    expect(names(open)).toEqual(["Cherry rajčata"]);
    const bought = await db
      .select({ id: s.shoppingItem.id })
      .from(s.shoppingItem)
      .where(
        and(
          eq(s.shoppingItem.householdId, scope.householdId),
          eq(s.shoppingItem.status, "bought"),
        ),
      );
    expect(bought.map((b) => b.id).sort()).toEqual([butter, coriander].sort());

    const stock = await listActiveItems(db, scope.householdId, "cs");
    expect(stock.map((i) => [i.name, i.quantity, i.expiresOn])).toEqual([
      ["Bílý jogurt", "2 ks", "2026-12-19"],
      ["Máslo", "250 g", "2027-01-08"],
    ]);
  });

  it("reports a missing key without calling the model", async () => {
    const storage = localStorage(root);
    const upload = await createUpload(db, storage, {
      householdId: scope.householdId,
      userId: scope.userId,
      kind: "receipt",
      mimeType: "image/jpeg",
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
    });
    const { t, sent } = transport([]);
    const result = await scanPurchase(
      { db, transport: t, encryptionKey, usdToEur: 1 },
      storage,
      scope,
      [upload.id],
      [],
      "2026-12-09",
    );
    expect(result).toEqual({ mode: "local", reason: "no_key" });
    expect(sent).toHaveLength(0);
  });
});
