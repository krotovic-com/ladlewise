"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAiDeps } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getStorage } from "@/lib/storage/server";
import {
  APPLIANCE_TYPES,
  identifyEquipment,
  removeEquipment,
  updateEquipment,
} from "./server/equipment";

async function scope() {
  const user = await requireUser();
  if (!user.householdId) throw new Error("The user has no household.");
  return { householdId: user.householdId, userId: user.id };
}

const id = z.uuid();

const inputSchema = z.object({
  applianceType: z.enum(APPLIANCE_TYPES),
  label: z.string().max(200),
  brand: z.string().max(200),
  model: z.string().max(200),
  features: z.array(z.string().max(200)).max(30),
  maxTempC: z.number().finite().nullable(),
  notes: z.string().max(1000),
});

function changed() {
  revalidatePath("/settings", "layout");
}

export async function identifyEquipmentAction(uploadId: string) {
  const s = await scope();
  const result = await identifyEquipment(
    getAiDeps(),
    getStorage(),
    s,
    id.parse(uploadId),
  );
  if (result.ok) changed();
  return result;
}

export async function updateEquipmentAction(
  equipmentId: string,
  input: unknown,
) {
  const s = await scope();
  await updateEquipment(
    getDb(),
    s.householdId,
    id.parse(equipmentId),
    inputSchema.parse(input),
  );
  changed();
}

export async function removeEquipmentAction(equipmentId: string) {
  const s = await scope();
  await removeEquipment(getDb(), s.householdId, id.parse(equipmentId));
  changed();
}
