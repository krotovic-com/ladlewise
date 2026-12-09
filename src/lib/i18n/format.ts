export type TranslateParams = Record<string, string | number>;

/** Replaces `{name}` placeholders. Unknown placeholders are kept as they are. */
export function interpolate(
  template: string,
  params?: TranslateParams,
): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : match,
  );
}

/** "3,20 €", or "10 €" for whole amounts. */
export function formatEur(amount: number, lang: string): string {
  const whole = Math.abs(amount - Math.round(amount)) < 0.005;
  return new Intl.NumberFormat(lang, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(amount);
}

/** "Prosinec": the month's standalone name, capitalized. */
export function formatMonthName(date: Date, lang: string, timeZone: string) {
  const name = new Intl.DateTimeFormat(lang, { month: "long", timeZone })
    .format(date)
    .replace(/^\p{Ll}/u, (c) => c.toLocaleUpperCase(lang));
  return name;
}

/** CLDR plural category for count-based keys: one, few or other. */
export function pluralCategory(
  count: number,
  lang: string,
): "one" | "few" | "other" {
  const category = new Intl.PluralRules(lang).select(count);
  return category === "one" || category === "few" ? category : "other";
}
