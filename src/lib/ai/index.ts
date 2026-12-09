import "server-only";

import { getDb } from "@/lib/db/client";
import { serverEnv } from "@/lib/env";
import { encryptionKey } from "./crypto";
import type { AiDeps } from "./run";
import {
  type ClaudeTransport,
  liveTransport,
  recordingTransport,
  replayTransport,
} from "./transport";

export { AiError } from "./errors";
export { runStructured } from "./run";

/** Live, recording or replaying transport, picked by AI_MODE. */
export function getTransport(): ClaudeTransport {
  const env = serverEnv();
  switch (env.AI_MODE) {
    case "replay":
      return replayTransport(env.AI_FIXTURES_DIR);
    case "record":
      return recordingTransport(liveTransport, env.AI_FIXTURES_DIR);
    default:
      return liveTransport;
  }
}

export function getEncryptionKey(): Buffer {
  return encryptionKey(serverEnv());
}

/** Everything runStructured needs, wired to the app's database and env. */
export function getAiDeps(): AiDeps {
  return {
    db: getDb(),
    transport: getTransport(),
    encryptionKey: getEncryptionKey(),
    usdToEur: serverEnv().USD_TO_EUR,
  };
}
