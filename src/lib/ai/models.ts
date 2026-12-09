import type { AiUseCase, ModelChoices, ModelSlot } from "@/lib/db/json-types";

/** Models offered in settings. Names are product names, not translated. */
export const MODEL_OPTIONS = [
  { id: "claude-sonnet-5-5", name: "Claude Sonnet 5.5" },
  { id: "claude-opus-5-5", name: "Claude Opus 5.5" },
  { id: "claude-haiku-5-5", name: "Claude Haiku 5.5" },
] as const;
export type ModelId = (typeof MODEL_OPTIONS)[number]["id"];

export function isKnownModel(model: string): model is ModelId {
  return MODEL_OPTIONS.some((option) => option.id === model);
}

/** Defaults from the spec: Sonnet for photos, recipes and chat; Haiku for text. */
export const DEFAULT_MODELS: Record<ModelSlot, ModelId> = {
  vision: "claude-sonnet-5-5",
  recipes: "claude-sonnet-5-5",
  cook_chat: "claude-sonnet-5-5",
  text: "claude-haiku-5-5",
};

/** Which settings slot decides the model for each use case. */
export const USE_CASE_SLOT: Record<AiUseCase, ModelSlot> = {
  photo_items: "vision",
  photo_reconcile: "vision",
  equipment_photo: "vision",
  recipe_ideas: "recipes",
  cook_chat: "cook_chat",
  text_parsing: "text",
};

/** The household's choice for every slot, with defaults filled in. */
export function effectiveModels(
  choices: ModelChoices,
): Record<ModelSlot, ModelId> {
  const result = { ...DEFAULT_MODELS };
  for (const slot of Object.keys(result) as ModelSlot[]) {
    const choice = choices[slot];
    if (choice && isKnownModel(choice)) result[slot] = choice;
  }
  return result;
}

export function modelForUseCase(
  choices: ModelChoices,
  useCase: AiUseCase,
): ModelId {
  return effectiveModels(choices)[USE_CASE_SLOT[useCase]];
}
