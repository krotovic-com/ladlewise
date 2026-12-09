import { describe, expect, it } from "vitest";
import { interpolate } from "./format";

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
