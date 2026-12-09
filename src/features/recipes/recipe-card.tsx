import Link from "next/link";
import { MaskIcon } from "@/components/ui/mask-icon";
import { recipeMeta } from "./meta";
import type { RecipeCard as Card } from "./server/recipes";
import type { CardStrings } from "./strings";

/** Gradients for the photo placeholder, picked by position. */
export const HERO_GRADIENTS = [
  "from-turmeric to-mustard",
  "from-tomato-soft to-turmeric",
  "from-cream to-mustard",
  "from-basil-soft to-cream",
];

/** An AI idea (Figma frame 07). */
export function RecipeCard({
  recipe,
  index,
  lang,
  strings,
}: {
  recipe: Card;
  index: number;
  lang: string;
  strings: CardStrings;
}) {
  const missing = recipe.missing.map((m) =>
    m.optional ? strings.canSkip.replace("{name}", m.name) : m.name,
  );
  return (
    <Link
      href={`/recipes/${recipe.id}`}
      className="border-line flex flex-col overflow-hidden rounded-[20px] border bg-white"
    >
      <span
        aria-hidden
        className={`flex h-[120px] items-center justify-center bg-gradient-to-r ${HERO_GRADIENTS[index % HERO_GRADIENTS.length]}`}
      >
        <MaskIcon name="utensils" size={40} />
      </span>
      <span className="flex flex-col gap-2 p-4">
        <span className="font-display text-h2 font-semibold">
          {recipe.title}
        </span>
        <span className="text-small text-ink-muted flex items-center gap-1.5">
          <MaskIcon name="clock" size={14} />
          {recipeMeta(recipe, lang, strings.meta)}
        </span>
        {recipe.uses.length > 0 && (
          <span className="bg-basil-soft text-basil text-small flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 font-semibold">
            <MaskIcon name="sparkle" size={14} />
            <span className="flex-1">
              {strings.uses.replace("{items}", recipe.uses.join(", "))}
            </span>
          </span>
        )}
        {missing.length > 0 && (
          <span className="bg-tomato-soft text-tomato text-small flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 font-semibold">
            <MaskIcon name="cart" size={14} />
            <span className="flex-1">
              {strings.missing.replace("{items}", missing.join(", "))}
            </span>
          </span>
        )}
      </span>
    </Link>
  );
}
