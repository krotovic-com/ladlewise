import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { AiError } from "@/lib/ai/errors";
import { runStructured, type AiDeps } from "@/lib/ai/run";
import type { Database } from "@/lib/db";
import type { EquipmentCapabilities } from "@/lib/db/json-types";
import { equipment } from "@/lib/db/schema";
import type { FileStorage } from "@/lib/storage";
import { readUploads, settleUploads } from "@/lib/storage/uploads";

import {
  APPLIANCE_TYPES,
  type ApplianceType,
  type EquipmentInput,
  type EquipmentView,
} from "../types";

export {
  APPLIANCE_TYPES,
  type ApplianceType,
  type EquipmentInput,
  type EquipmentView,
};

export const EQUIPMENT_SYSTEM_PROMPT = `You look at a photo of a kitchen appliance, or of its rating plate, in a Czech household and identify it for a cooking app. The app later uses it to give model-specific instructions (oven mode, temperature, power level, timing).

- applianceType is the best fit from the list; use "other" only when none fits, and then put a short Czech name in label ("Pekárna", "Sous-vide").
- brand and model: read them from the appliance or its plate. Give the exact model code when you can read it ("HBA534BS0"). Use null when you cannot tell; never guess a code.
- features are the things that matter when cooking, as short Czech chips with a capital first letter: oven modes ("Horkovzduch 3D", "Gril", "Pizza", "Pára"), hob type and zones ("Indukce", "4 zóny", "PowerBoost"), programmes, capacity ("4,1 l"). At most 8. Use what you know about the model when you recognize it, not only what is visible.
- maxTempC is the highest temperature it reaches, when that applies and you know it; otherwise null.
- notes: one short Czech sentence with anything useful for cooking with it (e.g. "Indukce: hrnce musí mít magnetické dno."), or "".
- Set found to false when the photo shows no kitchen appliance.`;

export const equipmentDraftSchema = z.object({
  found: z.boolean(),
  applianceType: z.enum(APPLIANCE_TYPES),
  label: z.string(),
  brand: z.string().nullable(),
  model: z.string().nullable(),
  features: z.array(z.string()),
  maxTempC: z.number().nullable(),
  notes: z.string(),
});

type Scope = { householdId: string; userId: string | null };

const clean = (value: string | null | undefined, max = 80) =>
  (value ?? "").trim().slice(0, max);

function toView(row: typeof equipment.$inferSelect): EquipmentView {
  const caps = row.capabilities ?? {};
  const type = APPLIANCE_TYPES.includes(row.applianceType as ApplianceType)
    ? (row.applianceType as ApplianceType)
    : "other";
  return {
    id: row.id,
    applianceType: type,
    label: typeof caps.label === "string" ? caps.label : "",
    brand: row.brand ?? "",
    model: row.model ?? "",
    features: caps.features ?? [],
    maxTempC: caps.maxTempC ?? null,
    notes: caps.notes ?? "",
    source: row.source,
  };
}

function toRow(input: EquipmentInput) {
  const features = [
    ...new Set(input.features.map((f) => clean(f, 40)).filter(Boolean)),
  ].slice(0, 12);
  const capabilities: EquipmentCapabilities = { features };
  const label = clean(input.label, 40);
  if (input.applianceType === "other" && label) capabilities.label = label;
  if (input.maxTempC != null && input.maxTempC > 0 && input.maxTempC < 1000) {
    capabilities.maxTempC = Math.round(input.maxTempC);
  }
  const notes = clean(input.notes, 300);
  if (notes) capabilities.notes = notes;
  return {
    applianceType: input.applianceType,
    brand: clean(input.brand) || null,
    model: clean(input.model) || null,
    capabilities,
  };
}

export async function listEquipment(
  db: Database,
  householdId: string,
): Promise<EquipmentView[]> {
  const rows = await db
    .select()
    .from(equipment)
    .where(eq(equipment.householdId, householdId))
    .orderBy(asc(equipment.createdAt), asc(equipment.id));
  return rows.map(toView);
}

export async function addEquipment(
  db: Database,
  householdId: string,
  input: EquipmentInput,
  source: "ai" | "user",
): Promise<EquipmentView> {
  const [row] = await db
    .insert(equipment)
    .values({ householdId, source, ...toRow(input) })
    .returning();
  return toView(row!);
}

