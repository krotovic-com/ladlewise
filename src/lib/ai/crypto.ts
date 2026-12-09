import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";

const VERSION = "v1";

/**
 * The 32-byte key that encrypts stored API keys. Uses AI_KEY_ENCRYPTION_KEY
 * (base64) when set, otherwise derives one from the auth secret.
 */
export function encryptionKey(env: {
  AI_KEY_ENCRYPTION_KEY?: string;
  BETTER_AUTH_SECRET?: string;
}): Buffer {
  if (env.AI_KEY_ENCRYPTION_KEY) {
    const key = Buffer.from(env.AI_KEY_ENCRYPTION_KEY, "base64");
    if (key.length !== 32) {
      throw new Error("AI_KEY_ENCRYPTION_KEY must be 32 bytes in base64.");
    }
    return key;
  }
  if (env.BETTER_AUTH_SECRET) {
    return Buffer.from(
      hkdfSync(
        "sha256",
        env.BETTER_AUTH_SECRET,
        "ladlewise",
        "ai-api-key-encryption",
        32,
      ),
    );
  }
  throw new Error(
    "Set AI_KEY_ENCRYPTION_KEY or BETTER_AUTH_SECRET to store API keys.",
  );
}

/** AES-256-GCM. Output: `v1:<iv>:<tag>:<ciphertext>`, all base64. */
export function encryptSecret(plaintext: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  return [
    VERSION,
    iv.toString("base64"),
    cipher.getAuthTag().toString("base64"),
    ciphertext.toString("base64"),
  ].join(":");
}

export function decryptSecret(payload: string, key: Buffer): string {
  const [version, iv, tag, ciphertext] = payload.split(":");
  if (version !== VERSION || !iv || !tag || !ciphertext) {
    throw new Error("Unknown encrypted secret format.");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
