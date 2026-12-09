import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { aiOverview } from "@/features/settings/ai-overview";
import { householdSummary } from "@/features/settings/queries";
import { SettingsRow } from "@/features/settings/settings-row";
import { SignOutButton } from "@/features/account/sign-out-button";
import { requireUser } from "@/lib/auth";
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
  const [household, ai] = householdId
    ? await Promise.all([
        householdSummary(householdId),
        aiOverview(householdId),
      ])
    : [null, null];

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

      {ai && (
        <nav className="flex flex-col">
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
        </nav>
      )}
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
