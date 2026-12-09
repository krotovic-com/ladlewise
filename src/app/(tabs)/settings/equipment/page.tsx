import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { EquipmentList } from "@/features/equipment/equipment-view";
import { listEquipment } from "@/features/equipment/server/equipment";
import { equipmentStrings } from "@/features/equipment/strings";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getT } from "@/lib/i18n/server";

async function Equipment() {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const items = user.householdId
    ? await listEquipment(getDb(), user.householdId)
    : [];
  return (
    <>
      <PageHeader
        phoneBackOnly
        title={t("ui.settings.equipment.title")}
        backHref="/settings"
        backLabel={t("ui.common.back")}
      />
      <EquipmentList items={items} strings={equipmentStrings(t)} />
    </>
  );
}

export default function EquipmentPage() {
  return (
    <main className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <Suspense>
        <Equipment />
      </Suspense>
    </main>
  );
}
