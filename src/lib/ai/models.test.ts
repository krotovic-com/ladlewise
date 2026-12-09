import { describe, expect, it } from "vitest";
import { AI_USE_CASES } from "@/lib/db/json-types";
import { effectiveModels, modelForUseCase, USE_CASE_SLOT } from "./models";

describe("model choices", () => {
  it("defaults to Sonnet, and Haiku for text", () => {
    expect(effectiveModels({})).toEqual({
      vision: "claude-sonnet-5-5",
      recipes: "claude-sonnet-5-5",
      cook_chat: "claude-sonnet-5-5",
      text: "claude-haiku-5-5",
    });
  });

  it("maps every use case to a slot", () => {
    for (const useCase of AI_USE_CASES) {
      expect(USE_CASE_SLOT[useCase]).toBeDefined();
    }
  });

  it("uses the household's choice and ignores unknown models", () => {
    expect(
      modelForUseCase({ vision: "claude-opus-5-5" }, "equipment_photo"),
    ).toBe("claude-opus-5-5");
    expect(modelForUseCase({ text: "gpt-9" }, "text_parsing")).toBe(
      "claude-haiku-5-5",
    );
  });
});
