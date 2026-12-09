import { z } from "zod";

const serverEnvSchema = z.object({
  DATABASE_URL: z.url(),
  APP_URL: z.url().default("http://localhost:3000"),
  DEFAULT_LANG: z.string().min(2).default("cs"),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  EMAIL_FROM: z.string().default("Ladlewise <ladlewise@localhost>"),
  RESEND_API_KEY: z.string().optional(),
  /** Writes emails as JSON files here instead of sending them (dev, tests). */
  EMAIL_OUTBOX_DIR: z.string().optional(),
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
