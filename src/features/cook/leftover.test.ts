import { describe, expect, it } from "vitest";
import { leftAfter, parseAmount, usedStep } from "./leftover";
import { ingredientsInStep } from "./step-ingredients";
import { formatClock } from "./use-cooking";

describe("leftAfter", () => {
  it("subtracts in the same unit family", () => {
    expect(leftAfter("cca 500 g", 300, "g")).toBe("cca 200 g");
    expect(leftAfter("1 kg", 160, "g")).toBe("840 g");
    expect(leftAfter("2 l", 0.5, "l")).toBe("1,5 l");
    expect(leftAfter("3 ks", 1, "pcs")).toBe("2 ks");
    expect(leftAfter("1,5 kg", 200, "g")).toBe("1,3 kg");
  });

  it("returns empty when nothing is left", () => {
    expect(leftAfter("300 g", 300, "g")).toBe("");
    expect(leftAfter("200 ml", 250, "ml")).toBe("");
  });

  it("gives up when it cannot tell", () => {
    expect(leftAfter("1 balení", 100, "g")).toBeNull();
    expect(leftAfter("500 g", 2, "tbsp")).toBeNull();
    expect(leftAfter("500 g", 100, "ml")).toBeNull();
    expect(leftAfter("500 g", null, null)).toBeNull();
  });

  it("reads loose quantities", () => {
    expect(parseAmount("asi 1,5 l")).toEqual({
      value: 1500,
      base: "ml",
      prefix: "asi ",
    });
    expect(parseAmount("6 ks vajec")?.value).toBe(6);
    expect(parseAmount("půlka")).toBeNull();
  });

  it("steps used amounts in round numbers", () => {
    expect(usedStep(160, "g")).toBe(15);
    expect(usedStep(300, "g")).toBe(30);
    expect(usedStep(20, "ml")).toBe(5);
    expect(usedStep(1, "pcs")).toBe(0.5);
  });
});

describe("ingredientsInStep", () => {
  const ingredients = [
    { name: "Kuřecí prsa" },
    { name: "Cibule" },
    { name: "Parmazán" },
    { name: "Rýže arborio" },
  ];
  it("matches Czech word forms", () => {
    expect(
      ingredientsInStep("Přidej kuře a opékej ho dozlatova.", ingredients),
    ).toEqual([{ name: "Kuřecí prsa" }]);
    expect(
      ingredientsInStep("Osmahni cibuli, pak přisyp rýži.", ingredients),
    ).toEqual([{ name: "Cibule" }, { name: "Rýže arborio" }]);
    expect(
      ingredientsInStep("Vmíchej parmazánem posypané…", ingredients),
    ).toEqual([{ name: "Parmazán" }]);
    expect(ingredientsInStep("Podávej.", ingredients)).toEqual([]);
  });
});

describe("formatClock", () => {
  it("formats minutes and hours", () => {
    expect(formatClock(360)).toBe("06:00");
    expect(formatClock(59)).toBe("00:59");
    expect(formatClock(3725)).toBe("1:02:05");
  });
});
