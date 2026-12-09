import { describe, expect, it } from "vitest";
import { longDate, partOfDay } from "./greeting";

describe("partOfDay", () => {
  it("uses the home time zone", () => {
    // 07:30 UTC is 08:30 in Prague in winter.
    expect(partOfDay("Europe/Prague", new Date("2026-12-08T07:30:00Z"))).toBe(
      "morning",
    );
    expect(partOfDay("Europe/Prague", new Date("2026-12-08T12:00:00Z"))).toBe(
      "day",
    );
    expect(partOfDay("Europe/Prague", new Date("2026-12-08T18:30:00Z"))).toBe(
      "evening",
    );
    expect(partOfDay("Europe/Prague", new Date("2026-12-08T01:00:00Z"))).toBe(
      "evening",
    );
  });
});

describe("longDate", () => {
  it("writes the day in Czech with a capital letter", () => {
    expect(
      longDate("cs", "Europe/Prague", new Date("2026-12-08T12:00:00Z")),
    ).toBe("Úterý 8. prosince");
  });
});
