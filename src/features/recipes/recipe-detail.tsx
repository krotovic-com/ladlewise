"use client";

import { savePagesForOffline } from "@/features/pwa/service-worker";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Chip, ChipButton } from "@/components/ui/chip";
import { MaskIcon } from "@/components/ui/mask-icon";
import { startCookingAction } from "@/features/cook/actions";
import { pluralCategory } from "@/lib/i18n/format";
import {
  addToShoppingListAction,
  setRatingAction,
  setSavedAction,
  writeStepsAction,
} from "./actions";
import { formatAmount } from "./amount";
import { formatDuration, formatServings } from "./meta";
import type { RecipeView } from "./server/recipes";
import type { DetailStrings } from "./strings";
import { TweakSheet } from "./tweak-sheet";

const round = "flex rounded-full bg-white p-2.5";

/** A recipe (Figma frame 08): ingredients against the inventory, then steps. */
export function RecipeDetail({
  recipe,
  backHref,
  lang,
  strings,
}: {
  recipe: RecipeView;
  backHref: string;
  lang: string;
  strings: DetailStrings;
}) {
  const router = useRouter();
  const [servings, setServings] = useState(recipe.servings);
  const [rating, setRating] = useState(false);
  const [tweaking, setTweaking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const scale = servings / recipe.servings;

  function run(action: () => Promise<unknown>) {
    setFailed(false);
    startTransition(async () => {
      try {
        await action();
        router.refresh();
      } catch {
        setFailed(true);
      }
    });
  }

  const counted = recipe.ingredients.filter((i) => !i.staple);
  const have = counted.filter((i) => i.have).length;

  return (
    <>
      {/* Tablets and desktops: a top bar instead of the photo overlay. */}
      <header className="hidden items-center gap-3 px-7 pt-7 md:flex xl:px-10 xl:pt-8">
        <Link
          href={backHref}
          aria-label={strings.back}
          className="bg-cream flex shrink-0 rounded-full p-2.5"
        >
          <MaskIcon name="back" size={20} />
        </Link>
        <h1 className="font-display text-h1 xl:text-display min-w-0 flex-1 font-bold">
          {recipe.title}
        </h1>
        <button
          type="button"
          aria-label={strings.rate}
          onClick={() => setRating(true)}
          className="bg-cream flex shrink-0 rounded-full p-2.5"
        >
          <MaskIcon
            name={recipe.rating ? "star-filled" : "star"}
            size={20}
            className={recipe.rating ? "text-mustard" : ""}
          />
        </button>
        <form action={startCookingAction.bind(null, recipe.id)}>
          <Button
            type="submit"
            className="w-auto"
            disabled={recipe.steps.length === 0}
          >
            {strings.startCooking}
          </Button>
        </form>
      </header>

      <div className="relative md:hidden">
        <div
          aria-hidden
          className="from-turmeric to-mustard flex h-[230px] items-center justify-center bg-gradient-to-r"
        >
          <MaskIcon name="utensils" size={77} />
        </div>
        <div className="absolute inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] flex justify-between px-5">
          <Link href={backHref} aria-label={strings.back} className={round}>
            <MaskIcon name="back" size={20} />
          </Link>
          <button
            type="button"
            aria-label={strings.rate}
            onClick={() => setRating(true)}
            className={round}
          >
            <MaskIcon
              name={recipe.rating ? "star-filled" : "star"}
              size={20}
              className={recipe.rating ? "text-mustard" : ""}
            />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3.5 px-5 pt-5 pb-10 md:grid md:grid-cols-2 md:items-start md:gap-x-6 md:gap-y-5 md:px-7 md:pb-7 xl:grid-cols-[400px_minmax(0,1fr)_minmax(0,300px)] xl:gap-x-7 xl:px-10 xl:pb-8">
        <div className="flex flex-col gap-3.5 md:row-span-2">
          <div
            aria-hidden
            className="from-turmeric to-mustard hidden h-[240px] items-center justify-center rounded-[20px] bg-gradient-to-r md:flex"
          >
            <MaskIcon name="utensils" size={77} />
          </div>
          <h1 className="font-display text-h1 font-bold md:hidden">
            {recipe.title}
          </h1>
          {recipe.intro && <p className="text-body">{recipe.intro}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {recipe.totalMinutes && (
              <Chip>
                {formatDuration(recipe.totalMinutes, lang, strings.meta)}
              </Chip>
            )}
            {recipe.difficulty && (
              <Chip>{strings.meta.difficulty[recipe.difficulty]}</Chip>
            )}
            <span className="border-line flex items-center gap-2 rounded-full border px-1.5 py-1">
              <button
                type="button"
                aria-label={strings.fewer}
                disabled={servings <= 1}
                onClick={() => setServings((n) => n - 1)}
                className="flex p-0.5 disabled:opacity-40"
              >
                <MaskIcon name="minus" size={16} />
              </button>
              <span className="text-small font-semibold" aria-live="polite">
                {formatServings(servings, lang, strings.meta)}
              </span>
              <button
                type="button"
                aria-label={strings.more}
                disabled={servings >= 20}
                onClick={() => setServings((n) => n + 1)}
                className="flex p-0.5 disabled:opacity-40"
              >
                <MaskIcon name="plus" size={16} />
              </button>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              aria-pressed={recipe.saved}
              disabled={pending}
              onClick={() =>
                run(() => setSavedAction(recipe.id, !recipe.saved))
              }
            >
              {recipe.saved ? strings.saved : strings.save}
            </Button>
            <Button
              variant="secondary"
              disabled={pending || recipe.steps.length === 0}
              onClick={() => setTweaking(true)}
            >
              {strings.tweak.open}
            </Button>
          </div>
          {failed && (
            <p role="alert" className="text-small text-tomato">
              {strings.failed}
            </p>
          )}
        </div>

        <section aria-labelledby="ingredients" className="flex flex-col">
          <div className="flex items-center gap-3 pb-1">
            <h2
              id="ingredients"
              className="font-display text-h2 flex-1 font-semibold"
            >
              {strings.ingredients}
            </h2>
            <span className="text-small text-basil font-semibold">
              {strings.haveCount
                .replace("{have}", String(have))
                .replace("{total}", String(counted.length))}
            </span>
          </div>
          <ul>
            {recipe.ingredients.map((ingredient) => {
              const amount = formatAmount(
                ingredient,
                scale,
                lang,
                strings.units,
              );
              const detail = [
                amount,
                ingredient.optional ? strings.optional : "",
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <li
                  key={ingredient.position}
                  className="border-line flex items-center gap-3 border-b py-3"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-body">{ingredient.name}</span>
                    {detail && (
                      <span className="text-small text-ink-muted">
                        {detail}
                      </span>
                    )}
                  </span>
                  {ingredient.have ? (
                    <span className="text-small text-basil flex items-center gap-1 font-semibold">
                      <MaskIcon name="check" size={16} />
                      {strings.have}
                    </span>
                  ) : ingredient.staple ? (
                    <span className="text-small text-ink-muted font-semibold">
                      {strings.staple}
                    </span>
                  ) : ingredient.onShoppingList ? (
                    <Chip>{strings.onList}</Chip>
                  ) : (
                    <ChipButton
                      variant="warning"
                      disabled={pending}
                      aria-label={`${strings.addToList}: ${ingredient.name}`}
                      onClick={() =>
                        run(() =>
                          addToShoppingListAction(
                            recipe.id,
                            ingredient.ingredientId,
                            amount,
                          ),
                        )
                      }
                    >
                      {strings.addToList}
                    </ChipButton>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <Steps recipe={recipe} strings={strings} lang={lang} />
      </div>

      <form
        action={startCookingAction.bind(null, recipe.id)}
        className="border-line sticky bottom-0 border-t bg-white px-5 pt-3 pb-[max(32px,env(safe-area-inset-bottom))] md:hidden md:px-7 xl:px-10"
      >
        <Button type="submit" disabled={recipe.steps.length === 0}>
          {strings.startCooking}
        </Button>
      </form>

      <TweakSheet
        recipeId={recipe.id}
        open={tweaking}
        onClose={() => setTweaking(false)}
        strings={strings.tweak}
      />

      <BottomSheet
        open={rating}
        onClose={() => setRating(false)}
        label={strings.rateTitle}
      >
        <h2 className="font-display text-h2 font-semibold">
          {strings.rateTitle}
        </h2>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((stars) => (
            <button
              key={stars}
              type="button"
              aria-label={strings.stars[pluralCategory(stars, lang)].replace(
                "{count}",
                String(stars),
              )}
              aria-pressed={recipe.rating === stars}
              onClick={() => {
                setRating(false);
                run(() => setRatingAction(recipe.id, stars));
              }}
              className="text-mustard flex p-1.5"
            >
              <MaskIcon
                name={(recipe.rating ?? 0) >= stars ? "star-filled" : "star"}
                size={36}
              />
            </button>
          ))}
        </div>
        {recipe.rating != null && (
          <Button
            variant="ghost"
            onClick={() => {
              setRating(false);
              run(() => setRatingAction(recipe.id, null));
            }}
          >
            {strings.clearRating}
          </Button>
        )}
      </BottomSheet>
    </>
  );
}

function Steps({
  recipe,
  strings,
  lang,
}: {
  recipe: RecipeView;
  strings: DetailStrings;
  lang: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "writing" | "failed">("idle");
  const started = useRef(false);
  const missing = recipe.steps.length === 0;

  function write() {
    setState("writing");
    writeStepsAction(recipe.id)
      .then((result) => {
        if (result.ok) {
          setState("idle");
          router.refresh();
          // Replace the offline copy saved before the steps existed.
          savePagesForOffline([`/recipes/${recipe.id}`], { force: true });
        } else setState("failed");
      })
      .catch(() => setState("failed"));
  }

  useEffect(() => {
    if (missing && !started.current) {
      started.current = true;
      write();
    }
    // Writes the steps once, on the first visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing]);

  const equipment = recipe.steps.filter((s) => s.phase === "table");
  const prep = recipe.steps.filter((s) => s.phase === "prep");
  const cook = recipe.steps.filter((s) => s.phase === "cook");

  return (
    <section
      aria-labelledby="steps"
      className="flex flex-col gap-3 pt-2 md:col-start-2 md:pt-0 xl:col-start-3 xl:row-start-1"
    >
      <h2 id="steps" className="font-display text-h2 font-semibold">
        {strings.steps}
      </h2>
      {missing ? (
        state === "failed" ? (
          <div className="flex flex-col gap-2">
            <p role="alert" className="text-small text-tomato">
              {strings.stepsFailed}
            </p>
            <Button variant="secondary" onClick={write}>
              {strings.retry}
            </Button>
          </div>
        ) : (
          <p
            role="status"
            className="bg-basil-soft text-basil text-small flex items-center gap-2.5 rounded-2xl p-3"
          >
            <MaskIcon name="sparkle" size={20} className="animate-pulse" />
            {strings.writingSteps}
          </p>
        )
      ) : (
        <>
          {equipment.length > 0 && (
            <div className="bg-cream flex flex-col gap-1 rounded-2xl p-3.5">
              <h3 className="text-small font-semibold">{strings.equipment}</h3>
              <p className="text-small">
                {equipment.map((s) => s.text).join(" · ")}
              </p>
            </div>
          )}
          {(
            [
              [strings.prep, prep],
              [strings.cook, cook],
            ] as const
          ).map(
            ([title, steps]) =>
              steps.length > 0 && (
                <div key={title} className="flex flex-col gap-2">
                  <h3 className="text-small text-ink-muted font-semibold uppercase">
                    {title}
                  </h3>
                  <ol className="flex flex-col gap-3">
                    {steps.map((step, index) => (
                      <li key={step.position} className="flex gap-3">
                        <span className="bg-turmeric text-small flex size-7 shrink-0 items-center justify-center rounded-full font-semibold">
                          {index + 1}
                        </span>
                        <span className="text-body flex flex-1 flex-col gap-1">
                          {step.text}
                          {step.timerSeconds && (
                            <span className="text-small text-basil font-semibold">
                              {strings.timer.replace(
                                "{time}",
                                formatDuration(
                                  Math.round(step.timerSeconds / 60),
                                  lang,
                                  strings.meta,
                                ),
                              )}
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              ),
          )}
        </>
      )}
    </section>
  );
}
