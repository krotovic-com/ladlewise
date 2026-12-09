/** Anthropic list prices in USD per million tokens. */
type Price = { input: number; output: number; cacheRead: number };

const PRICES: { prefix: string; price: Price }[] = [
  {
    prefix: "claude-opus-5-5",
    price: { input: 4, output: 20, cacheRead: 0.2 },
  },
  {
    prefix: "claude-sonnet-5-5",
    price: { input: 2, output: 10, cacheRead: 0.1 },
  },
  {
    prefix: "claude-haiku-5-5",
    price: { input: 0.1, output: 0.5, cacheRead: 0.01 },
  },
];

// Unknown models (e.g. a server-side fallback) are billed at the highest
// price we know, so the spend cap errs on the safe side.
const FALLBACK_PRICE = PRICES[0].price;

/** 5-minute cache writes cost 1.25x the input price. */
const CACHE_WRITE_MULTIPLIER = 1.25;

export type TokenUsage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
};

export function priceFor(model: string): Price {
  return (
    PRICES.find((p) => model.startsWith(p.prefix))?.price ?? FALLBACK_PRICE
  );
}

export function costUsd(model: string, usage: TokenUsage): number {
  const price = priceFor(model);
  return (
    (usage.inputTokens * price.input +
      usage.outputTokens * price.output +
      usage.cacheReadTokens * price.cacheRead +
      usage.cacheWriteTokens * price.input * CACHE_WRITE_MULTIPLIER) /
    1_000_000
  );
}

export function costEur(
  model: string,
  usage: TokenUsage,
  usdToEur: number,
): number {
  return costUsd(model, usage) * usdToEur;
}
