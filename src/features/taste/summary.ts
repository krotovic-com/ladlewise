import "server-only";

import { pluralCategory } from "@/lib/i18n/format";
import type { Translator } from "@/lib/i18n/store";
import type { UiKey } from "@/lib/i18n/strings/cs";
import type { TasteProfile } from "@/lib/db/json-types";
import { ALLERGY_PRESETS, CUISINE_PRESETS, DIET_PRESETS } from "./presets";

function label(
  t: Translator,
  prefix: string,
  presets: readonly string[],
  value: string,
) {
  return presets.includes(value) ? t(`${prefix}.${value}` as UiKey) : value;
}

/** "Bez arašídů · 2 porce · italská, česká" for the settings hub. */
export function tasteSummary(
  t: Translator,
  lang: string,
  profile: TasteProfile,
): string {
  const rules = [
    ...profile.diets.map((d) => label(t, "ui.taste.diet", DIET_PRESETS, d)),
    ...profile.allergies.map((a) =>
      label(t, "ui.taste.allergy", ALLERGY_PRESETS, a),
    ),
  ];
  const servingsKey = {
    one: "ui.settings.taste.servings_one",
    few: "ui.settings.taste.servings_few",
    other: "ui.settings.taste.servings_other",
  } as const;
  const cuisines = profile.cuisines
    .slice(0, 2)
    .map((c) =>
      label(t, "ui.taste.cuisine", CUISINE_PRESETS, c).toLocaleLowerCase(lang),
    );
  return [
    rules.slice(0, 2).join(", "),
    t(servingsKey[pluralCategory(profile.servings, lang)], {
      count: profile.servings,
    }),
    cuisines.join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
}
