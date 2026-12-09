/**
 * Translation keys for data texts. Keys are derived from ids, so tables
 * need no key columns and no foreign keys into `translations`.
 */
export const textKeys = {
  ingredientName: (ingredientId: string) => `ingredient.${ingredientId}.name`,
  recipeTitle: (recipeId: string) => `recipe.${recipeId}.title`,
  recipeIntro: (recipeId: string) => `recipe.${recipeId}.intro`,
  recipeStep: (recipeId: string, position: number) =>
    `recipe.${recipeId}.step.${position}`,
  recipeIngredientNote: (recipeId: string, position: number) =>
    `recipe.${recipeId}.ingredient.${position}.note`,
  /** Prefix for LIKE queries over every text of a recipe. */
  recipePrefix: (recipeId: string) => `recipe.${recipeId}.`,
} as const;
