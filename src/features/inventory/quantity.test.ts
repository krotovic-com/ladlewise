import { describe, expect, it } from "vitest";
import { stepQuantity } from "./quantity";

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
