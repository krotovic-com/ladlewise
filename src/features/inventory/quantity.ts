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

const AMOUNT = /^(.*?)(\d+(?:[.,]\d+)?)\s*(\S*)\s*$/;

/**
 * Adds a newly found quantity to what is at home: "asi 1 l" + "asi 1 l" →
 * "asi 2 l", "6 ks" + "4 ks" → "10 ks". Different units or words are joined:
 * "půlka" + "1 l" → "půlka + 1 l".
 */
export function addQuantities(have: string, found: string): string {
  const a = have.trim();
  const b = found.trim();
  if (!a) return b;
  if (!b) return a;
  const x = AMOUNT.exec(a);
  const y = AMOUNT.exec(b);
  if (x && y && x[3].toLowerCase() === y[3].toLowerCase()) {
    const sum = Number(x[2].replace(",", ".")) + Number(y[2].replace(",", "."));
    const text = String(Math.round(sum * 10) / 10).replace(".", ",");
    return `${x[1]}${text}${x[3] ? ` ${x[3]}` : ""}`;
  }
  return `${a} + ${b}`;
}
