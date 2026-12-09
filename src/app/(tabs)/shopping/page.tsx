import { Suspense } from "react";
import { listShopping } from "@/features/shopping/server/list";
import { ShoppingView } from "@/features/shopping/shopping-view";
import { shoppingStrings } from "@/features/shopping/strings";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { currentLang, getT } from "@/lib/i18n/server";

async function Shopping() {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const lang = currentLang();
  const items = user.householdId
    ? await listShopping(getDb(), user.householdId, lang)
    : [];
  return (
    <ShoppingView items={items} lang={lang} strings={shoppingStrings(t)} />
  );
}

export default function ShoppingPage() {
  return (
    <main className="flex flex-1 flex-col pt-[env(safe-area-inset-top)]">
      <Suspense>
        <Shopping />
      </Suspense>
    </main>
  );
}
