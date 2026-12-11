import { randomBytes } from "node:crypto";
import type { BetaMessage } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { eq, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  addItems,
  findInventoryMatches,
  finishItem,
  listActiveItems,
  updateItem,
  recordUsedSome,
  undoAddedItems,
} from "@/features/inventory/server/items";
import { draftItemsFromText } from "@/features/inventory/server/parse";
import type { AiDeps } from "@/lib/ai/run";
import { saveApiKey } from "@/lib/ai/settings";
import type { ClaudeTransport } from "@/lib/ai/transport";
import { seedOwner } from "@/lib/auth/seed-owner";
import * as s from "@/lib/db/schema";
import { connectTestDb } from "./test-db";

const { db, pool } = connectTestDb();
afterAll(async () => {
  await pool.end();
});

let scope: { householdId: string; userId: string; lang: string };

beforeEach(async () => {
  await db.delete(s.organization);
  await db.delete(s.user);
  await db.delete(s.ingredient);
  await db
    .delete(s.translations)
    .where(like(s.translations.key, "ingredient.%"));
  const owner = await seedOwner(db, {
    email: "inv@example.com",
    name: "Inv",
    household: "Inventory test",
  });
  scope = { ...owner, lang: "cs" };
});

const milk = {
  name: "Mléko polotučné",
  quantity: "asi 1 l",
  location: "fridge" as const,
  expiresOn: "2026-12-15",
  expirySource: "ai" as const,
};

describe("inventory items", () => {
  it("adds items to the shared catalog and lists them by expiry", async () => {
    await addItems(db, scope, [
      milk,
      {
        name: "Kuřecí prsa",
        quantity: "cca 500 g",
        location: "fridge",
        expiresOn: "2026-12-09",
        expirySource: "ai",
      },
      {
        name: "Basmati rýže",
        quantity: "",
        location: "pantry",
        expiresOn: null,
        expirySource: null,
      },
    ]);
    // Same name again reuses the catalog entry (case-insensitive).
    await addItems(db, scope, [{ ...milk, name: "mléko polotučné" }]);

    const rows = await listActiveItems(db, scope.householdId, "cs");
    expect(rows.map((r) => r.name)).toEqual([
      "Kuřecí prsa",
      "Mléko polotučné",
      "Mléko polotučné",
      "Basmati rýže",
    ]);
    expect(rows[1]!.ingredientId).toBe(rows[2]!.ingredientId);
    expect(await db.select().from(s.ingredient)).toHaveLength(3);
    const events = await db.select().from(s.inventoryEvent);
    expect(events.map((e) => e.kind)).toEqual(Array(4).fill("added"));
  });

  it("handles used some, used up, thrown away and edits", async () => {
    const [a, b, c] = await addItems(db, scope, [milk, milk, milk]);
    await recordUsedSome(db, scope, a!, "půlka");
    await finishItem(db, scope, b!, "used_up");
    await finishItem(db, scope, c!, "thrown_away");
    await updateItem(db, scope, a!, {
      location: "freezer",
      expiresOn: "2027-01-10",
      name: "Mléko plnotučné",
    });

    const rows = await listActiveItems(db, scope.householdId, "cs");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      name: "Mléko plnotučné",
      quantity: "půlka",
      location: "freezer",
      expiresOn: "2027-01-10",
      expirySource: "user",
    });
    const kinds = (
      await db
        .select({ kind: s.inventoryEvent.kind })
        .from(s.inventoryEvent)
        .where(eq(s.inventoryEvent.inventoryItemId, a!))
    ).map((e) => e.kind);
    expect(kinds.sort()).toEqual(["added", "edited", "used_some"]);
    await expect(finishItem(db, scope, b!, "used_up")).rejects.toThrow();
  });

  it("never touches another household's items", async () => {
    const [id] = await addItems(db, scope, [milk]);
    const other = await seedOwner(db, {
      email: "other@example.com",
      name: "Other",
      household: "Other",
    });
    await expect(
      finishItem(db, { ...other, lang: "cs" }, id!, "thrown_away"),
    ).rejects.toThrow();
    expect(await listActiveItems(db, other.householdId, "cs")).toEqual([]);
  });
});

