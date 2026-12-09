import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CookMode } from "@/features/cook/cook-mode";
import { getCookView } from "@/features/cook/server/cook";
import { cookStrings } from "@/features/cook/strings";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { currentLang, getT } from "@/lib/i18n/server";

async function Cook({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, t, user] = await Promise.all([params, getT(), requireUser()]);
  const lang = currentLang();
  const view =
    user.householdId && /^[0-9a-f-]{36}$/i.test(id)
      ? await getCookView(getDb(), user.householdId, lang, id)
      : null;
  if (!view) notFound();
  return <CookMode view={view} lang={lang} strings={cookStrings(t)} />;
}

export default function CookPage({ params }: PageProps<"/cook/[id]">) {
  return (
    <Suspense>
      <Cook params={params} />
    </Suspense>
  );
}
