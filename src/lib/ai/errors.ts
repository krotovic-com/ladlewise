export type AiErrorCode =
  | "no_key"
  | "budget_exceeded"
  | "refusal"
  | "max_tokens"
  | "invalid_output"
  | "api";

/** A Claude call that did not produce a usable answer. */
export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "AiError";
  }
}
