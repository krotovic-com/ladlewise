import { Suspense } from "react";
import { z } from "zod";
import { ImportForm, ImportHeader } from "@/features/recipes/import-form";
import { ImportPreview } from "@/features/recipes/import-preview";
import { getRecipe } from "@/features/recipes/server/recipes";
import { importStrings, previewStrings } from "@/features/recipes/strings";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { currentLang, getT } from "@/lib/i18n/server";

async function Import({ searchParams }: PageProps<"/recipes/import">) {
  const [t, user, params] = await Promise.all([
    getT(),
    requireUser(),
    searchParams,
  ]);
  const lang = currentLang();
  const strings = importStrings(t);
  const id = typeof params.id === "string" ? params.id : null;
  const url = typeof params.url === "string" ? params.url : "";
  const recipe =
    id && z.uuid().safeParse(id).success
      ? await getRecipe(getDb(), user.householdId!, lang, id)
      : null;

  return (
    <>
      <ImportHeader strings={strings} />
      <div className="px-5 pt-2 pb-3.5 md:max-w-[808px] md:px-7 xl:max-w-[840px] xl:px-10">
        <ImportForm
          key={recipe?.id ?? "new"}
          strings={strings}
          initialUrl={url}
        />
      </div>
      {recipe && (
        <ImportPreview
          recipe={recipe}
          lang={lang}
          strings={previewStrings(t)}
        />
      )}
    </>
  );
}

export default function ImportPage(props: PageProps<"/recipes/import">) {
  return (
    <main className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <Suspense>
        <Import {...props} />
      </Suspense>
    </main>
  );
}
