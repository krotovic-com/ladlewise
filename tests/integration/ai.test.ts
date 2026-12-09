import { randomBytes } from "node:crypto";
import type {
  BetaMessage,
  BetaMessageParam,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { AiError } from "@/lib/ai/errors";
import { runStructured, type AiDeps } from "@/lib/ai/run";
import {
  getAiSettingsView,
  loadApiKey,
  removeApiKey,
  saveApiKey,
  setModel,
  setMonthlyCap,
} from "@/lib/ai/settings";
import type { ClaudeRequest, ClaudeTransport } from "@/lib/ai/transport";
import { monthSpendEur, monthUsageByUseCase } from "@/lib/ai/usage";
import { seedOwner } from "@/lib/auth/seed-owner";
import * as s from "@/lib/db/schema";
import { connectTestDb } from "./test-db";

const { db, pool } = connectTestDb();
afterAll(async () => {
  await pool.end();
});

const KEY = "sk-ant-api03-test-key-0000-3f9a";
const encryptionKey = randomBytes(32);

/** A transport that answers with the next scripted message. */
function scripted(replies: Partial<BetaMessage>[]) {
  const sent: { apiKey: string; request: ClaudeRequest }[] = [];
  const transport: ClaudeTransport = {
    async send(apiKey, request) {
      sent.push({ apiKey, request });
      const reply = replies.shift();
      if (!reply) throw new Error("No scripted reply left");
      return {
        id: "msg",
        type: "message",
        role: "assistant",
        model: request.model,
        stop_reason: "end_turn",
        usage: { input_tokens: 1_000_000, output_tokens: 0 },
        content: [],
        ...reply,
      } as BetaMessage;
    },
    verifyKey: async (key) => !key.includes("invalid"),
  };
  return { transport, sent };
}

const text = (value: unknown) =>
  [{ type: "text", text: JSON.stringify(value) }] as BetaMessage["content"];

const schema = z.object({ items: z.array(z.string()) });
const messages: BetaMessageParam[] = [{ role: "user", content: "List milk" }];

let householdId: string;
let userId: string;

beforeEach(async () => {
  await db.delete(s.organization);
  await db.delete(s.user);
  ({ householdId, userId } = await seedOwner(db, {
    email: "ai@example.com",
    name: "AI",
    household: "AI test",
  }));
});

function deps(transport: ClaudeTransport): AiDeps {
  return { db, transport, encryptionKey, usdToEur: 1 };
}

describe("AI settings", () => {
  it("shows defaults before anything is saved", async () => {
    const view = await getAiSettingsView(db, householdId);
    expect(view).toMatchObject({
      hasKey: false,
      keyHint: null,
      monthlyCapEur: 10,
      models: { vision: "claude-sonnet-5-5", text: "claude-haiku-5-5" },
    });
  });

  it("stores a verified key encrypted and shows only its last 4", async () => {
    const { transport } = scripted([]);
    expect(
      await saveApiKey(db, householdId, ` ${KEY} `, {
        transport,
        encryptionKey,
      }),
    ).toEqual({ ok: true });

    const [row] = await db
      .select()
      .from(s.aiSettings)
      .where(eq(s.aiSettings.householdId, householdId));
    expect(row!.encryptedApiKey).not.toContain(KEY);
    expect(await loadApiKey(db, householdId, encryptionKey)).toBe(KEY);

    const view = await getAiSettingsView(db, householdId);
    expect(view.hasKey).toBe(true);
    expect(view.keyHint).toBe("3f9a");
    expect(view.verifiedAt).toBeInstanceOf(Date);
    expect(JSON.stringify(view)).not.toContain("test-key");

    await removeApiKey(db, householdId);
    expect((await getAiSettingsView(db, householdId)).hasKey).toBe(false);
  });

  it("refuses a key that Anthropic rejects", async () => {
    const { transport } = scripted([]);
    expect(
      await saveApiKey(db, householdId, "sk-ant-invalid-key-0000000", {
        transport,
        encryptionKey,
      }),
    ).toEqual({ ok: false, reason: "invalid" });
    expect((await getAiSettingsView(db, householdId)).hasKey).toBe(false);
  });

  it("saves model choices and keeps the cap in steps and range", async () => {
    await setModel(db, householdId, "recipes", "claude-opus-5-5");
    await expect(setModel(db, householdId, "text", "gpt-9")).rejects.toThrow();
    expect(await setMonthlyCap(db, householdId, 17)).toBe(15);
    expect(await setMonthlyCap(db, householdId, 0)).toBe(5);
    expect(await setMonthlyCap(db, householdId, 10_000)).toBe(200);

    const view = await getAiSettingsView(db, householdId);
    expect(view.models.recipes).toBe("claude-opus-5-5");
    expect(view.models.vision).toBe("claude-sonnet-5-5");
    expect(view.monthlyCapEur).toBe(200);
  });
});

describe("runStructured", () => {
  async function withKey() {
    const { transport } = scripted([]);
    await saveApiKey(db, householdId, KEY, { transport, encryptionKey });
  }

  it("needs a key", async () => {
    const { transport } = scripted([]);
    await expect(
      runStructured(deps(transport), {
        householdId,
        userId,
        useCase: "text_parsing",
        system: "Parse.",
        messages,
        schema,
      }),
    ).rejects.toMatchObject({ code: "no_key" });
  });

  it("calls the slot's model, parses the answer and records the cost", async () => {
    await withKey();
    await setModel(db, householdId, "vision", "claude-opus-5-5");
    const { transport, sent } = scripted([
      { content: text({ items: ["mléko"] }) },
    ]);

    const result = await runStructured(deps(transport), {
      householdId,
      userId,
      useCase: "photo_items",
      system: "Read the photo.",
      messages,
      schema,
    });

    expect(result.data).toEqual({ items: ["mléko"] });
    expect(result.model).toBe("claude-opus-5-5");
    expect(result.costEur).toBeCloseTo(4);
    expect(sent[0]!.apiKey).toBe(KEY);
    expect(sent[0]!.request).toMatchObject({
      model: "claude-opus-5-5",
      cache_control: { type: "ephemeral" },
      fallbacks: "default",
      output_config: { format: { type: "json_schema" } },
    });

    expect(await monthSpendEur(db, householdId)).toBeCloseTo(4);
    expect(await monthUsageByUseCase(db, householdId)).toEqual([
      { useCase: "photo_items", calls: 1, costEur: 4 },
    ]);
  });

  it("bills the model that answered, even on a refusal", async () => {
    await withKey();
    const { transport } = scripted([
      { model: "claude-haiku-5-5", stop_reason: "refusal", content: [] },
    ]);
    const call = runStructured(deps(transport), {
      householdId,
      userId,
      useCase: "recipe_ideas",
      system: "Suggest.",
      messages,
      schema,
    });
    await expect(call).rejects.toBeInstanceOf(AiError);
    await expect(call).rejects.toMatchObject({ code: "refusal" });
    expect(await monthSpendEur(db, householdId)).toBeCloseTo(0.1);
  });

  it("reports cut-off and malformed answers", async () => {
    await withKey();
    const { transport } = scripted([
      { stop_reason: "max_tokens", content: text({ items: [] }) },
      { content: text({ wrong: true }) },
    ]);
    const call = () =>
      runStructured(deps(transport), {
        householdId,
        userId,
        useCase: "text_parsing",
        system: "Parse.",
        messages,
        schema,
      });
    await expect(call()).rejects.toMatchObject({ code: "max_tokens" });
    await expect(call()).rejects.toMatchObject({ code: "invalid_output" });
  });

  it("stops at the monthly cap", async () => {
    await withKey();
    await setMonthlyCap(db, householdId, 5);
    await db.insert(s.aiUsage).values({
      householdId,
      userId,
      useCase: "cook_chat",
      model: "claude-sonnet-5-5",
      costEur: 5,
    });
    const { transport, sent } = scripted([]);
    await expect(
      runStructured(deps(transport), {
        householdId,
        userId,
        useCase: "cook_chat",
        system: "Help.",
        messages,
        schema,
      }),
    ).rejects.toMatchObject({ code: "budget_exceeded" });
    expect(sent).toHaveLength(0);
  });

  it("counts only this month's spend", async () => {
    await db.insert(s.aiUsage).values({
      householdId,
      userId,
      useCase: "cook_chat",
      model: "claude-sonnet-5-5",
      costEur: 3,
      createdAt: new Date(Date.now() - 40 * 24 * 3600 * 1000),
    });
    expect(await monthSpendEur(db, householdId)).toBe(0);
  });
});
