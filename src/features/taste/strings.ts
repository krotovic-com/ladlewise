import "server-only";

import type { Translator } from "@/lib/i18n/store";
import type { UiKey } from "@/lib/i18n/strings/cs";
import {
  ALLERGY_PRESETS,
  CUISINE_PRESETS,
  DIET_PRESETS,
  SKILL_LEVELS,
} from "./presets";

function labels<K extends string>(
  t: Translator,
  prefix: string,
  keys: readonly K[],
): Record<K, string> {
  return Object.fromEntries(
    keys.map((k) => [k, t(`${prefix}.${k}` as UiKey)]),
  ) as Record<K, string>;
}

export function tasteStrings(t: Translator) {
  return {
    intro: t("ui.taste.intro"),
    rulesTitle: t("ui.taste.rules_title"),
    dislikesTitle: t("ui.taste.dislikes_title"),
    cuisinesTitle: t("ui.taste.cuisines_title"),
    usualTitle: t("ui.taste.usual_title"),
    add: t("ui.taste.add"),
    remove: t("ui.taste.remove"),
    rulesSheet: t("ui.taste.rules_sheet"),
    diets: t("ui.taste.diets"),
    allergies: t("ui.taste.allergies"),
    customRule: t("ui.taste.custom_rule"),
    customRulePlaceholder: t("ui.taste.custom_rule_placeholder"),
    dislikeLabel: t("ui.taste.dislike_label"),
    dislikePlaceholder: t("ui.taste.dislike_placeholder"),
    addButton: t("ui.taste.add_button"),
    done: t("ui.taste.done"),
    servings: t("ui.taste.servings"),
    servingsLess: t("ui.taste.servings_less"),
    servingsMore: t("ui.taste.servings_more"),
    skill: t("ui.taste.skill"),
    save: t("ui.taste.save"),
    saving: t("ui.taste.saving"),
    failed: t("ui.taste.failed"),
    equipmentTitle: t("ui.settings.equipment.title"),
    diet: labels(t, "ui.taste.diet", DIET_PRESETS),
    allergy: labels(t, "ui.taste.allergy", ALLERGY_PRESETS),
    cuisine: labels(t, "ui.taste.cuisine", CUISINE_PRESETS),
    skillLevel: labels(t, "ui.taste.skill", SKILL_LEVELS),
  };
}
export type TasteStrings = ReturnType<typeof tasteStrings>;