describe("scan rounds", () => {
  it("finds items that are already at home, preferring the same place", async () => {
    const [frozen, fridge] = await addItems(db, scope, [
      { ...milk, location: "freezer" },
      milk,
    ]);
    const matches = await findInventoryMatches(db, scope.householdId, "cs", [
      { name: "mléko polotučné", location: "fridge" },
      { name: "Máslo", location: "fridge" },
      { name: "Mléko polotučné", location: "pantry" },
    ]);
    expect(matches[0]).toEqual({
      id: fridge,
      name: "Mléko polotučné",
      quantity: "asi 1 l",
      location: "fridge",
    });
    expect(matches[1]).toBeNull();
    expect([frozen, fridge]).toContain(matches[2]!.id);

    const other = await seedOwner(db, {
      email: "other@example.com",
      name: "Other",
      household: "Other",
    });
    expect(
      await findInventoryMatches(db, other.householdId, "cs", [
        { name: "Mléko polotučné", location: "fridge" },
      ]),
    ).toEqual([null]);
  });

  it("takes back a round: removes fresh items, restores quantities", async () => {
    const [home, used] = await addItems(db, scope, [milk, milk]);
    await updateItem(db, scope, home!, { quantity: "asi 2 l" });
    const [fresh, changed] = await addItems(db, scope, [
      { ...milk, name: "Máslo", quantity: "250 g" },
      { ...milk, name: "Vejce", quantity: "6 ks" },
    ]);
    // Changed after the round: no longer the round's to take back.
    await recordUsedSome(db, scope, changed!, "4 ks");
    await finishItem(db, scope, used!, "used_up");

    await undoAddedItems(
      db,
      scope,
      [fresh!, changed!],
      [
        { id: home!, quantity: "asi 1 l" },
        { id: used!, quantity: "asi 1 l" },
      ],
    );
    const rows = await listActiveItems(db, scope.householdId, "cs");
    expect(rows.map((r) => [r.name, r.quantity]).sort()).toEqual([
      ["Mléko polotučné", "asi 1 l"],
      ["Vejce", "4 ks"],
    ]);
  });

  it("never takes back another household's items", async () => {
    const [id] = await addItems(db, scope, [milk]);
    const other = await seedOwner(db, {
      email: "other@example.com",
      name: "Other",
      household: "Other",
    });
    await undoAddedItems(db, { ...other, lang: "cs" }, [id!], []);
    expect(await listActiveItems(db, scope.householdId, "cs")).toHaveLength(1);
  });
});

describe("drafting items from a note", () => {
  const encryptionKey = randomBytes(32);

  function deps(reply?: unknown): AiDeps {
    const transport: ClaudeTransport = {
      async send(_key, request) {
        if (!reply) throw new Error("unexpected call");
        return {
          id: "msg",
          type: "message",
          role: "assistant",
          model: request.model,
          stop_reason: "end_turn",
          usage: { input_tokens: 500, output_tokens: 200 },
          content: [{ type: "text", text: JSON.stringify(reply) }],
        } as unknown as BetaMessage;
      },
      verifyKey: async () => true,
    };
    return { db, transport, encryptionKey, usdToEur: 1 };
  }

  it("splits the note without AI when there is no key", async () => {
    await addItems(db, scope, [{ ...milk, location: "fridge" }]);
    await db
      .update(s.ingredient)
      .set({ shelfLifeDays: 7, defaultLocation: "fridge" });

    const result = await draftItemsFromText(
      deps(),
      scope,
      "mléko polotučné, chleba\nrýže",
      "2026-12-08",
    );
    expect(result.mode).toBe("local");
    expect(result.reason).toBe("no_key");
    expect(result.items.map((i) => i.name)).toEqual([
      "Mléko polotučné",
      "Chleba",
      "Rýže",
    ]);
    // Known catalog item gets its shelf life.
    expect(result.items[0]!.expiresOn).toBe("2026-12-15");
    expect(result.items[1]!.expiresOn).toBeNull();
  });

  it("uses the text model and turns shelf life into a date", async () => {
    const d = deps({
      items: [
        {
          name: "Vejce",
          quantity: "6 ks",
          location: "fridge",
          category: "dairy",
          shelfLifeDays: 14,
          uncertain: false,
        },
        {
          name: "Sůl",
          quantity: "",
          location: "pantry",
          category: "spices",
          shelfLifeDays: null,
          uncertain: false,
        },
      ],
    });
    await saveApiKey(db, scope.householdId, "sk-ant-api03-test-0000-abcd", {
      transport: d.transport,
      encryptionKey,
    });

    const result = await draftItemsFromText(
      d,
      scope,
      "6 vajec a sůl",
      "2026-12-08",
    );
    expect(result.mode).toBe("ai");
    expect(result.items).toEqual([
      expect.objectContaining({
        name: "Vejce",
        quantity: "6 ks",
        expiresOn: "2026-12-22",
        expirySource: "ai",
      }),
      expect.objectContaining({ name: "Sůl", expiresOn: null }),
    ]);
    const [usage] = await db.select().from(s.aiUsage);
    expect(usage).toMatchObject({
      useCase: "text_parsing",
      model: "claude-haiku-5-5",
    });
  });
});
