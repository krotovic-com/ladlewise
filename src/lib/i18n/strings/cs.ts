/**
 * Czech UI strings, the source of truth for `ui.*` keys. They are written to
 * the `translations` table with origin `seed` on every migrate run. Rows that
 * were edited later (origin `user`) are left alone.
 */
export const cs = {
  "ui.app.name": "Ladlewise",
  "ui.app.tagline":
    "Vaříte z toho, co máte doma. AI hlídá zásoby, navrhne recept a provede vás vařením krok za krokem.",
  "ui.home.coming_soon":
    "Brzy tu najdete své zásoby, recepty a nákupní seznam.",
  "ui.home.greeting": "Dobrý den, {name}!",
  "ui.common.loading": "Načítání…",
} as const;

export type UiKey = keyof typeof cs;
export const SOURCE_LANG = "cs";
