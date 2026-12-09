import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { PhotoCheck } from "@/features/inventory/photo-check";
import { checkStrings, locationStrings } from "@/features/inventory/strings";
import { getAiSettingsView } from "@/lib/ai/settings";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { currentLang, getT } from "@/lib/i18n/server";

async function Check() {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const settings = user.householdId
    ? await getAiSettingsView(getDb(), user.householdId)
    : null;

  if (!settings?.hasKey) {
    return (
      <main className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
        <PageHeader
          title={t("ui.inventory.photo.no_key_title")}
          backLabel={t("ui.common.back")}
          backHref="/inventory"
        />
        <div className="flex flex-col gap-3 px-5 pt-2 md:max-w-[536px] md:px-7 xl:max-w-[560px] xl:px-10">
          <p className="text-body">{t("ui.inventory.photo.no_key")}</p>
          <Link href="/settings/ai" className={buttonClass()}>
            {t("ui.inventory.photo.open_settings")}
          </Link>
          <Link href="/inventory/add" className={buttonClass("secondary")}>
            {t("ui.inventory.photo.type_instead")}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <PhotoCheck
      lang={currentLang()}
      strings={checkStrings(t)}
      locations={locationStrings(t)}
    />
  );
}

export default function CheckPage() {
  return (
    <Suspense>
      <Check />
    </Suspense>
  );
}
