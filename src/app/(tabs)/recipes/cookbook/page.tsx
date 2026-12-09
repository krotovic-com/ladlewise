import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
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
      <PageHeader title={t("ui.recipes.title")} />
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
