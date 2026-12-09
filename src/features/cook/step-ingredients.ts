/**
 * Recipe ingredients a step mentions, found by word stems so Czech case
 * endings still match: "Kuřecí prsa" matches "kuře", "Cibule" matches
 * "cibuli".
 */
export function ingredientsInStep<T extends { name: string }>(
  text: string,
  ingredients: T[],
): T[] {
  const words = text
    .toLocaleLowerCase("cs")
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
  return ingredients.filter((ingredient) => {
    const stems = ingredient.name
      .toLocaleLowerCase("cs")
      .split(/[^\p{L}]+/u)
      .filter((w) => w.length >= 4)
      // Short words lose one letter ("rýže" → "rýž"), longer ones two.
      .map((w) => w.slice(0, w.length <= 5 ? w.length - 1 : w.length - 2));
    return stems.some((stem) => words.some((w) => w.startsWith(stem)));
  });
}
