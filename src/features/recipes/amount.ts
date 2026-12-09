import { pluralCategory } from "@/lib/i18n/format";

export const UNITS = [
  "g",
  "kg",
  "ml",
  "l",
  "pcs",
  "tsp",
  "tbsp",
  "pinch",
  "to_taste",
] as const;
export type Unit = (typeof UNITS)[number];

/** Unit labels; counted units have one/few/other forms. */
export type UnitStrings = {
  g: string;
  kg: string;
  ml: string;
  l: string;
  pcs: string;
  tsp: Record<"one" | "few" | "other", string>;
  tbsp: Record<"one" | "few" | "other", string>;
  pinch: string;
  to_taste: string;
};

/** Rounds a scaled amount to something a cook would measure. */
export function roundAmount(amount: number, unit: Unit | null): number {
  if (unit === "g" || unit === "ml") {
    if (amount >= 100) return Math.round(amount / 10) * 10;
    if (amount >= 20) return Math.round(amount / 5) * 5;
    return Math.max(1, Math.round(amount));
  }
  // Pieces and spoons: halves are fine.
  return Math.max(0.5, Math.round(amount * 2) / 2);
}

/**
 * "300 g", "2 lžíce", "1,5 l", "špetka", or the free-text note when the
 * recipe gives no metric amount. `scale` is wanted servings / base servings.
 */
export function formatAmount(
  ingredient: { amount: number | null; unit: Unit | null; note: string },
  scale: number,
  lang: string,
  units: UnitStrings,
): string {
  const { amount, unit, note } = ingredient;
  if (unit === "pinch" || unit === "to_taste") {
    return [units[unit], note].filter(Boolean).join(", ");
  }
  if (amount == null) return note;
  const value = scale === 1 ? amount : roundAmount(amount * scale, unit);
  const number = new Intl.NumberFormat(lang, {
    maximumFractionDigits: unit === "kg" || unit === "l" ? 2 : 1,
  }).format(value);
  let label = "";
  if (unit === "tsp" || unit === "tbsp") {
    label =
      units[unit][
        Number.isInteger(value) ? pluralCategory(value, lang) : "few"
      ];
  } else if (unit) {
    label = units[unit];
  }
  return [label ? `${number} ${label}` : number, note]
    .filter(Boolean)
    .join(", ");
}
