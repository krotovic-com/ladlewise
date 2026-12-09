import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { monthUsageByUseCase, SPEND_TIME_ZONE } from "@/lib/ai/usage";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatEur, formatMonthName } from "@/lib/i18n/format";
import { currentLang, getT } from "@/lib/i18n/server";

const useCaseLabels = {
  photo_items: "ui.settings.usage.use_case.photo_items",
  photo_reconcile: "ui.settings.usage.use_case.photo_reconcile",
  equipment_photo: "ui.settings.usage.use_case.equipment_photo",
  recipe_ideas: "ui.settings.usage.use_case.recipe_ideas",
  cook_chat: "ui.settings.usage.use_case.cook_chat",
  text_parsing: "ui.settings.usage.use_case.text_parsing",
} as const;

async function Usage() {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const lang = currentLang();
  const rows = user.householdId
    ? await monthUsageByUseCase(getDb(), user.householdId)
    : [];
  const total = rows.reduce((sum, row) => sum + row.costEur, 0);

  return (
    <>
      <PageHeader
        title={t("ui.settings.usage.title")}
        backHref="/settings/ai"
        backLabel={t("ui.common.back")}
      />
      <div className="flex flex-col gap-2.5 px-5 pt-1 pb-4 md:px-7 xl:px-10">
        <h2 className="font-display text-h2 font-semibold">
          {formatMonthName(new Date(), lang, SPEND_TIME_ZONE)}
        </h2>
        {rows.length === 0 ? (
          <p className="text-body text-ink-muted">
            {t("ui.settings.usage.empty")}
          </p>
        ) : (
          <ul className="flex flex-col">
            {rows.map((row) => (
              <li
                key={row.useCase}
                className="border-line flex items-center gap-3 border-b py-3"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-body font-semibold">
                    {t(useCaseLabels[row.useCase])}
                  </span>
                  <span className="text-small text-ink-muted">
                    {t("ui.settings.usage.calls", { count: row.calls })}
                  </span>
                </span>
                <span className="text-small font-semibold">
                  {formatEur(row.costEur, lang)}
                </span>
              </li>
            ))}
            <li className="flex items-center gap-3 py-3">
              <span className="text-body flex-1 font-semibold">
                {t("ui.settings.usage.total")}
              </span>
              <span className="text-small text-basil font-semibold">
                {formatEur(total, lang)}
              </span>
            </li>
          </ul>
        )}
      </div>
    </>
  );
}

export default function UsagePage() {
  return (
    <main className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <Suspense>
        <Usage />
      </Suspense>
    </main>
  );
}
