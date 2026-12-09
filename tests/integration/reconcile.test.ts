import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { BetaMessage } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { addItems } from "@/features/inventory/server/items";
import { reconcilePhotos } from "@/features/inventory/server/reconcile";
import type { AiDeps } from "@/lib/ai/run";
import { saveApiKey } from "@/lib/ai/settings";
import type { ClaudeRequest, ClaudeTransport } from "@/lib/ai/transport";
import { seedOwner } from "@/lib/auth/seed-owner";
import * as s from "@/lib/db/schema";
import { localStorage } from "@/lib/storage";
import { createUpload } from "@/lib/storage/uploads";
import { connectTestDb } from "./test-db";

const { db, pool } = connectTestDb();
let root: string;
afterAll(async () => {
  await pool.end();
  await rm(root, { recursive: true, force: true });
});

let householdId: string;
let userId: string;
const encryptionKey = randomBytes(32);

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "ladlewise-reconcile-"));
  await db.delete(s.organization);
  await db.delete(s.user);
  ({ householdId, userId } = await seedOwner(db, {
    email: "check@example.com",
    name: "Check",
    household: "Check test",
  }));
});

function transport(reply: object) {
  const sent: ClaudeRequest[] = [];
  const t: ClaudeTransport = {
    async send(_key, request) {
      sent.push(request);
      return {
        id: "msg",
        type: "message",
        role: "assistant",
        model: request.model,
        stop_reason: "end_turn",
        usage: { input_tokens: 2000, output_tokens: 200 },
        content: [{ type: "text", text: JSON.stringify(reply) }],
      } as unknown as BetaMessage;
    },
    verifyKey: async () => true,
  };
  return { t, sent };
}

describe("photo reconcile", () => {
  it("proposes used-up, changed and new items for one place", async () => {
    const scope = { householdId, userId, lang: "cs" };
    await addItems(db, scope, [
      {
        name: "Mléko",
        quantity: "1 l",
        location: "fridge",
        expiresOn: null,
        expirySource: null,
      },
      {
        name: "Vejce",
        quantity: "10 ks",
        location: "fridge",
        expiresOn: null,
        expirySource: null,
      },
      {
        name: "Jogurt",
        quantity: "2 ks",
        location: "fridge",
        expiresOn: null,
        expirySource: null,
      },
      {
        name: "Rýže",
        quantity: "1 kg",
        location: "pantry",
        expiresOn: null,
        expirySource: null,
      },
    ]);
    const { t, sent } = transport({
      known: [
        { n: 1, seen: "unsure", quantity: "" },
        { n: 2, seen: "no", quantity: "" },
        { n: 3, seen: "yes", quantity: "4 ks" },
        { n: 9, seen: "no", quantity: "" },
      ],
      newItems: [
        {
          name: "Máslo",
          quantity: "250 g",
          location: "fridge",
          category: "dairy",
          shelfLifeDays: 30,
          uncertain: false,
        },
        {
          name: "vejce",
          quantity: "",
          location: "fridge",
          category: "dairy",
          shelfLifeDays: 20,
          uncertain: false,
        },
      ],
    });
    await saveApiKey(db, householdId, "sk-ant-api03-check-0000-abcd", {
      transport: t,
      encryptionKey,
    });
    const photo = await createUpload(db, localStorage(root), {
      householdId,
      userId,
      kind: "fridge",
      mimeType: "image/jpeg",
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]),
    });
    const deps: AiDeps = { db, transport: t, encryptionKey, usdToEur: 1 };

    const result = await reconcilePhotos(
      deps,
      localStorage(root),
      scope,
      [photo.id],
      "fridge",
      "2026-12-09",
    );

    const prompt = (
      sent[0]!.messages[0]!.content as { type: string; text?: string }[]
    ).at(-1)!.text!;
    expect(prompt).toContain("Storage place: fridge");
    expect(prompt).toContain(
      "1. Jogurt · 2 ks\n2. Mléko · 1 l\n3. Vejce · 10 ks",
    );
    expect(prompt).not.toContain("Rýže");
    expect(result.mode).toBe("ai");
    expect(result.gone.map((g) => g.name)).toEqual(["Mléko"]);
    expect(result.changed).toMatchObject([
      { name: "Vejce", from: "10 ks", to: "4 ks" },
    ]);
    // Items already on the list are not proposed again.
    expect(result.added).toMatchObject([
      {
        name: "Máslo",
        quantity: "250 g",
        expiresOn: "2027-01-08",
        expirySource: "ai",
      },
    ]);
  });

  it("saves nothing and says why without a key", async () => {
    const { t } = transport({ known: [], newItems: [] });
    const photo = await createUpload(db, localStorage(root), {
      householdId,
      userId,
      kind: "fridge",
      mimeType: "image/jpeg",
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]),
    });
    const result = await reconcilePhotos(
      { db, transport: t, encryptionKey, usdToEur: 1 },
      localStorage(root),
      { householdId, userId, lang: "cs" },
      [photo.id],
      "fridge",
      "2026-12-09",
    );
    expect(result).toEqual({
      mode: "local",
      reason: "no_key",
      gone: [],
      changed: [],
      added: [],
    });
  });
});
