import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import type { BetaMessage } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { draftItemsFromPhotos } from "@/features/inventory/server/photos";
import type { AiDeps } from "@/lib/ai/run";
import { saveApiKey } from "@/lib/ai/settings";
import type { ClaudeRequest, ClaudeTransport } from "@/lib/ai/transport";
import { seedOwner } from "@/lib/auth/seed-owner";
import * as s from "@/lib/db/schema";
import { localStorage } from "@/lib/storage";
import {
  createUpload,
  deleteExpiredUploads,
  discardUploads,
  readUploads,
  settleUploads,
} from "@/lib/storage/uploads";
import { connectTestDb } from "./test-db";

const { db, pool } = connectTestDb();
let root: string;
afterAll(async () => {
  await pool.end();
  await rm(root, { recursive: true, force: true });
});

const storage = () => localStorage(root);
const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
let householdId: string;
let userId: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "ladlewise-uploads-"));
  await db.delete(s.organization);
  await db.delete(s.user);
  ({ householdId, userId } = await seedOwner(db, {
    email: "up@example.com",
    name: "Up",
    household: "Upload test",
  }));
});

async function files() {
  const dir = path.join(root, householdId);
  return readdir(dir).catch(() => [] as string[]);
}

function photo(kind: "fridge" | "receipt", now?: Date) {
  return createUpload(
    db,
    storage(),
    { householdId, userId, kind, mimeType: "image/jpeg", bytes },
    now,
  );
}

describe("uploads", () => {
  it("stores the file and reads it back for its household only", async () => {
    const row = await photo("fridge");
    expect(row.path).toMatch(new RegExp(`^${householdId}/.+\\.jpg$`));
    const [read] = await readUploads(db, storage(), householdId, [row.id]);
    expect(new Uint8Array(read!.bytes)).toEqual(bytes);

    const other = await seedOwner(db, {
      email: "other@example.com",
      name: "Other",
      household: "Other",
    });
    await expect(
      readUploads(db, storage(), other.householdId, [row.id]),
    ).rejects.toThrow("Upload not found.");
  });

  it("deletes fridge photos on confirm and keeps receipts for 30 days", async () => {
    const now = new Date("2026-12-09T10:00:00Z");
    const fridge = await photo("fridge", now);
    const receipt = await photo("receipt", now);
    expect(await files()).toHaveLength(2);

    await settleUploads(
      db,
      storage(),
      householdId,
      [fridge.id, receipt.id],
      now,
    );
    expect(await files()).toHaveLength(1);
    const rows = await db.select().from(s.upload);
    expect(rows.map((r) => r.id)).toEqual([receipt.id]);
    expect(rows[0]!.deleteAfter?.toISOString()).toBe(
      "2027-01-08T10:00:00.000Z",
    );

    expect(
      await deleteExpiredUploads(
        db,
        storage(),
        new Date("2027-01-08T09:59:00Z"),
      ),
    ).toBe(0);
    expect(
      await deleteExpiredUploads(
        db,
        storage(),
        new Date("2027-01-08T10:00:00Z"),
      ),
    ).toBe(1);
    expect(await files()).toHaveLength(0);
  });

  it("removes unconfirmed photos after a day, or at once when discarded", async () => {
    const now = new Date("2026-12-09T10:00:00Z");
    const a = await photo("fridge", now);
    await photo("receipt", now);
    await discardUploads(db, storage(), householdId, [a.id]);
    expect(await files()).toHaveLength(1);
    expect(
      await deleteExpiredUploads(
        db,
        storage(),
        new Date("2026-12-10T10:00:00Z"),
      ),
    ).toBe(1);
    expect(await db.select().from(s.upload)).toHaveLength(0);
  });

  it("refuses paths outside the storage root", async () => {
    await expect(storage().read("../secret")).rejects.toThrow(
      "Path escapes the storage root",
    );
  });
});

describe("photo recognition", () => {
  const encryptionKey = randomBytes(32);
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
          usage: { input_tokens: 2000, output_tokens: 100 },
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

  it("sends the photos to the vision model and dates the items", async () => {
    const { t, sent } = transport({
      items: [
        {
          name: "Máslo",
          quantity: "250 g",
          location: "fridge",
          category: "dairy",
          shelfLifeDays: 30,
          uncertain: false,
        },
      ],
    });
    await saveApiKey(db, householdId, "sk-ant-api03-photo-0000-abcd", {
      transport: t,
      encryptionKey,
    });
    const row = await photo("receipt");
    const result = await draftItemsFromPhotos(
      deps(t),
      storage(),
      { householdId, userId },
      [row.id],
      "receipt",
      "2026-12-09",
    );
    expect(result).toMatchObject({
      mode: "ai",
      items: [{ name: "Máslo", expiresOn: "2027-01-08", expirySource: "ai" }],
    });
    expect(sent[0]!.model).toBe("claude-sonnet-5-5");
    expect(String(sent[0]!.system)).toContain("receipt");
    const content = sent[0]!.messages[0]!.content as { type: string }[];
    expect(content.map((c) => c.type)).toEqual(["image", "text"]);
    const usage = await db
      .select()
      .from(s.aiUsage)
      .where(eq(s.aiUsage.householdId, householdId));
    expect(usage.map((u) => u.useCase)).toEqual(["photo_items"]);
  });

  it("returns no items without a key", async () => {
    const { t, sent } = transport({ items: [] });
    const row = await photo("fridge");
    const result = await draftItemsFromPhotos(
      deps(t),
      storage(),
      { householdId, userId },
      [row.id],
      "fridge",
      "2026-12-09",
    );
    expect(result).toEqual({ items: [], mode: "local", reason: "no_key" });
    expect(sent).toHaveLength(0);
  });
});
