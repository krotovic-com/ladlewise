import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { listEquipment } from "@/features/equipment/server/equipment";
import { equipmentSummary } from "@/features/equipment/strings";
import { loadTasteProfile } from "@/features/taste/server/taste";
import { tasteSummary } from "@/features/taste/summary";
import { aiOverview } from "@/features/settings/ai-overview";
import { householdSummary } from "@/features/settings/queries";
import { SettingsRow } from "@/features/settings/settings-row";
import { SignOutButton } from "@/features/account/sign-out-button";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatEur, pluralCategory } from "@/lib/i18n/format";
import { currentLang, getT } from "@/lib/i18n/server";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toLocaleUpperCase())
    .join("");
}

async function Settings() {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const lang = currentLang();
  const householdId = user.householdId;
  const [household, ai, profile, appliances] = await Promise.all([
    householdId ? householdSummary(householdId) : null,
    householdId ? aiOverview(householdId) : null,
    loadTasteProfile(getDb(), user.id),
    householdId ? listEquipment(getDb(), householdId) : [],
  ]);

  const membersKey = {
    one: "ui.settings.members.one",
    few: "ui.settings.members.few",
    other: "ui.settings.members.other",
  } as const;

  return (
    <div className="flex flex-col gap-3.5 px-5 pt-2 pb-4">
      <section className="bg-cream flex items-center gap-3 rounded-2xl p-3.5">
        <span
          aria-hidden
          className="font-display text-body bg-turmeric flex size-12 shrink-0 items-center justify-center rounded-full font-semibold"
        >
          {initials(user.name)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-body font-semibold">{user.name}</span>
          {household && (
            <span className="text-small text-ink-muted">
              {t(membersKey[pluralCategory(household.members, lang)], {
                household: household.name,
                count: household.members,
              })}
            </span>
          )}
        </span>
      </section>

      <nav className="flex flex-col">
        {ai && (
          <SettingsRow
            href="/settings/ai"
            icon="sparkle"
            title={t("ui.settings.ai.title")}
            summary={
              ai.settings.hasKey
                ? t("ui.settings.ai.summary", {
                    spent: formatEur(ai.spentEur, lang),
                    cap: formatEur(ai.settings.monthlyCapEur, lang),
                  })
                : t("ui.settings.ai.summary_no_key")
            }
          />
        )}
        <SettingsRow
          href="/settings/taste"
          icon="star"
          title={t("ui.settings.taste.title")}
          summary={tasteSummary(t, lang, profile)}
        />
        {householdId && (
          <SettingsRow
            href="/settings/equipment"
            icon="oven"
            title={t("ui.settings.equipment.title")}
            summary={equipmentSummary(t, lang, appliances.length)}
          />
        )}
        {householdId && (
          <SettingsRow
            href="/settings/household"
            icon="user"
            title={t("ui.settings.household.title")}
            summary={t("ui.settings.household.summary")}
          />
        )}
      </nav>
      <div className="pt-4">
        <SignOutButton label={t("ui.account.sign_out")} />
      </div>
    </div>
  );
}

async function Title() {
  const t = await getT();
  return <PageHeader title={t("ui.settings.title")} />;
}

export default function SettingsPage() {
  return (
    <main className="flex flex-1 flex-col pt-[env(safe-area-inset-top)]">
      <Suspense>
        <Title />
        <Settings />
      </Suspense>
    </main>
  );
}
