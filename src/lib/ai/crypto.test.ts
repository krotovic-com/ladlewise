import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptSecret, encryptionKey, encryptSecret } from "./crypto";

describe("API key encryption", () => {
  const key = randomBytes(32);

  it("round-trips and never stores the plaintext", () => {
    const secret = "sk-ant-api03-abcdefghijklmnop";
    const payload = encryptSecret(secret, key);
    expect(payload).not.toContain(secret);
    expect(payload.startsWith("v1:")).toBe(true);
    expect(decryptSecret(payload, key)).toBe(secret);
  });

  it("uses a fresh IV for every encryption", () => {
    expect(encryptSecret("same", key)).not.toBe(encryptSecret("same", key));
  });

  it("rejects a wrong key and tampered data", () => {
    const payload = encryptSecret("secret", key);
    expect(() => decryptSecret(payload, randomBytes(32))).toThrow();
    const [v, iv, tag] = payload.split(":");
    const forged = [v, iv, tag, Buffer.from("other").toString("base64")];
    expect(() => decryptSecret(forged.join(":"), key)).toThrow();
  });

  it("derives a stable key from the auth secret", () => {
    const env = { BETTER_AUTH_SECRET: "x".repeat(32) };
    expect(encryptionKey(env).equals(encryptionKey(env))).toBe(true);
    expect(encryptionKey(env)).toHaveLength(32);
  });

  it("prefers an explicit key and checks its length", () => {
    const explicit = randomBytes(32);
    const env = {
      AI_KEY_ENCRYPTION_KEY: explicit.toString("base64"),
      BETTER_AUTH_SECRET: "x".repeat(32),
    };
    expect(encryptionKey(env).equals(explicit)).toBe(true);
    expect(() => encryptionKey({ AI_KEY_ENCRYPTION_KEY: "c2hvcnQ=" })).toThrow(
      /32 bytes/,
    );
    expect(() => encryptionKey({})).toThrow();
  });
});
