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
import { RecipeCard } from "@/features/recipes/recipe-card";
import { listIdeas } from "@/features/recipes/server/recipes";
import { cardStrings } from "@/features/recipes/strings";
import { listOpen } from "@/features/shopping/server/list";
import { requireUser } from "@/lib/auth";
import { HOME_TIME_ZONE, todayIn } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { pluralCategory } from "@/lib/i18n/format";
import { currentLang, getT } from "@/lib/i18n/server";

const locationIcon = { fridge: "fridge", freezer: "fridge", pantry: "jar" };

const shoppingKey = {
  one: "ui.home.shopping.one",
  few: "ui.home.shopping.few",
  other: "ui.home.shopping.other",
} as const;

async function Home() {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const lang = currentLang();
  const today = todayIn(HOME_TIME_ZONE);
  const db = getDb();
  const [hasPasskey, items, ideas, shopping] = await Promise.all([
    userHasPasskey(user.id),
    user.householdId ? listActiveItems(db, user.householdId, lang) : [],
    user.householdId ? listIdeas(db, user.householdId, lang) : [],
    user.householdId ? listOpen(db, user.householdId, lang) : [],
  ]);
  const soon = items.filter((item) => isUseSoon(item.expiresOn, today));
  const expiry = expiryStrings(t);
  const card = cardStrings(t);
  const soonLabel = (expiresOn: string | null) =>
    expiryLabel(expiresOn, today, lang, expiry, "review")?.text ?? "";

  return (
    <>
      <header className="flex min-h-14 items-center gap-3 px-5 py-2 md:px-7 md:pt-7 xl:px-10 xl:pt-8">
        <Image
          src="/brand/logo-mark.svg"
          alt=""
          width={40}
          height={40}
          className="md:hidden"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-caption text-ink-muted font-medium">
            {longDate(lang, HOME_TIME_ZONE)}
          </p>
          <h1 className="font-display text-h2 md:text-h1 xl:text-display font-semibold md:font-bold">
            {t(`ui.home.greeting.${partOfDay(HOME_TIME_ZONE)}`, {
              name: user.name,
            })}
          </h1>
        </div>
      </header>

      <div className="grid gap-5 px-5 pt-2 pb-6 md:grid-cols-[minmax(0,1fr)_300px] md:gap-6 md:px-7 md:pb-7 xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-7 xl:px-10 xl:pb-8">
        <div className="flex min-w-0 flex-col gap-5 md:gap-6">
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

          <section className="bg-turmeric flex flex-col gap-3 rounded-2xl p-5 xl:flex-row xl:items-center xl:gap-5 xl:p-6">
            <div className="flex flex-1 items-center gap-3 xl:gap-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white xl:size-14">
                <MaskIcon name="camera" size={24} />
              </span>
              <div className="flex flex-1 flex-col gap-0.5">
                <h2 className="font-display text-h2 font-semibold">
                  {t("ui.home.capture.title")}
                </h2>
                <p className="text-small">{t("ui.home.capture.body")}</p>
              </div>
            </div>
            <Link
              href="/inventory/photo"
              className={buttonClass("primary", "xl:w-auto")}
            >
              {t("ui.home.capture.action")}
            </Link>
          </section>

          {/* Phones: "use soon" as a horizontal strip right under the capture card. */}
          <section
            aria-labelledby="use-soon"
            className="flex flex-col gap-3 md:hidden"
          >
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
                    <span className="text-small font-semibold">
                      {item.name}
                    </span>
                    <Chip variant="warning">{soonLabel(item.expiresOn)}</Chip>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="suggest" className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <h2
                id="suggest"
                className="font-display text-h2 flex-1 font-semibold"
              >
                {t("ui.home.suggest.title")}
              </h2>
              {ideas.length > 0 && (
                <Link
                  href="/recipes"
                  className="text-small text-basil hidden font-semibold md:inline"
                >
                  {t("ui.home.suggest.more")}
                </Link>
              )}
            </div>
            <div
              className={`border-line flex flex-col gap-3 rounded-2xl border p-4 ${ideas.length > 0 ? "md:hidden" : ""}`}
            >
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
            {ideas.length > 0 && (
              <ul className="hidden gap-4 md:grid md:grid-cols-2 xl:grid-cols-3">
                {ideas.slice(0, 3).map((recipe, index) => (
                  <li
                    key={recipe.id}
                    className={`flex flex-col ${index === 2 ? "md:hidden xl:flex" : ""}`}
                  >
                    <RecipeCard
                      recipe={recipe}
                      index={index}
                      lang={lang}
                      strings={card}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Tablets and desktops: a side column with "use soon" and the shopping list. */}
        <aside className="hidden min-w-0 flex-col gap-5 md:flex">
          <section
            aria-labelledby="use-soon-side"
            className="flex flex-col gap-3"
          >
            <div className="flex items-center gap-3">
              <h2
                id="use-soon-side"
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
              <ul className="border-line flex flex-col rounded-2xl border px-4 py-1">
                {soon.slice(0, 6).map((item) => (
                  <li
                    key={item.id}
                    className="border-line flex items-center gap-3 border-b py-3 last:border-b-0"
                  >
                    <span className="bg-cream flex size-10 shrink-0 items-center justify-center rounded-xl">
                      <MaskIcon name={locationIcon[item.location]} size={20} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-body truncate font-semibold">
                        {item.name}
                      </span>
                      {item.quantity && (
                        <span className="text-small text-ink-muted truncate">
                          {item.quantity}
                        </span>
                      )}
                    </span>
                    <Chip variant="warning">{soonLabel(item.expiresOn)}</Chip>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Link
            href="/shopping"
            className="bg-cream flex items-center gap-3 rounded-2xl p-4"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white">
              <MaskIcon name="cart" size={18} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-body font-semibold">
                {t("ui.shopping.title")}
              </span>
              <span className="text-small text-ink-muted">
                {t(shoppingKey[pluralCategory(shopping.length, lang)], {
                  count: shopping.length,
                })}
              </span>
            </span>
            <MaskIcon name="chev" size={18} className="text-ink-muted" />
          </Link>
        </aside>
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
