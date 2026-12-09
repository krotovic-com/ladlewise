import { describe, expect, it } from "vitest";
import { costEur, costUsd } from "./pricing";

const usage = (input: number, output: number, read = 0, write = 0) => ({
  inputTokens: input,
  outputTokens: output,
  cacheReadTokens: read,
  cacheWriteTokens: write,
});

describe("pricing", () => {
  it("prices Sonnet 5.5 per million tokens", () => {
    expect(costUsd("claude-sonnet-5-5", usage(1_000_000, 0))).toBeCloseTo(2);
    expect(costUsd("claude-sonnet-5-5", usage(0, 1_000_000))).toBeCloseTo(10);
  });

  it("prices cache reads and writes", () => {
    expect(
      costUsd("claude-sonnet-5-5", usage(0, 0, 1_000_000, 1_000_000)),
    ).toBeCloseTo(0.1 + 2.5);
  });

  it("prices Haiku 5.5 and dated model ids", () => {
    expect(
      costUsd("claude-haiku-5-5-20261001", usage(1_000_000, 1_000_000)),
    ).toBeCloseTo(0.6);
  });

  it("bills unknown models at the highest known price", () => {
    expect(costUsd("claude-mystery", usage(1_000_000, 0))).toBeCloseTo(4);
  });

  it("converts to EUR", () => {
    expect(costEur("claude-opus-5-5", usage(0, 1_000_000), 0.5)).toBeCloseTo(
      10,
    );
  });
});
