import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { listEquipment } from "@/features/equipment/server/equipment";
import { equipmentSummary } from "@/features/equipment/strings";
import { loadTasteProfile } from "@/features/taste/server/taste";
import { tasteStrings } from "@/features/taste/strings";
import { TasteForm } from "@/features/taste/taste-form";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { currentLang, getT } from "@/lib/i18n/server";

async function Taste() {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const lang = currentLang();
  const [profile, appliances] = await Promise.all([
    loadTasteProfile(getDb(), user.id),
    user.householdId ? listEquipment(getDb(), user.householdId) : [],
  ]);
  return (
    <>
      <PageHeader
        phoneBackOnly
        title={t("ui.settings.taste.title")}
        backHref="/settings"
        backLabel={t("ui.common.back")}
      />
      <TasteForm
        initial={profile}
        equipmentSummary={equipmentSummary(t, lang, appliances.length)}
        strings={tasteStrings(t)}
      />
    </>
  );
}

export default function TastePage() {
  return (
    <main className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <Suspense>
        <Taste />
      </Suspense>
    </main>
  );
}
