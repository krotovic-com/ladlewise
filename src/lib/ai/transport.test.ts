import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { BetaMessage } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import {
  type ClaudeRequest,
  type ClaudeTransport,
  recordingTransport,
  replayTransport,
  requestFingerprint,
} from "./transport";

const request: ClaudeRequest = {
  model: "claude-haiku-5-5",
  max_tokens: 100,
  system: "Be brief.",
  messages: [{ role: "user", content: "Hi" }],
};

const message = {
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "claude-haiku-5-5",
  content: [{ type: "text", text: "Hello" }],
  stop_reason: "end_turn",
  usage: { input_tokens: 5, output_tokens: 1 },
} as unknown as BetaMessage;

describe("transport", () => {
  it("fingerprints requests regardless of key order", () => {
    const reordered = {
      messages: request.messages,
      system: request.system,
      max_tokens: 100,
      model: "claude-haiku-5-5",
    } as ClaudeRequest;
    expect(requestFingerprint(reordered)).toBe(requestFingerprint(request));
    expect(requestFingerprint({ ...request, max_tokens: 101 })).not.toBe(
      requestFingerprint(request),
    );
  });

  it("records a response and replays it without the API", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "ai-fixtures-"));
    const live: ClaudeTransport = {
      send: async () => message,
      verifyKey: async () => true,
    };
    await recordingTransport(live, dir).send("sk-ant-x", request);
    expect(await readdir(dir)).toEqual([`${requestFingerprint(request)}.json`]);

    const replay = replayTransport(dir);
    expect(await replay.send("sk-ant-x", request)).toEqual(message);
    await expect(
      replay.send("sk-ant-x", { ...request, system: "Other" }),
    ).rejects.toThrow(/No recorded Claude response/);
  });

  it("accepts test keys in replay mode", async () => {
    const replay = replayTransport("unused");
    expect(await replay.verifyKey("sk-ant-test-1234")).toBe(true);
    expect(await replay.verifyKey("sk-ant-invalid-1234")).toBe(false);
    expect(await replay.verifyKey("nope")).toBe(false);
  });
});