/** Saves the person's edits; the entry no longer counts as AI-recognized. */
export async function updateEquipment(
  db: Database,
  householdId: string,
  id: string,
  input: EquipmentInput,
): Promise<void> {
  await db
    .update(equipment)
    .set({ ...toRow(input), source: "user" })
    .where(and(eq(equipment.id, id), eq(equipment.householdId, householdId)));
}

export async function removeEquipment(
  db: Database,
  householdId: string,
  id: string,
): Promise<void> {
  await db
    .delete(equipment)
    .where(and(eq(equipment.id, id), eq(equipment.householdId, householdId)));
}

export type IdentifyResult =
  | { ok: true; item: EquipmentView }
  | {
      ok: false;
      reason: "no_key" | "budget_exceeded" | "failed" | "not_found";
    };

/**
 * Identifies the appliance on one photo with the "vision" model and adds it.
 * The photo is deleted either way once it has been read.
 */
export async function identifyEquipment(
  deps: AiDeps,
  storage: FileStorage,
  scope: Scope,
  uploadId: string,
): Promise<IdentifyResult> {
  const { db } = deps;
  const photos = await readUploads(db, storage, scope.householdId, [uploadId]);
  if (photos.length === 0) return { ok: false, reason: "failed" };
  try {
    const { data } = await runStructured(deps, {
      householdId: scope.householdId,
      userId: scope.userId,
      useCase: "equipment_photo",
      system: EQUIPMENT_SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            ...photos.map((u) => ({
              type: "image" as const,
              source: {
                type: "base64" as const,
                media_type: u.mimeType as
                  "image/jpeg" | "image/png" | "image/webp",
                data: u.bytes.toString("base64"),
              },
            })),
            { type: "text", text: "Identify this appliance." },
          ],
        },
      ],
      schema: equipmentDraftSchema,
      maxTokens: 1024,
    });
    if (!data.found) return { ok: false, reason: "not_found" };
    const item = await addEquipment(
      db,
      scope.householdId,
      {
        applianceType: data.applianceType,
        label: data.label,
        brand: data.brand ?? "",
        model: data.model ?? "",
        features: data.features.slice(0, 8),
        maxTempC: data.maxTempC,
        notes: data.notes,
      },
      "ai",
    );
    return { ok: true, item };
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    const reason =
      error.code === "no_key" || error.code === "budget_exceeded"
        ? error.code
        : "failed";
    if (reason === "failed") console.error("Equipment photo failed", error);
    return { ok: false, reason };
  } finally {
    await settleUploads(db, storage, scope.householdId, [uploadId]);
  }
}

/** Heads the household's appliance list in user messages. */
export const APPLIANCES_HEADING =
  "Kitchen appliances at home (use them where they help, and give the exact mode, temperature or power level for these models):";

const TYPE_NAMES: Record<ApplianceType, string> = {
  oven: "Oven",
  hob: "Hob",
  microwave: "Microwave",
  air_fryer: "Air fryer",
  steam_oven: "Steam oven",
  multicooker: "Multicooker",
  slow_cooker: "Slow cooker",
  blender: "Blender",
  food_processor: "Food processor",
  stand_mixer: "Stand mixer",
  grill: "Grill",
  other: "Appliance",
};

/**
 * The household's appliances for prompts, one per line, or "" when there
 * are none (prompts then stay exactly as before).
 */
export function describeEquipment(items: EquipmentView[]): string {
  return items
    .map((item) => {
      const name =
        item.applianceType === "other" && item.label
          ? item.label
          : TYPE_NAMES[item.applianceType];
      const model = [item.brand, item.model].filter(Boolean).join(" ");
      const details = [
        ...item.features,
        item.maxTempC ? `max ${item.maxTempC} °C` : "",
        item.notes,
      ].filter(Boolean);
      return `- ${name}${model ? ` (${model})` : ""}${
        details.length ? `: ${details.join(", ")}` : ""
      }`;
    })
    .join("\n");
}

export async function equipmentForPrompt(
  db: Database,
  householdId: string,
): Promise<string> {
  return describeEquipment(await listEquipment(db, householdId));
}
