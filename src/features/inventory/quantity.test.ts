import { describe, expect, it } from "vitest";
import { addQuantities, stepQuantity } from "./quantity";

describe("stepQuantity", () => {
  it("steps pieces by one and grams by 50", () => {
    expect(stepQuantity("6 ks", -1)).toBe("5 ks");
    expect(stepQuantity("cca 500 g", 1)).toBe("cca 550 g");
    expect(stepQuantity("asi 1,5 l", 1)).toBe("asi 2,5 l");
    expect(stepQuantity("25 dkg", -1)).toBe("20 dkg");
  });

  it("never goes below zero and ignores text without numbers", () => {
    expect(stepQuantity("0 ks", -1)).toBe("0 ks");
    expect(stepQuantity("půlka", 1)).toBeNull();
  });
});

describe("addQuantities", () => {
  it("adds amounts with the same unit", () => {
    expect(addQuantities("asi 1 l", "asi 1 l")).toBe("asi 2 l");
    expect(addQuantities("6 ks", "4 ks")).toBe("10 ks");
    expect(addQuantities("cca 500 g", "250 g")).toBe("cca 750 g");
    expect(addQuantities("1,5 l", "1 l")).toBe("2,5 l");
    expect(addQuantities("3", "2")).toBe("5");
  });

  it("joins what it cannot add", () => {
    expect(addQuantities("půlka", "1 l")).toBe("půlka + 1 l");
    expect(addQuantities("500 g", "1 kg")).toBe("500 g + 1 kg");
    expect(addQuantities("", "2 ks")).toBe("2 ks");
    expect(addQuantities("2 ks", "")).toBe("2 ks");
  });
});
