/**
 * Steps the first number in a loose quantity: "6 ks" → "5 ks",
 * "cca 500 g" → "cca 450 g". Returns null when there is no number.
 */
export function stepQuantity(
  quantity: string,
  direction: 1 | -1,
): string | null {
  const match = /\d+(?:[.,]\d+)?/.exec(quantity);
  if (!match) return null;
  const value = Number(match[0].replace(",", "."));
  const step = value >= 100 ? 50 : value >= 20 ? 5 : 1;
  const next = Math.max(0, Math.round((value + direction * step) * 10) / 10);
  const text = String(next).replace(".", ",");
  return (
    quantity.slice(0, match.index) +
    text +
    quantity.slice(match.index + match[0].length)
  );
}
