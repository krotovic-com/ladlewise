import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";

async function Welcome() {
  const t = await getT();
  return (
    <>
      <h1 className="font-display text-display font-bold">
        {t("ui.app.name")}
      </h1>
      <p className="text-body mt-3" data-testid="tagline">
        {t("ui.app.tagline")}
      </p>
      <p className="text-small text-ink-muted mt-6">
        {t("ui.home.coming_soon")}
      </p>
    </>
  );
}

export default function Home() {
  return (
    <main className="bg-turmeric flex flex-1 flex-col justify-center px-6 py-12">
      <Suspense fallback={<p className="text-body">…</p>}>
        <Welcome />
      </Suspense>
    </main>
  );
}
