import { describe, expect, it } from "vitest";
import { addDays, daysBetween, isIsoDate, todayIn } from "./dates";

describe("dates", () => {
  it("uses the household's calendar day", () => {
    // 23:30 UTC on Dec 31 is already Jan 1 in Prague.
    const now = new Date("2026-12-31T23:30:00Z");
    expect(todayIn("Europe/Prague", now)).toBe("2027-01-01");
    expect(todayIn("UTC", now)).toBe("2026-12-31");
  });

  it("adds and counts days across months", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(daysBetween("2027-01-02", "2026-12-30")).toBe(-3);
  });

  it("validates ISO dates", () => {
    expect(isIsoDate("2026-12-09")).toBe(true);
    expect(isIsoDate("9. 12. 2026")).toBe(false);
  });
});
