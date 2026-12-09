import { Suspense } from "react";
import Link from "next/link";
import { MaskIcon } from "@/components/ui/mask-icon";
import { CookbookView } from "@/features/recipes/cookbook-view";
import { RecipesNav } from "@/features/recipes/recipes-nav";
import { listCookbook } from "@/features/recipes/server/recipes";
import { cookbookStrings } from "@/features/recipes/strings";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { currentLang, getT } from "@/lib/i18n/server";

async function Cookbook() {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const lang = currentLang();
  const recipes = await listCookbook(getDb(), user.householdId!, lang);
  return (
    <>
      <header className="flex min-h-14 items-center gap-3 px-5 py-2 md:px-7 md:pt-7 xl:px-10 xl:pt-8">
        <h1 className="font-display text-h1 xl:text-display flex-1 font-bold">
          {t("ui.recipes.title")}
        </h1>
        <Link
          href="/recipes/import"
          aria-label={t("ui.recipes.cookbook.import")}
          className="bg-cream flex rounded-full p-2.5"
        >
          <MaskIcon name="plus" size={20} />
        </Link>
      </header>
      <RecipesNav
        active="cookbook"
        label={t("ui.recipes.tabs_label")}
        ideas={t("ui.recipes.tab.ideas")}
        cookbook={t("ui.recipes.tab.cookbook")}
      />
      <CookbookView
        recipes={recipes}
        lang={lang}
        strings={cookbookStrings(t)}
      />
    </>
  );
}

export default function CookbookPage() {
  return (
    <main className="flex flex-1 flex-col pt-[env(safe-area-inset-top)]">
      <Suspense>
        <Cookbook />
      </Suspense>
    </main>
  );
}
