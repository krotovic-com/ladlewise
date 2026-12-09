import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type {
  BetaMessage,
  BetaMessageParam,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import type { z } from "zod";
import type { Database } from "@/lib/db/client";
import type { AiUseCase } from "@/lib/db/json-types";
import { decryptSecret } from "./crypto";
import { AiError } from "./errors";
import { modelForUseCase } from "./models";
import { costEur, type TokenUsage } from "./pricing";
import { DEFAULT_MONTHLY_CAP_EUR, loadAiSettingsRow } from "./settings";
import type { ClaudeRequest, ClaudeTransport } from "./transport";
import { monthSpendEur, recordUsage } from "./usage";

export type AiDeps = {
  db: Database;
  transport: ClaudeTransport;
  encryptionKey: Buffer;
  usdToEur: number;
};

export type StructuredCall<Schema extends z.ZodType> = {
  householdId: string;
  userId: string | null;
  useCase: AiUseCase;
  /** Stable instructions. Cached between calls. */
  system: string;
  messages: BetaMessageParam[];
  schema: Schema;
  maxTokens?: number;
};

export type StructuredResult<T> = {
  data: T;
  model: string;
  usage: TokenUsage;
  costEur: number;
};

function tokenUsage(message: BetaMessage): TokenUsage {
  return {
    inputTokens: message.usage.input_tokens,
    outputTokens: message.usage.output_tokens,
    cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
  };
}

/** The request body for a structured call. Exported for fixture tooling. */
export function buildStructuredRequest(
  model: string,
  call: Pick<
    StructuredCall<z.ZodType>,
    "system" | "messages" | "schema" | "maxTokens"
  >,
): ClaudeRequest {
  return {
    model,
    max_tokens: call.maxTokens ?? 4096,
    system: call.system,
    messages: call.messages,
    output_config: { format: betaZodOutputFormat(call.schema) },
    // Caches everything up to the last cacheable block (system + images).
    cache_control: { type: "ephemeral" },
    // If a model declines for policy reasons, let Anthropic retry on its
    // default substitute. Models without fallbacks simply ignore "default".
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  };
}

/**
 * Calls Claude for a JSON answer that matches `schema`. Checks the key and
 * the monthly cap first, and records the cost of every call it makes.
 */
export async function runStructured<Schema extends z.ZodType>(
  deps: AiDeps,
  call: StructuredCall<Schema>,
): Promise<StructuredResult<z.infer<Schema>>> {
  const settings = await loadAiSettingsRow(deps.db, call.householdId);
  if (!settings?.encryptedApiKey) {
    throw new AiError("no_key", "The household has no Anthropic API key.");
  }
  const cap = settings.monthlyCapEur ?? DEFAULT_MONTHLY_CAP_EUR;
  const spent = await monthSpendEur(deps.db, call.householdId);
  if (spent >= cap) {
    throw new AiError(
      "budget_exceeded",
      `Monthly AI budget reached (${spent.toFixed(2)} of ${cap} EUR).`,
    );
  }

  const apiKey = decryptSecret(settings.encryptedApiKey, deps.encryptionKey);
  const model = modelForUseCase(settings.models, call.useCase);
  const request = buildStructuredRequest(model, call);

  let message: BetaMessage;
  try {
    message = await deps.transport.send(apiKey, request);
  } catch (error) {
    throw new AiError("api", "The Claude API call failed.", { cause: error });
  }

  // Bill the model that actually answered (it can be a fallback).
  const usage = tokenUsage(message);
  const cost = costEur(message.model, usage, deps.usdToEur);
  await recordUsage(deps.db, {
    householdId: call.householdId,
    userId: call.userId,
    useCase: call.useCase,
    model: message.model,
    ...usage,
    costEur: cost,
  });

  if (message.stop_reason === "refusal") {
    throw new AiError("refusal", "Claude declined to answer.");
  }
  if (message.stop_reason === "max_tokens") {
    throw new AiError("max_tokens", "Claude's answer was cut off.");
  }

  const text = message.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("");
  let data: z.infer<Schema>;
  try {
    data = call.schema.parse(JSON.parse(text));
  } catch (error) {
    throw new AiError("invalid_output", "Claude's answer did not parse.", {
      cause: error,
    });
  }
  return { data, model: message.model, usage, costEur: cost };
}
