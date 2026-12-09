import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { buttonClass } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { MaskIcon } from "@/components/ui/mask-icon";
import { PasskeyPrompt } from "@/features/account/passkey-prompt";
import { userHasPasskey } from "@/features/account/queries";
import { longDate, partOfDay } from "@/features/home/greeting";
import { expiryLabel, isUseSoon } from "@/features/inventory/expiry";
import { listActiveItems } from "@/features/inventory/server/items";
import { expiryStrings } from "@/features/inventory/strings";
import { listIdeas } from "@/features/recipes/server/recipes";
import { requireUser } from "@/lib/auth";
import { HOME_TIME_ZONE, todayIn } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { currentLang, getT } from "@/lib/i18n/server";

const locationIcon = { fridge: "fridge", freezer: "fridge", pantry: "jar" };

async function Home() {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const lang = currentLang();
  const today = todayIn(HOME_TIME_ZONE);
  const db = getDb();
  const [hasPasskey, items, ideas] = await Promise.all([
    userHasPasskey(user.id),
    user.householdId ? listActiveItems(db, user.householdId, lang) : [],
    user.householdId ? listIdeas(db, user.householdId, lang) : [],
  ]);
  const soon = items.filter((item) => isUseSoon(item.expiresOn, today));
  const expiry = expiryStrings(t);

  return (
    <>
      <header className="flex min-h-14 items-center gap-3 px-5 py-2">
        <Image src="/brand/logo-mark.svg" alt="" width={40} height={40} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-caption text-ink-muted font-medium">
            {longDate(lang, HOME_TIME_ZONE)}
          </p>
          <h1 className="font-display text-h2 font-semibold">
            {t(`ui.home.greeting.${partOfDay(HOME_TIME_ZONE)}`, {
              name: user.name,
            })}
          </h1>
        </div>
      </header>

      <div className="flex flex-col gap-5 px-5 pt-2 pb-6">
        {!hasPasskey && (
          <PasskeyPrompt
            strings={{
              title: t("ui.passkey_prompt.title"),
              body: t("ui.passkey_prompt.body"),
              add: t("ui.passkey_prompt.add"),
              later: t("ui.passkey_prompt.later"),
              failed: t("ui.passkey_prompt.failed"),
            }}
          />
        )}

        <section className="bg-turmeric flex flex-col gap-3 rounded-2xl p-5">
          <div className="flex items-center gap-3">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white">
              <MaskIcon name="camera" size={24} />
            </span>
            <div className="flex flex-1 flex-col gap-0.5">
              <h2 className="font-display text-h2 font-semibold">
                {t("ui.home.capture.title")}
              </h2>
              <p className="text-small">{t("ui.home.capture.body")}</p>
            </div>
          </div>
          <Link href="/inventory/photo" className={buttonClass()}>
            {t("ui.home.capture.action")}
          </Link>
        </section>

        <section aria-labelledby="use-soon" className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <h2
              id="use-soon"
              className="font-display text-h2 flex-1 font-semibold"
            >
              {t("ui.home.use_soon")}
            </h2>
            <Link
              href="/inventory"
              className="text-small text-basil font-semibold"
            >
              {t("ui.home.use_soon_all")}
            </Link>
          </div>
          {soon.length === 0 ? (
            <p className="text-small text-ink-muted">
              {t("ui.home.use_soon_empty")}
            </p>
          ) : (
            <ul className="-mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1">
              {soon.map((item) => (
                <li
                  key={item.id}
                  className="bg-cream flex w-[132px] shrink-0 flex-col items-start gap-2 rounded-2xl p-3"
                >
                  <span className="flex size-8 items-center justify-center rounded-xl bg-white">
                    <MaskIcon name={locationIcon[item.location]} size={16} />
                  </span>
                  <span className="text-small font-semibold">{item.name}</span>
                  <Chip variant="warning">
                    {expiryLabel(item.expiresOn, today, lang, expiry, "review")
                      ?.text ?? ""}
                  </Chip>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="suggest" className="flex flex-col gap-3">
          <h2 id="suggest" className="font-display text-h2 font-semibold">
            {t("ui.home.suggest.title")}
          </h2>
          <div className="border-line flex flex-col gap-3 rounded-2xl border p-4">
            <div className="flex items-center gap-3">
              <span className="bg-basil-soft text-basil flex size-10 shrink-0 items-center justify-center rounded-xl">
                <MaskIcon name="sparkle" size={20} />
              </span>
              <p className="text-small flex-1">{t("ui.home.suggest.body")}</p>
            </div>
            <Link
              href={ideas.length > 0 ? "/recipes" : "/recipes?suggest=1"}
              className={buttonClass("secondary")}
            >
              {t("ui.home.suggest.action")}
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}

export default function HomePage() {
  return (
    <main className="flex flex-1 flex-col pt-[env(safe-area-inset-top)]">
      <Suspense>
        <Home />
      </Suspense>
    </main>
  );
}
