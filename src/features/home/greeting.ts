/** Part of the day in the home time zone: morning before 10, evening from 18. */
export function partOfDay(
  timeZone: string,
  now = new Date(),
): "morning" | "day" | "evening" {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone,
    }).format(now),
  );
  if (hour >= 4 && hour < 10) return "morning";
  if (hour >= 10 && hour < 18) return "day";
  return "evening";
}

/** "Úterý 8. prosince" */
export function longDate(lang: string, timeZone: string, now = new Date()) {
  const text = new Intl.DateTimeFormat(lang, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone,
  }).format(now);
  return text.charAt(0).toLocaleUpperCase(lang) + text.slice(1);
}
