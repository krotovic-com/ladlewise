import type { Unit } from "@/features/recipes/amount";

type Base = "g" | "ml" | "pcs";

const TO_BASE: Partial<Record<Unit | "ks", [Base, number]>> = {
  g: ["g", 1],
  kg: ["g", 1000],
  ml: ["ml", 1],
  l: ["ml", 1000],
  pcs: ["pcs", 1],
  ks: ["pcs", 1],
};

/** "cca 500 g" → { value: 500, base: "g" }; null when there is no amount. */
export function parseAmount(
  quantity: string,
): { value: number; base: Base; prefix: string } | null {
  const match = /(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|ks)(?![\p{L}])/iu.exec(
    quantity,
  );
  if (!match) return null;
  const [factorBase, factor] = TO_BASE[match[2]!.toLowerCase() as "g"]!;
  return {
    value: Number(match[1]!.replace(",", ".")) * factor,
    base: factorBase,
    prefix: quantity.slice(0, match.index),
  };
}

function format(value: number, base: Base): string {
  const nice = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
  if (base === "pcs") return `${nice(value)} ks`;
  if (value >= 1000)
    return `${nice(value / 1000)} ${base === "g" ? "kg" : "l"}`;
  return `${nice(value)} ${base}`;
}

/**
 * What is left of an inventory quantity after using `amount` `unit`:
 * a new quantity text, "" when nothing is left, or null when it cannot be
 * worked out (the units differ or the quantity has no number).
 */
export function leftAfter(
  have: string,
  amount: number | null,
  unit: Unit | null,
): string | null {
  if (amount == null || !unit) return null;
  const used = TO_BASE[unit];
  const current = parseAmount(have);
  if (!used || !current || current.base !== used[0]) return null;
  const left = current.value - amount * used[1];
  if (left <= 0) return "";
  return `${current.prefix}${format(left, current.base)}`;
}

/** Step size for the "used" stepper: about a tenth, in round numbers. */
export function usedStep(amount: number, unit: Unit | null): number {
  if (unit === "pcs" || unit === "tsp" || unit === "tbsp") return 0.5;
  if (unit === "kg" || unit === "l") return 0.1;
  return Math.max(5, Math.round(amount / 10 / 5) * 5);
}
