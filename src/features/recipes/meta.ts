import { pluralCategory } from "@/lib/i18n/format";
import type { Difficulty } from "./server/recipes";

type Meta = {
  minutes: string;
  hours: string;
  difficulty: Record<Difficulty, string>;
  servings: Record<"one" | "few" | "other", string>;
};

/** "35 min", "1,5 h". */
export function formatDuration(minutes: number, lang: string, strings: Meta) {
  if (minutes < 90) return strings.minutes.replace("{count}", String(minutes));
  const hours = new Intl.NumberFormat(lang, {
    maximumFractionDigits: 1,
  }).format(Math.round((minutes / 60) * 2) / 2);
  return strings.hours.replace("{count}", hours);
}

export function formatServings(count: number, lang: string, strings: Meta) {
  return strings.servings[pluralCategory(count, lang)].replace(
    "{count}",
    String(count),
  );
}

/** "35 min · Snadné · 2 porce" */
export function recipeMeta(
  recipe: {
    totalMinutes: number | null;
    difficulty: Difficulty | null;
    servings: number;
  },
  lang: string,
  strings: Meta,
): string {
  return [
    recipe.totalMinutes
      ? formatDuration(recipe.totalMinutes, lang, strings)
      : null,
    recipe.difficulty ? strings.difficulty[recipe.difficulty] : null,
    formatServings(recipe.servings, lang, strings),
  ]
    .filter(Boolean)
    .join(" · ");
}
