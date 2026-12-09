import "server-only";

import type { Translator } from "@/lib/i18n/store";
import { pluralCategory } from "@/lib/i18n/format";
import type { UiKey } from "@/lib/i18n/strings/cs";
import { APPLIANCE_TYPES, type ApplianceType } from "./types";

export function equipmentStrings(t: Translator) {
  return {
    intro: t("ui.equipment.intro"),
    takePhoto: t("ui.equipment.take_photo"),
    working: t("ui.equipment.working"),
    empty: t("ui.equipment.empty"),
    aiBadge: t("ui.equipment.ai_badge"),
    maxTemp: t("ui.equipment.max_temp"),
    edit: t("ui.equipment.edit"),
    editTitle: t("ui.equipment.edit_title"),
    type: t("ui.equipment.type"),
    label: t("ui.equipment.label"),
    brand: t("ui.equipment.brand"),
    model: t("ui.equipment.model"),
    features: t("ui.equipment.features"),
    maxTempLabel: t("ui.equipment.max_temp_label"),
    notes: t("ui.equipment.notes"),
    save: t("ui.equipment.save"),
    delete: t("ui.equipment.delete"),
    cancel: t("ui.equipment.cancel"),
    errors: {
      failed: t("ui.equipment.failed"),
      not_found: t("ui.equipment.not_found"),
      no_key: t("ui.equipment.no_key"),
      budget_exceeded: t("ui.equipment.budget"),
      too_large: t("ui.equipment.too_large"),
    },
    types: Object.fromEntries(
      APPLIANCE_TYPES.map((k) => [k, t(`ui.equipment.type.${k}` as UiKey)]),
    ) as Record<ApplianceType, string>,
  };
}
export type EquipmentStrings = ReturnType<typeof equipmentStrings>;

/** "4 spotřebiče" or a nudge to add the first one. */
export function equipmentSummary(t: Translator, lang: string, count: number) {
  if (count === 0) return t("ui.settings.equipment.summary_empty");
  const key = {
    one: "ui.settings.equipment.summary_one",
    few: "ui.settings.equipment.summary_few",
    other: "ui.settings.equipment.summary_other",
  } as const;
  return t(key[pluralCategory(count, lang)], { count });
}
