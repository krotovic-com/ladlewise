import "server-only";

import type { Translator } from "@/lib/i18n/store";
import type { UnitStrings } from "./amount";

export function unitStrings(t: Translator): UnitStrings {
  return {
    g: t("ui.recipes.unit.g"),
    kg: t("ui.recipes.unit.kg"),
    ml: t("ui.recipes.unit.ml"),
    l: t("ui.recipes.unit.l"),
    pcs: t("ui.recipes.unit.pcs"),
    tsp: {
      one: t("ui.recipes.unit.tsp.one"),
      few: t("ui.recipes.unit.tsp.few"),
      other: t("ui.recipes.unit.tsp.other"),
    },
    tbsp: {
      one: t("ui.recipes.unit.tbsp.one"),
      few: t("ui.recipes.unit.tbsp.few"),
      other: t("ui.recipes.unit.tbsp.other"),
    },
    pinch: t("ui.recipes.unit.pinch"),
    to_taste: t("ui.recipes.unit.to_taste"),
  };
}

/** Texts for the time, difficulty and servings line of a recipe. */
export function metaStrings(t: Translator) {
  return {
    minutes: t("ui.recipes.minutes"),
    hours: t("ui.recipes.hours"),
    difficulty: {
      easy: t("ui.recipes.difficulty.easy"),
      medium: t("ui.recipes.difficulty.medium"),
      hard: t("ui.recipes.difficulty.hard"),
    },
    servings: {
      one: t("ui.recipes.servings.one"),
      few: t("ui.recipes.servings.few"),
      other: t("ui.recipes.servings.other"),
    },
    cooked: t("ui.recipes.cooked"),
    fromWeb: t("ui.recipes.from_web"),
  };
}
export type MetaStrings = ReturnType<typeof metaStrings>;

export function cardStrings(t: Translator) {
  return {
    uses: t("ui.recipes.uses"),
    missing: t("ui.recipes.missing"),
    canSkip: t("ui.recipes.can_skip"),
    meta: metaStrings(t),
  };
}
export type CardStrings = ReturnType<typeof cardStrings>;

export function ideasStrings(t: Translator) {
  return {
    filters: t("ui.recipes.filters"),
    time15: t("ui.recipes.filter.time15"),
    time30: t("ui.recipes.filter.time30"),
    time60: t("ui.recipes.filter.time60"),
    comfort: t("ui.recipes.filter.comfort"),
    light: t("ui.recipes.filter.light"),
    have: t("ui.recipes.filter.have"),
    fewMissing: t("ui.recipes.filter.few_missing"),
    suggest: t("ui.recipes.suggest"),
    suggestAgain: t("ui.recipes.suggest_again"),
    refresh: t("ui.recipes.refresh"),
    working: t("ui.recipes.working"),
    empty: t("ui.recipes.empty"),
    errors: {
      budget_exceeded: t("ui.recipes.error.budget_exceeded"),
      failed: t("ui.recipes.error.failed"),
    },
    card: cardStrings(t),
  };
}
export type IdeasStrings = ReturnType<typeof ideasStrings>;

export function cookbookStrings(t: Translator) {
  return {
    search: t("ui.recipes.cookbook.search"),
    all: t("ui.recipes.cookbook.all"),
    favourites: t("ui.recipes.cookbook.favourites"),
    quick: t("ui.recipes.cookbook.quick"),
    web: t("ui.recipes.cookbook.web"),
    empty: t("ui.recipes.cookbook.empty"),
    noMatch: t("ui.recipes.cookbook.no_match"),
    meta: metaStrings(t),
  };
}
export type CookbookStrings = ReturnType<typeof cookbookStrings>;

export function detailStrings(t: Translator) {
  return {
    back: t("ui.recipes.detail.back"),
    rate: t("ui.recipes.detail.rate"),
    rateTitle: t("ui.recipes.detail.rate_title"),
    stars: {
      one: t("ui.recipes.detail.stars.one"),
      few: t("ui.recipes.detail.stars.few"),
      other: t("ui.recipes.detail.stars.other"),
    },
    clearRating: t("ui.recipes.detail.clear_rating"),
    save: t("ui.recipes.detail.save"),
    saved: t("ui.recipes.detail.saved"),
    fewer: t("ui.recipes.detail.fewer"),
    more: t("ui.recipes.detail.more"),
    ingredients: t("ui.recipes.detail.ingredients"),
    haveCount: t("ui.recipes.detail.have_count"),
    have: t("ui.recipes.detail.have"),
    staple: t("ui.recipes.detail.staple"),
    addToList: t("ui.recipes.detail.add_to_list"),
    onList: t("ui.recipes.detail.on_list"),
    optional: t("ui.recipes.detail.optional"),
    steps: t("ui.recipes.detail.steps"),
    equipment: t("ui.recipes.detail.equipment"),
    prep: t("ui.recipes.detail.prep"),
    cook: t("ui.recipes.detail.cook"),
    timer: t("ui.recipes.detail.timer"),
    writingSteps: t("ui.recipes.detail.writing_steps"),
    stepsFailed: t("ui.recipes.detail.steps_failed"),
    retry: t("ui.recipes.detail.retry"),
    failed: t("ui.recipes.detail.failed"),
    meta: metaStrings(t),
    units: unitStrings(t),
  };
}
export type DetailStrings = ReturnType<typeof detailStrings>;
