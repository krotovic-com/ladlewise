import { z } from "zod";

const serverEnvSchema = z.object({
  DATABASE_URL: z.url(),
  APP_URL: z.url().default("http://localhost:3000"),
  DEFAULT_LANG: z.string().min(2).default("cs"),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  EMAIL_FROM: z.string().default("Ladlewise <ladlewise@localhost>"),
  RESEND_API_KEY: z.string().optional(),
  /** "1" lets recipe import fetch local addresses (e2e tests only). */
  RECIPE_IMPORT_ALLOW_PRIVATE: z.enum(["0", "1"]).default("0"),
  /** "off" turns off sign-in rate limits (e2e tests only). */
  AUTH_RATE_LIMIT: z.enum(["on", "off"]).default("on"),
  /** Writes emails as JSON files here instead of sending them (dev, tests). */
  EMAIL_OUTBOX_DIR: z.string().optional(),
  /**
   * 32-byte key (base64) that encrypts stored Anthropic API keys. When it is
   * missing, a key is derived from BETTER_AUTH_SECRET.
   */
  AI_KEY_ENCRYPTION_KEY: z.string().optional(),
  /** Folder for uploaded photos (a Docker volume in production). */
  UPLOADS_DIR: z.string().default(".data/uploads"),
  /** Converts Anthropic's USD prices to EUR for the spend cap. */
  USD_TO_EUR: z.coerce.number().positive().default(0.86),
  /** "live" calls Claude, "record" also saves responses, "replay" only reads them (tests). */
  AI_MODE: z.enum(["live", "replay", "record"]).default("live"),
  /** Folder with recorded Claude responses for replay mode. */
  AI_FIXTURES_DIR: z.string().default("tests/fixtures/ai"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | undefined;

/**
 * Reads and validates server environment variables. Parsed lazily so that
 * `next build` does not need a database URL.
 */
export function serverEnv(): ServerEnv {
  if (!cached) {
    const parsed = serverEnvSchema.safeParse(process.env);
    if (!parsed.success) {
      throw new Error(
        `Invalid environment variables:\n${z.prettifyError(parsed.error)}`,
      );
    }
    cached = parsed.data;
  }
  return cached;
}
