import { describe, expect, it } from "vitest";
import { expiryLabel, isUseSoon } from "./expiry";

const strings = {
  expired: "prošlé",
  today: "dnes",
  tomorrow: "zítra",
  daysFew: "{count} dny",
  daysOther: "{count} dní",
  inDaysFew: "za {count} dny",
  inDaysOther: "za {count} dní",
  until: "do {date}",
  long: "dlouho",
};
const today = "2026-12-08";
const label = (date: string | null, style?: "list" | "review") =>
  expiryLabel(date, today, "cs", strings, style);

describe("expiry labels", () => {
  it("matches the inventory list in the design", () => {
    expect(label("2026-12-09")).toEqual({ text: "zítra", warning: true });
    expect(label("2026-12-10")).toEqual({ text: "2 dny", warning: true });
    expect(label("2026-12-11")).toEqual({ text: "3 dny", warning: true });
    expect(label("2026-12-15")).toEqual({ text: "15. 12.", warning: false });
    expect(label("2026-12-07")?.text).toBe("prošlé");
    expect(label(null)).toBeNull();
  });

  it("matches the review screen in the design", () => {
    expect(label("2026-12-11", "review")?.text).toBe("za 3 dny");
    expect(label("2026-12-22", "review")?.text).toBe("do 22. 12.");
    expect(label("2027-06-01", "review")?.text).toBe("dlouho");
  });

  it("counts items within 3 days as use soon", () => {
    expect(isUseSoon("2026-12-11", today)).toBe(true);
    expect(isUseSoon("2026-12-12", today)).toBe(false);
    expect(isUseSoon(null, today)).toBe(false);
  });
});
