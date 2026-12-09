import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { buttonClass } from "@/components/ui/button";
import { listOpen } from "@/features/shopping/server/list";
import { ShoppingScan } from "@/features/shopping/shopping-scan";
import { scanStrings } from "@/features/shopping/strings";
import { getAiSettingsView } from "@/lib/ai/settings";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { currentLang, getT } from "@/lib/i18n/server";

async function Scan() {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const lang = currentLang();
  const db = getDb();
  const settings = user.householdId
    ? await getAiSettingsView(db, user.householdId)
    : null;

  if (!user.householdId || !settings?.hasKey) {
    return (
      <main className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
        <PageHeader
          title={t("ui.inventory.photo.no_key_title")}
          backLabel={t("ui.common.back")}
          backHref="/shopping"
        />
        <div className="flex flex-col gap-3 px-5 pt-2 md:max-w-[536px] md:px-7 xl:max-w-[560px] xl:px-10">
          <p className="text-body">{t("ui.inventory.photo.no_key")}</p>
          <Link href="/settings/ai" className={buttonClass()}>
            {t("ui.inventory.photo.open_settings")}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <ShoppingScan
      list={await listOpen(db, user.householdId, lang)}
      lang={lang}
      strings={scanStrings(t)}
    />
  );
}

export default function ScanPage() {
  return (
    <Suspense>
      <Scan />
    </Suspense>
  );
}
