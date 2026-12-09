import { describe, expect, it } from "vitest";
import {
  formatEur,
  formatMonthName,
  interpolate,
  pluralCategory,
} from "./format";

describe("interpolate", () => {
  it("returns the template when there are no params", () => {
    expect(interpolate("Ahoj")).toBe("Ahoj");
  });

  it("replaces named placeholders", () => {
    expect(interpolate("Dobrý den, {name}!", { name: "Lukáši" })).toBe(
      "Dobrý den, Lukáši!",
    );
  });

  it("formats numbers and keeps unknown placeholders", () => {
    expect(interpolate("{count} položek, {missing}", { count: 3 })).toBe(
      "3 položek, {missing}",
    );
  });
});

describe("Czech number and date formats", () => {
  it("formats euros like the design", () => {
    expect(formatEur(3.2, "cs").replace(/\s/g, " ")).toBe("3,20 €");
    expect(formatEur(10, "cs").replace(/\s/g, " ")).toBe("10 €");
  });

  it("names the month in the nominative, capitalized", () => {
    expect(
      formatMonthName(new Date("2026-12-09T12:00:00Z"), "cs", "Europe/Prague"),
    ).toBe("Prosinec");
  });

  it("picks Czech plural categories", () => {
    expect([1, 2, 5].map((n) => pluralCategory(n, "cs"))).toEqual([
      "one",
      "few",
      "other",
    ]);
  });
});
