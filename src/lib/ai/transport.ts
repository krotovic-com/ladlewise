import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import Anthropic, { AuthenticationError } from "@anthropic-ai/sdk";
import type {
  BetaMessage,
  MessageCreateParamsNonStreaming,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";

export type ClaudeRequest = MessageCreateParamsNonStreaming;

/** The only way the app talks to Claude. Tests swap in replay. */
export interface ClaudeTransport {
  send(apiKey: string, request: ClaudeRequest): Promise<BetaMessage>;
  /** True when Anthropic accepts the key. */
  verifyKey(apiKey: string): Promise<boolean>;
}

export const liveTransport: ClaudeTransport = {
  async send(apiKey, request) {
    const client = new Anthropic({ apiKey });
    return client.beta.messages.create(request);
  },
  async verifyKey(apiKey) {
    try {
      // Listing models is free and needs a valid key.
      await new Anthropic({ apiKey }).models.list({ limit: 1 });
      return true;
    } catch (error) {
      if (error instanceof AuthenticationError) return false;
      throw error;
    }
  },
};

/**
 * A stable id for a request, so a recorded response can be found again.
 * Functions (e.g. the Zod parser on an output format) are left out.
 */
export function requestFingerprint(request: ClaudeRequest): string {
  const stable = JSON.stringify(request, (_key, value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
            a.localeCompare(b),
          ),
        )
      : value,
  );
  return createHash("sha256").update(stable).digest("hex").slice(0, 16);
}

type Fixture = {
  /** Short description to find fixtures by eye. */
  summary: { model: string; system: string };
  response: BetaMessage;
};

function fixturePath(dir: string, request: ClaudeRequest) {
  return path.resolve(dir, `${requestFingerprint(request)}.json`);
}

function summarize(request: ClaudeRequest): Fixture["summary"] {
  const system =
    typeof request.system === "string"
      ? request.system
      : (request.system ?? []).map((block) => block.text).join("\n");
  return { model: request.model, system: system.slice(0, 200) };
}

/**
 * Answers from recorded responses in `dir` and never calls the API. Keys
 * that start with `sk-ant-` count as valid unless they contain "invalid".
 */
export function replayTransport(dir: string): ClaudeTransport {
  return {
    async send(_apiKey, request) {
      const file = fixturePath(dir, request);
      let raw: string;
      try {
        raw = await readFile(file, "utf8");
      } catch {
        throw new Error(
          `No recorded Claude response at ${file}. Record it with AI_MODE=record.`,
        );
      }
      return (JSON.parse(raw) as Fixture).response;
    },
    async verifyKey(apiKey) {
      return apiKey.startsWith("sk-ant-") && !apiKey.includes("invalid");
    },
  };
}

/** Calls `inner` and saves each response to `dir` for later replay. */
export function recordingTransport(
  inner: ClaudeTransport,
  dir: string,
): ClaudeTransport {
  return {
    async send(apiKey, request) {
      const response = await inner.send(apiKey, request);
      const fixture: Fixture = { summary: summarize(request), response };
      await mkdir(path.resolve(dir), { recursive: true });
      await writeFile(
        fixturePath(dir, request),
        `${JSON.stringify(fixture, null, 2)}\n`,
      );
      return response;
    },
    verifyKey: (apiKey) => inner.verifyKey(apiKey),
  };
}
