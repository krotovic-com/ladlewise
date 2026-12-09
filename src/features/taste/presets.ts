/**
 * Preset choices in the taste profile. The profile stores these keys (and
 * the person's own words for anything else); labels come from ui.taste.*.
 */
export const DIET_PRESETS = [
  "vegetarian",
  "vegan",
  "pescatarian",
  "gluten_free",
  "lactose_free",
] as const;

export const ALLERGY_PRESETS = [
  "peanuts",
  "tree_nuts",
  "shellfish",
  "fish",
  "eggs",
  "soy",
  "sesame",
] as const;

export const CUISINE_PRESETS = [
  "czech",
  "italian",
  "asian",
  "mexican",
  "indian",
  "mediterranean",
  "french",
] as const;

export const SKILL_LEVELS = ["beginner", "intermediate", "advanced"] as const;

/** Most entries a list may hold, and the longest entry. */
export const MAX_ENTRIES = 30;
export const MAX_ENTRY_LENGTH = 40;
