import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { aiOverview } from "@/features/settings/ai-overview";
import { ApiKeyCard } from "@/features/settings/api-key-card";
import { CapStepper } from "@/features/settings/cap-stepper";
import { ModelSelect } from "@/features/settings/model-select";
import { MODEL_OPTIONS } from "@/lib/ai/models";
import {
  CAP_STEP_EUR,
  MAX_CAP_EUR,
  MIN_CAP_EUR,
  maskKey,
} from "@/lib/ai/settings";
import { SPEND_TIME_ZONE } from "@/lib/ai/usage";
import { requireUser } from "@/lib/auth";
import { MODEL_SLOTS } from "@/lib/db/json-types";
import { formatEur, formatMonthName } from "@/lib/i18n/format";
import { currentLang, getT } from "@/lib/i18n/server";

const slotLabels = {
  vision: "ui.settings.ai.slot.vision",
  recipes: "ui.settings.ai.slot.recipes",
  cook_chat: "ui.settings.ai.slot.cook_chat",
  text: "ui.settings.ai.slot.text",
} as const;

async function AiSettings() {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const lang = currentLang();
  if (!user.householdId) return null;
  const { settings, spentEur } = await aiOverview(user.householdId);
  const cap = settings.monthlyCapEur;
  const fill = Math.min(100, cap > 0 ? (spentEur / cap) * 100 : 100);

  return (
    <>
      <PageHeader
        phoneBackOnly
        title={t("ui.settings.ai.title")}
        backHref="/settings"
        backLabel={t("ui.common.back")}
      />
      <div className="flex flex-col gap-2.5 px-5 pt-1 pb-4 md:px-7 xl:grid xl:grid-cols-2 xl:grid-rows-[auto_1fr] xl:items-start xl:gap-x-6 xl:gap-y-4 xl:px-10">
        <div className="xl:col-start-1">
          <ApiKeyCard
            maskedKey={settings.keyHint ? maskKey(settings.keyHint) : null}
            verified={Boolean(settings.verifiedAt)}
            strings={{
              title: t("ui.settings.ai.key_title"),
              missing: t("ui.settings.ai.key_missing"),
              verified: t("ui.settings.ai.key_verified"),
              note: t("ui.settings.ai.key_note"),
              help: t("ui.settings.ai.key_help"),
              change: t("ui.settings.ai.key_change"),
              add: t("ui.settings.ai.key_add"),
              label: t("ui.settings.ai.key_label"),
              placeholder: t("ui.settings.ai.key_placeholder"),
              save: t("ui.settings.ai.key_save"),
              cancel: t("ui.settings.ai.key_cancel"),
              invalid: t("ui.settings.ai.key_invalid"),
              failed: t("ui.settings.ai.save_failed"),
            }}
          />
        </div>

        <div className="xl:border-line flex flex-col gap-2.5 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:rounded-2xl xl:border xl:p-5">
          <h2 className="font-display text-h2 font-semibold">
            {t("ui.settings.ai.models_title")}
          </h2>
          {MODEL_SLOTS.map((slot) => (
            <ModelSelect
              key={slot}
              slot={slot}
              label={t(slotLabels[slot])}
              value={settings.models[slot]}
              options={MODEL_OPTIONS}
              failedText={t("ui.settings.ai.save_failed")}
            />
          ))}
        </div>

        <div className="flex flex-col gap-2.5 xl:col-start-1">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-h2 flex-1 font-semibold">
              {t("ui.settings.ai.spend_title")}
            </h2>
            <Link
              href="/settings/ai/usage"
              className="text-small text-basil font-semibold"
            >
              {t("ui.settings.ai.usage_link")}
            </Link>
          </div>
          <section className="border-line flex flex-col gap-2.5 rounded-2xl border bg-white p-4">
            <div className="text-small flex items-center gap-2 font-semibold">
              <span className="flex-1">
                {formatMonthName(new Date(), lang, SPEND_TIME_ZONE)}
              </span>
              <span className="text-basil" data-testid="month-spend">
                {t("ui.settings.ai.spend_of", {
                  spent: formatEur(spentEur, lang),
                  cap: formatEur(cap, lang),
                })}
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={cap}
              aria-valuenow={Number(spentEur.toFixed(2))}
              className="bg-cream h-2 overflow-hidden rounded-full"
            >
              <div
                className="bg-turmeric h-2 rounded-[4px]"
                style={{ width: `${fill}%` }}
              />
            </div>
            <CapStepper
              cap={cap}
              step={CAP_STEP_EUR}
              min={MIN_CAP_EUR}
              max={MAX_CAP_EUR}
              lang={lang}
              strings={{
                label: t("ui.settings.ai.cap_label"),
                decrease: t("ui.settings.ai.cap_decrease"),
                increase: t("ui.settings.ai.cap_increase"),
                failed: t("ui.settings.ai.save_failed"),
              }}
            />
          </section>
        </div>
      </div>
    </>
  );
}

export default function AiSettingsPage() {
  return (
    <main className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <Suspense>
        <AiSettings />
      </Suspense>
    </main>
  );
}
