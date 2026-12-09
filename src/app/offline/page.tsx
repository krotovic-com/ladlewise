import Image from "next/image";
import { Suspense } from "react";
import { buttonClass } from "@/components/ui/button";
import { getT } from "@/lib/i18n/server";

async function Offline() {
  const t = await getT();
  return (
    <section className="flex flex-col gap-3 rounded-t-[28px] bg-white px-6 pt-7 pb-10">
      <h1 className="font-display text-h1 font-bold">
        {t("ui.offline.title")}
      </h1>
      <p className="text-body">{t("ui.offline.body")}</p>
      {/* Plain links: full page loads, answered from the offline cache. */}
      <a href="/inventory" className={buttonClass("secondary")}>
        {t("ui.offline.inventory")}
      </a>
      <a href="/shopping" className={buttonClass("secondary")}>
        {t("ui.offline.shopping")}
      </a>
      <a href="" className={buttonClass("ghost")}>
        {t("ui.offline.retry")}
      </a>
    </section>
  );
}

/** Shown by the service worker for pages it has not saved. */
export default function OfflinePage() {
  return (
    <main className="bg-turmeric flex min-h-dvh flex-col justify-end pt-[env(safe-area-inset-top)]">
      <div className="flex flex-1 items-center px-7">
        <div className="w-fit rounded-[28px] bg-white p-2.5">
          <Image src="/brand/logo-mark.svg" alt="" width={64} height={64} />
        </div>
      </div>
      <Suspense>
        <Offline />
      </Suspense>
    </main>
  );
}
