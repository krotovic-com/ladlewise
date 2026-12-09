import { daysBetween } from "@/lib/dates";
import { pluralCategory } from "@/lib/i18n/format";

/** Items that expire within this many days are "use soon". */
export const USE_SOON_DAYS = 3;
/** Beyond this, the review screen just says "keeps long". */
const LONG_DAYS = 60;

export type ExpiryStrings = {
  expired: string;
  today: string;
  tomorrow: string;
  daysFew: string;
  daysOther: string;
  inDaysFew: string;
  inDaysOther: string;
  until: string;
  long: string;
};

export function isUseSoon(expiresOn: string | null, today: string): boolean {
  return expiresOn !== null && daysBetween(today, expiresOn) <= USE_SOON_DAYS;
}

function shortDate(date: string, lang: string): string {
  // "15. 12." in Czech.
  return new Intl.DateTimeFormat(lang, {
    day: "numeric",
    month: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

function interpolate(template: string, values: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => values[k] ?? m);
}

/**
 * Expiry chip text. "list" style: zítra, 2 dny, 15. 12.
 * "review" style: zítra, za 3 dny, do 15. 12., dlouho.
 */
export function expiryLabel(
  expiresOn: string | null,
  today: string,
  lang: string,
  strings: ExpiryStrings,
  style: "list" | "review" = "list",
): { text: string; warning: boolean } | null {
  if (!expiresOn) return null;
  const days = daysBetween(today, expiresOn);
  const warning = days <= USE_SOON_DAYS;
  if (days < 0) return { text: strings.expired, warning };
  if (days === 0) return { text: strings.today, warning };
  if (days === 1) return { text: strings.tomorrow, warning };
  if (warning) {
    const few = pluralCategory(days, lang) === "few";
    const template =
      style === "review"
        ? few
          ? strings.inDaysFew
          : strings.inDaysOther
        : few
          ? strings.daysFew
          : strings.daysOther;
    return { text: interpolate(template, { count: String(days) }), warning };
  }
  if (style === "review" && days > LONG_DAYS) {
    return { text: strings.long, warning };
  }
  const date = shortDate(expiresOn, lang);
  return {
    text: style === "review" ? interpolate(strings.until, { date }) : date,
    warning,
  };
}
