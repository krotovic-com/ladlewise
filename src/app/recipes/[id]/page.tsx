import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { RecipeDetail } from "@/features/recipes/recipe-detail";
import { getRecipe } from "@/features/recipes/server/recipes";
import { detailStrings } from "@/features/recipes/strings";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { currentLang, getT } from "@/lib/i18n/server";

async function Recipe({ params }: PageProps<"/recipes/[id]">) {
  const [t, user, { id }] = await Promise.all([getT(), requireUser(), params]);
  if (!z.uuid().safeParse(id).success) notFound();
  const lang = currentLang();
  const recipe = await getRecipe(getDb(), user.householdId!, lang, id);
  if (!recipe) notFound();
  return (
    <RecipeDetail
      // An AI tweak can change the base servings: start the stepper again.
      key={recipe.servings}
      recipe={recipe}
      backHref={recipe.saved ? "/recipes/cookbook" : "/recipes"}
      lang={lang}
      strings={detailStrings(t)}
    />
  );
}

export default function RecipePage(props: PageProps<"/recipes/[id]">) {
  return (
    <main className="flex min-h-dvh flex-col">
      <Suspense>
        <Recipe {...props} />
      </Suspense>
    </main>
  );
}
