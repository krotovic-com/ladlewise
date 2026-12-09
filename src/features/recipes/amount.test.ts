import { describe, expect, it } from "vitest";
import { formatAmount, roundAmount, type UnitStrings } from "./amount";

const units: UnitStrings = {
  g: "g",
  kg: "kg",
  ml: "ml",
  l: "l",
  pcs: "ks",
  tsp: { one: "lžička", few: "lžičky", other: "lžiček" },
  tbsp: { one: "lžíce", few: "lžíce", other: "lžic" },
  pinch: "špetka",
  to_taste: "podle chuti",
};

describe("formatAmount", () => {
  it("formats metric amounts in Czech", () => {
    expect(
      formatAmount({ amount: 300, unit: "g", note: "" }, 1, "cs", units),
    ).toBe("300 g");
    expect(
      formatAmount({ amount: 1.5, unit: "l", note: "" }, 1, "cs", units),
    ).toBe("1,5 l");
    expect(
      formatAmount({ amount: 2, unit: "tbsp", note: "" }, 1, "cs", units),
    ).toBe("2 lžíce");
    expect(
      formatAmount({ amount: 5, unit: "tsp", note: "" }, 1, "cs", units),
    ).toBe("5 lžiček");
    expect(
      formatAmount({ amount: 1, unit: "pcs", note: "větší" }, 1, "cs", units),
    ).toBe("1 ks, větší");
  });

  it("falls back to the note and handles pinch and to taste", () => {
    expect(
      formatAmount(
        { amount: null, unit: null, note: "2 hrsti" },
        2,
        "cs",
        units,
      ),
    ).toBe("2 hrsti");
    expect(
      formatAmount(
        { amount: null, unit: "to_taste", note: "" },
        1,
        "cs",
        units,
      ),
    ).toBe("podle chuti");
    expect(
      formatAmount({ amount: 1, unit: "pinch", note: "" }, 3, "cs", units),
    ).toBe("špetka");
  });

  it("scales and rounds for other servings", () => {
    expect(
      formatAmount({ amount: 300, unit: "g", note: "" }, 1.5, "cs", units),
    ).toBe("450 g");
    expect(
      formatAmount({ amount: 1, unit: "pcs", note: "" }, 0.5, "cs", units),
    ).toBe("0,5 ks");
    expect(
      formatAmount({ amount: 1, unit: "tbsp", note: "" }, 1.5, "cs", units),
    ).toBe("1,5 lžíce");
  });
});

describe("roundAmount", () => {
  it("rounds grams to tens or fives", () => {
    expect(roundAmount(133.3, "g")).toBe(130);
    expect(roundAmount(53, "g")).toBe(55);
    expect(roundAmount(0.2, "g")).toBe(1);
  });
});
