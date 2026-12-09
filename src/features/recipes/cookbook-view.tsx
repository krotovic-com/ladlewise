"use client";

import Link from "next/link";
import { useState } from "react";
import { ChipButton } from "@/components/ui/chip";
import { MaskIcon } from "@/components/ui/mask-icon";
import { formatDuration } from "./meta";
import { HERO_GRADIENTS } from "./recipe-card";
import type { RecipeCard } from "./server/recipes";
import type { CookbookStrings } from "./strings";

type Filter = "all" | "favourites" | "quick" | "web";

function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** Saved recipes (Figma frame 09): search, filters and the list. */
export function CookbookView({
  recipes,
  lang,
  strings,
}: {
  recipes: RecipeCard[];
  lang: string;
  strings: CookbookStrings;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const shown = recipes.filter((recipe) => {
    if (query && !normalize(recipe.title).includes(normalize(query))) {
      return false;
    }
    if (filter === "favourites") return (recipe.rating ?? 0) >= 4;
    if (filter === "quick") return (recipe.totalMinutes ?? 999) <= 30;
    if (filter === "web") return recipe.source === "url";
    return true;
  });

  const rating = new Intl.NumberFormat(lang, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <div className="flex flex-col gap-3.5 px-5 pt-3.5 pb-6 md:px-7 xl:px-10">
      <div className="flex flex-col gap-3.5 md:flex-row md:items-center md:gap-4">
        <label className="border-line flex items-center gap-2.5 rounded-md border px-3.5 py-3 md:w-[320px] xl:w-[360px]">
          <MaskIcon name="search" size={18} className="text-ink-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={strings.search}
            aria-label={strings.search}
            className="text-body placeholder:text-ink-muted flex-1 bg-transparent outline-none"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["all", strings.all],
              ["favourites", strings.favourites],
              ["quick", strings.quick],
              ["web", strings.web],
            ] as const
          ).map(([value, label]) => (
            <ChipButton
              key={value}
              variant={filter === value ? "selected" : "default"}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {label}
            </ChipButton>
          ))}
        </div>
      </div>

      <Link
        href="/recipes/import"
        className="bg-basil-soft text-basil flex items-center gap-3 rounded-2xl p-3 md:w-[420px]"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white">
          <MaskIcon name="link" size={18} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-small font-semibold">
            {strings.importTitle}
          </span>
          <span className="text-caption font-medium">{strings.importBody}</span>
        </span>
        <MaskIcon name="chev" size={18} />
      </Link>

      {recipes.length === 0 ? (
        <p className="text-body text-ink-muted">{strings.empty}</p>
      ) : shown.length === 0 ? (
        <p className="text-body text-ink-muted">{strings.noMatch}</p>
      ) : (
        <ul className="flex flex-col md:grid md:grid-cols-2 md:gap-3 xl:grid-cols-4 xl:gap-4">
          {shown.map((recipe, index) => {
            const meta = [
              recipe.totalMinutes
                ? formatDuration(recipe.totalMinutes, lang, strings.meta)
                : null,
              recipe.tweak
                ? strings.meta.tweaked.replace("{tweak}", recipe.tweak)
                : recipe.source === "url"
                  ? strings.meta.fromWeb
                  : recipe.cookedCount > 0
                    ? strings.meta.cooked.replace(
                        "{count}",
                        String(recipe.cookedCount),
                      )
                    : null,
            ].filter(Boolean);
            return (
              <li key={recipe.id}>
                <Link
                  href={`/recipes/${recipe.id}`}
                  className="md:border-line flex items-center gap-3 py-2.5 md:h-full md:overflow-hidden md:rounded-[20px] md:border md:p-0 xl:flex-col xl:items-stretch"
                >
                  <span
                    aria-hidden
                    className={`flex size-16 shrink-0 items-center justify-center rounded-md bg-gradient-to-r md:h-full md:min-h-24 md:w-24 md:rounded-none xl:h-[120px] xl:w-full ${HERO_GRADIENTS[index % HERO_GRADIENTS.length]}`}
                  >
                    <MaskIcon name="utensils" size={22} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1 md:py-3 md:pr-4 xl:p-4 xl:pt-1">
                    <span className="text-body font-semibold">
                      {recipe.title}
                    </span>
                    {meta.length > 0 && (
                      <span className="text-small text-ink-muted">
                        {meta.join(" · ")}
                      </span>
                    )}
                    {recipe.rating != null && (
                      <span className="text-small flex items-center gap-1 font-semibold">
                        <MaskIcon
                          name="star"
                          size={14}
                          className="text-mustard"
                        />
                        {rating.format(recipe.rating)}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
