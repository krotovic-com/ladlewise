"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ChipButton } from "@/components/ui/chip";
import { MaskIcon } from "@/components/ui/mask-icon";
import { suggestRecipesAction } from "./actions";
import { RecipeCard } from "./recipe-card";
import type { IdeaFilters } from "./server/generate";
import type { RecipeCard as Card } from "./server/recipes";
import type { IdeasStrings } from "./strings";

/**
 * AI ideas (Figma frame 07): filters, then 3–5 recipe cards from the
 * inventory. Changing filters does not call the AI until asked to.
 */
export function IdeasView({
  title,
  eyebrow,
  nav,
  ideas,
  lang,
  strings,
  autoStart,
}: {
  title: string;
  eyebrow: string;
  nav: React.ReactNode;
  ideas: Card[];
  lang: string;
  strings: IdeasStrings;
  /** Generate right away (coming from the home screen with no ideas). */
  autoStart: boolean;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<IdeaFilters>({
    time: null,
    mood: null,
    stock: "have",
  });
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<"budget_exceeded" | "failed" | null>(null);
  const [pending, startTransition] = useTransition();
  const started = useRef(false);

  function suggest() {
    setError(null);
    startTransition(async () => {
      const result = await suggestRecipesAction(filters);
      if (result.ok) {
        setDirty(false);
        router.refresh();
      } else {
        setError(result.error === "budget_exceeded" ? result.error : "failed");
      }
    });
  }

  useEffect(() => {
    if (autoStart && !started.current && ideas.length === 0) {
      started.current = true;
      suggest();
    }
    // Runs once on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function update(change: Partial<IdeaFilters>) {
    setFilters((current) => ({ ...current, ...change }));
    setDirty(true);
  }

  const chip = (label: string, selected: boolean, onClick: () => void) => (
    <ChipButton
      key={label}
      variant={selected ? "selected" : "default"}
      aria-pressed={selected}
      onClick={onClick}
      disabled={pending}
    >
      {label}
    </ChipButton>
  );

  return (
    <>
      <header className="flex min-h-14 items-center gap-3 px-5 py-2 md:px-7 md:pt-7 xl:px-10 xl:pt-8">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-caption text-ink-muted font-medium">{eyebrow}</p>
          <h1 className="font-display text-h1 xl:text-display font-bold">
            {title}
          </h1>
        </div>
        {ideas.length > 0 && (
          <button
            type="button"
            aria-label={strings.refresh}
            disabled={pending}
            onClick={suggest}
            className="bg-cream flex rounded-full p-2.5 disabled:opacity-60"
          >
            <MaskIcon
              name="refresh"
              size={20}
              className={pending ? "animate-spin" : ""}
            />
          </button>
        )}
      </header>
      {nav}
      <div className="flex flex-col gap-3.5 px-5 pt-3.5 pb-6 md:px-7 xl:px-10">
        <div
          role="group"
          aria-label={strings.filters}
          className="flex flex-wrap gap-2"
        >
          {([15, 30, 60] as const).map((time) =>
            chip(strings[`time${time}`], filters.time === time, () =>
              update({ time: filters.time === time ? null : time }),
            ),
          )}
          {(["comfort", "light"] as const).map((mood) =>
            chip(strings[mood], filters.mood === mood, () =>
              update({ mood: filters.mood === mood ? null : mood }),
            ),
          )}
          {chip(strings.have, filters.stock === "have", () =>
            update({ stock: "have" }),
          )}
          {chip(strings.fewMissing, filters.stock === "few_missing", () =>
            update({ stock: "few_missing" }),
          )}
        </div>

        {error && (
          <p role="alert" className="text-small text-tomato">
            {strings.errors[error]}
          </p>
        )}

        {pending ? (
          <p
            role="status"
            className="bg-basil-soft text-basil text-small flex items-center gap-2.5 rounded-2xl p-3"
          >
            <MaskIcon name="sparkle" size={20} className="animate-pulse" />
            {strings.working}
          </p>
        ) : ideas.length === 0 || dirty ? (
          <div className="flex flex-col gap-3 md:max-w-[480px]">
            {ideas.length === 0 && (
              <p className="text-body text-ink-muted">{strings.empty}</p>
            )}
            <Button onClick={suggest}>
              {ideas.length === 0 ? strings.suggest : strings.suggestAgain}
            </Button>
          </div>
        ) : null}

        {ideas.length > 0 && (
          <div className="flex flex-col gap-3.5 md:grid md:grid-cols-2 md:items-start md:gap-4 xl:grid-cols-3 xl:gap-5">
            {ideas.map((idea, index) => (
              <RecipeCard
                key={idea.id}
                recipe={idea}
                index={index}
                lang={lang}
                strings={strings.card}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
