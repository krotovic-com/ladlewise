import Link from "next/link";
import { Suspense } from "react";
import { buttonClass } from "@/components/ui/button";
import { listActiveItems } from "@/features/inventory/server/items";
import { IdeasView } from "@/features/recipes/ideas-view";
import { RecipesNav } from "@/features/recipes/recipes-nav";
import { listIdeas } from "@/features/recipes/server/recipes";
import { ideasStrings } from "@/features/recipes/strings";
import { getAiSettingsView } from "@/lib/ai/settings";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { pluralCategory } from "@/lib/i18n/format";
import { currentLang, getT } from "@/lib/i18n/server";

async function Ideas({ searchParams }: PageProps<"/recipes">) {
  const [t, user, params] = await Promise.all([
    getT(),
    requireUser(),
    searchParams,
  ]);
  const lang = currentLang();
  const householdId = user.householdId!;
  const db = getDb();
  const [items, ideas, ai] = await Promise.all([
    listActiveItems(db, householdId, lang),
    listIdeas(db, householdId, lang),
    getAiSettingsView(db, householdId),
  ]);
  const nav = (
    <RecipesNav
      active="ideas"
      label={t("ui.recipes.tabs_label")}
      ideas={t("ui.recipes.tab.ideas")}
      cookbook={t("ui.recipes.tab.cookbook")}
    />
  );
  const eyebrow = t(
    `ui.recipes.from_inventory.${pluralCategory(items.length, lang)}`,
    { count: items.length },
  );

  const notice = (text: string, href: string, action: string) => (
    <>
      <header className="flex min-h-14 flex-col justify-center gap-0.5 px-5 py-2 md:px-7 md:pt-7 xl:px-10 xl:pt-8">
        <p className="text-caption text-ink-muted font-medium">{eyebrow}</p>
        <h1 className="font-display text-h1 xl:text-display font-bold">
          {t("ui.recipes.ideas_title")}
        </h1>
      </header>
      {nav}
      <div className="flex flex-col gap-3 px-5 pt-4 md:max-w-[536px] md:px-7 xl:max-w-[560px] xl:px-10">
        <p className="text-body">{text}</p>
        <Link href={href} className={buttonClass()}>
          {action}
        </Link>
      </div>
    </>
  );

  if (!ai.hasKey && ideas.length === 0) {
    return notice(
      t("ui.recipes.no_key"),
      "/settings/ai",
      t("ui.recipes.open_settings"),
    );
  }
  if (items.length === 0 && ideas.length === 0) {
    return notice(
      t("ui.recipes.empty_inventory"),
      "/inventory/photo",
      t("ui.recipes.add_inventory"),
    );
  }
  return (
    <IdeasView
      title={t("ui.recipes.ideas_title")}
      eyebrow={eyebrow}
      nav={nav}
      ideas={ideas}
      lang={lang}
      strings={ideasStrings(t)}
      autoStart={params.suggest === "1"}
    />
  );
}

export default function RecipesPage(props: PageProps<"/recipes">) {
  return (
    <main className="flex flex-1 flex-col pt-[env(safe-area-inset-top)]">
      <Suspense>
        <Ideas {...props} />
      </Suspense>
    </main>
  );
}
