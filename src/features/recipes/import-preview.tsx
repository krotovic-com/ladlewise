"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { MaskIcon } from "@/components/ui/mask-icon";
import { pluralCategory } from "@/lib/i18n/format";
import { addMissingToShoppingListAction, setSavedAction } from "./actions";
import { formatAmount } from "./amount";
import { formatDuration, formatServings } from "./meta";
import type { RecipeView } from "./server/recipes";
import type { PreviewStrings } from "./strings";

/** The imported recipe, before the person keeps it (Figma frame 12). */
export function ImportPreview({
  recipe,
  lang,
  strings,
}: {
  recipe: RecipeView;
  lang: string;
  strings: PreviewStrings;
}) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const stepCount = recipe.steps.filter((s) => s.phase !== "table").length;
  const count = (forms: Record<"one" | "few" | "other", string>, n: number) =>
    forms[pluralCategory(n, lang)].replace("{count}", String(n));
  const missing = recipe.ingredients.filter(
    (i) => !i.have && !i.staple && !i.onShoppingList,
  );

  function run(action: () => Promise<void>) {
    setFailed(false);
    startTransition(async () => {
      try {
        await action();
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <>
      <div className="flex flex-1 flex-col gap-3.5 px-5 pb-6 md:max-w-[808px] md:px-7 xl:max-w-[840px] xl:px-10">
        <p className="text-small text-basil flex items-center gap-2 font-semibold">
          <MaskIcon name="check" size={16} />
          {strings.done}
        </p>
        <article className="border-line flex flex-col overflow-hidden rounded-[20px] border">
          <span
            aria-hidden
            className="from-cream to-mustard flex h-[110px] items-center justify-center bg-gradient-to-r"
          >
            <MaskIcon name="utensils" size={37} />
          </span>
          <div className="flex flex-col gap-2.5 p-4">
            <h2 className="font-display text-h2 font-semibold">
              {recipe.title}
            </h2>
            <div className="flex flex-wrap gap-2">
              {recipe.totalMinutes && (
                <Chip>
                  {formatDuration(recipe.totalMinutes, lang, strings.meta)}
                </Chip>
              )}
              <Chip>{formatServings(recipe.servings, lang, strings.meta)}</Chip>
              <Chip>
                {count(strings.ingredients, recipe.ingredients.length)}
              </Chip>
              <Chip>{count(strings.steps, stepCount)}</Chip>
            </div>
            <ul>
              {recipe.ingredients.map((ingredient) => (
                <li
                  key={ingredient.position}
                  className="border-line text-small flex items-center gap-3 border-b py-3 last:border-b-0"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="font-semibold">{ingredient.name}</span>
                    <span className="text-ink-muted">
                      {formatAmount(ingredient, 1, lang, strings.units)}
                    </span>
                  </span>
                  {ingredient.have ? (
                    <span className="text-basil flex items-center gap-1 font-semibold">
                      <MaskIcon name="check" size={14} />
                      {strings.have}
                    </span>
                  ) : ingredient.staple ? (
                    <span className="text-ink-muted font-semibold">
                      {strings.staple}
                    </span>
                  ) : (
                    <span className="text-tomato font-semibold">
                      {strings.missing}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </article>
        <p className="bg-cream text-small flex items-center gap-2.5 rounded-2xl p-3">
          <MaskIcon name="sparkle" size={18} />
          <span className="flex-1">{strings.tweakHint}</span>
        </p>
        {failed && (
          <p role="alert" className="text-small text-tomato">
            {strings.failed}
          </p>
        )}
      </div>
      <footer className="border-line sticky bottom-0 grid grid-cols-[1fr_auto] gap-2.5 border-t bg-white px-5 pt-3 pb-[max(32px,env(safe-area-inset-bottom))] md:flex md:justify-end md:px-7 md:pb-6 xl:px-10">
        <Button
          variant="secondary"
          className="md:w-auto"
          disabled={pending || missing.length === 0}
          onClick={() =>
            run(async () => {
              await addMissingToShoppingListAction(recipe.id);
              router.refresh();
            })
          }
        >
          {missing.length === 0 &&
          recipe.ingredients.some((i) => i.onShoppingList)
            ? strings.added
            : strings.addMissing}
        </Button>
        <Button
          className="w-auto"
          disabled={pending}
          onClick={() =>
            run(async () => {
              await setSavedAction(recipe.id, true);
              router.push(`/recipes/${recipe.id}`);
            })
          }
        >
          {strings.save}
        </Button>
      </footer>
    </>
  );
}
