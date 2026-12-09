import { Suspense } from "react";
import { AddFromText } from "@/features/inventory/add-from-text";
import {
  addStrings,
  expiryStrings,
  locationStrings,
} from "@/features/inventory/strings";
import { requireUser } from "@/lib/auth";
import { HOME_TIME_ZONE, todayIn } from "@/lib/dates";
import { currentLang, getT } from "@/lib/i18n/server";

async function Add() {
  const [t] = await Promise.all([getT(), requireUser()]);
  return (
    <AddFromText
      today={todayIn(HOME_TIME_ZONE)}
      lang={currentLang()}
      strings={addStrings(t)}
      locations={locationStrings(t)}
      expiry={expiryStrings(t)}
    />
  );
}

export default function AddPage() {
  return (
    <main className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <Suspense>
        <Add />
      </Suspense>
    </main>
  );
}
