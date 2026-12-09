import { z } from "zod";

/** Use cases that call Claude; each can have its own model. */
export const AI_USE_CASES = [
  "photo_items",
  "photo_reconcile",
  "recipe_ideas",
  "cook_chat",
  "equipment_photo",
  "text_parsing",
] as const;
export type AiUseCase = (typeof AI_USE_CASES)[number];

export const tasteProfileSchema = z.object({
  /** Hard rules, e.g. "vegetarian", "gluten_free". */
  diets: z.array(z.string()).default([]),
  /** Hard rules, e.g. "peanuts", "shellfish". */
  allergies: z.array(z.string()).default([]),
  dislikes: z.array(z.string()).default([]),
  cuisines: z.array(z.string()).default([]),
  servings: z.number().int().min(1).max(20).default(2),
  skillLevel: z
    .enum(["beginner", "intermediate", "advanced"])
    .default("intermediate"),
});
export type TasteProfile = z.infer<typeof tasteProfileSchema>;

export const modelChoicesSchema = z.partialRecord(
  z.enum(AI_USE_CASES),
  z.string().min(1),
);
export type ModelChoices = z.infer<typeof modelChoicesSchema>;

export const equipmentCapabilitiesSchema = z
  .object({
    /** e.g. "fan", "top_bottom", "grill", "steam" */
    modes: z.array(z.string()).optional(),
    maxTempC: z.number().optional(),
    features: z.array(z.string()).optional(),
    notes: z.string().optional(),
  })
  .catchall(z.unknown());
export type EquipmentCapabilities = z.infer<typeof equipmentCapabilitiesSchema>;
