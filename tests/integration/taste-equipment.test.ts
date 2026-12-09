import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { BetaMessage } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  describeEquipment,
  identifyEquipment,
  listEquipment,
  removeEquipment,
  updateEquipment,
} from "@/features/equipment/server/equipment";
import { ideasPrompt, stepsPrompt } from "@/features/recipes/server/generate";
import {
  cleanList,
  loadTasteProfile,
  saveTasteProfile,
} from "@/features/taste/server/taste";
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
const storage = () => localStorage(root);

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "ladlewise-equipment-"));
  await db.delete(s.organization);
  await db.delete(s.user);
  ({ householdId, userId } = await seedOwner(db, {
    email: "taste@example.com",
    name: "Taste",
    household: "Taste test",
  }));
});

describe("taste profile", () => {
  it("cleans lists and saves over the previous profile", async () => {
    expect(cleanList([" Koriandr ", "koriandr", "", "Olivy"])).toEqual([
      "Koriandr",
      "Olivy",
    ]);
    expect(await loadTasteProfile(db, userId)).toMatchObject({ servings: 2 });

    await saveTasteProfile(db, userId, {
      diets: ["vegetarian"],
      allergies: ["peanuts", " celer "],
      dislikes: ["Koriandr", "KORIANDR"],
      cuisines: ["italian"],
      servings: 4,
      skillLevel: "advanced",
    });
    await saveTasteProfile(db, userId, {
      ...(await loadTasteProfile(db, userId)),
      servings: 3,
    });
    expect(await loadTasteProfile(db, userId)).toEqual({
      diets: ["vegetarian"],
      allergies: ["peanuts", "celer"],
      dislikes: ["Koriandr"],
      cuisines: ["italian"],
      servings: 3,
      skillLevel: "advanced",
    });

    const prompt = await ideasPrompt(
      db,
      { householdId, userId, lang: "cs" },
      { time: 30, mood: null, stock: "have" },
      "2026-12-09",
    );
    expect(prompt).toContain("Suggest 4 recipes for 3 servings.");
    expect(prompt).toContain("Allergies (strict): peanuts, celer");
    expect(prompt).not.toContain("Kitchen appliances");
  });
});

describe("kitchen equipment", () => {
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
          usage: { input_tokens: 1500, output_tokens: 100 },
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
  const photo = () =>
    createUpload(db, storage(), {
      householdId,
      userId,
      kind: "equipment",
      mimeType: "image/jpeg",
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]),
    });
  const oven = {
    found: true,
    applianceType: "oven",
    label: "",
    brand: "Bosch",
    model: "HBA534BS0",
    features: ["Horkovzduch 3D", "Gril", "Pizza"],
    maxTempC: 275,
    notes: "",
  };

  it("identifies an appliance from a photo, then deletes the photo", async () => {
    const { t, sent } = transport(oven);
    await saveApiKey(db, householdId, "sk-ant-api03-equip-0000-abcd", {
      transport: t,
      encryptionKey,
    });
    const upload = await photo();
    const result = await identifyEquipment(
      deps(t),
      storage(),
      { householdId, userId },
      upload.id,
    );
    expect(result).toMatchObject({
      ok: true,
      item: {
        applianceType: "oven",
        brand: "Bosch",
        model: "HBA534BS0",
        maxTempC: 275,
        source: "ai",
      },
    });
    expect(sent[0]!.model).toBe("claude-sonnet-5-5");
    expect(await db.select().from(s.upload)).toEqual([]);

    const list = await listEquipment(db, householdId);
    expect(describeEquipment(list)).toBe(
      "- Oven (Bosch HBA534BS0): Horkovzduch 3D, Gril, Pizza, max 275 °C",
    );
    const steps = stepsPrompt(
      { title: "Pizza", servings: 2, ingredients: [] },
      describeEquipment(list),
    );
    expect(steps).toContain("Kitchen appliances at home");
    expect(steps).toContain("HBA534BS0");
  });

  it("reports a photo without an appliance and adds nothing", async () => {
    const { t } = transport({ ...oven, found: false });
    await saveApiKey(db, householdId, "sk-ant-api03-equip-0000-abcd", {
      transport: t,
      encryptionKey,
    });
    const upload = await photo();
    const result = await identifyEquipment(
      deps(t),
      storage(),
      { householdId, userId },
      upload.id,
    );
    expect(result).toEqual({ ok: false, reason: "not_found" });
    expect(await listEquipment(db, householdId)).toEqual([]);
    expect(await db.select().from(s.upload)).toEqual([]);
  });

  it("saves edits as the person's own and removes appliances", async () => {
    const { t } = transport(oven);
    await saveApiKey(db, householdId, "sk-ant-api03-equip-0000-abcd", {
      transport: t,
      encryptionKey,
    });
    const upload = await photo();
    const result = await identifyEquipment(
      deps(t),
      storage(),
      { householdId, userId },
      upload.id,
    );
    if (!result.ok) throw new Error("expected an appliance");

    await updateEquipment(db, householdId, result.item.id, {
      applianceType: "other",
      label: " Pekárna ",
      brand: "Sencor",
      model: "",
      features: ["Kvásek", " ", "kvásek"],
      maxTempC: null,
      notes: "",
    });
    const [edited] = await listEquipment(db, householdId);
    expect(edited).toMatchObject({
      applianceType: "other",
      label: "Pekárna",
      brand: "Sencor",
      model: "",
      features: ["Kvásek", "kvásek"],
      maxTempC: null,
      source: "user",
    });

    const other = await seedOwner(db, {
      email: "other@example.com",
      name: "Other",
      household: "Other",
    });
    await removeEquipment(db, other.householdId, edited!.id);
    expect(await listEquipment(db, householdId)).toHaveLength(1);
    await removeEquipment(db, householdId, edited!.id);
    expect(await listEquipment(db, householdId)).toEqual([]);
  });
});
