import { Suspense } from "react";
import { InventoryView } from "@/features/inventory/inventory-view";
import { listActiveItems } from "@/features/inventory/server/items";
import { inventoryViewStrings } from "@/features/inventory/strings";
import { requireUser } from "@/lib/auth";
import { HOME_TIME_ZONE, todayIn } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { currentLang, getT } from "@/lib/i18n/server";

async function Inventory() {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const lang = currentLang();
  const items = user.householdId
    ? await listActiveItems(getDb(), user.householdId, lang)
    : [];
  return (
    <InventoryView
      items={items}
      today={todayIn(HOME_TIME_ZONE)}
      lang={lang}
      strings={inventoryViewStrings(t)}
    />
  );
}

export default function InventoryPage() {
  return (
    <main className="flex flex-1 flex-col pt-[env(safe-area-inset-top)]">
      <Suspense>
        <Inventory />
      </Suspense>
    </main>
  );
}
