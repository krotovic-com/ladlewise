import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Resend } from "resend";

export type Email = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type EmailConfig = {
  from: string;
  resendApiKey?: string;
  outboxDir?: string;
};

/**
 * Sends an email through Resend. Without an API key the email is written to
 * `outboxDir` (development and tests) or printed to the log.
 */
export async function sendEmail(
  config: EmailConfig,
  email: Email,
): Promise<void> {
  if (config.resendApiKey) {
    const resend = new Resend(config.resendApiKey);
    const { error } = await resend.emails.send({ from: config.from, ...email });
    if (error) throw new Error(`Resend failed: ${error.message}`);
    return;
  }

  if (config.outboxDir) {
    await mkdir(config.outboxDir, { recursive: true });
    const file = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
    await writeFile(
      path.join(config.outboxDir, file),
      JSON.stringify({ from: config.from, ...email }, null, 2),
    );
    return;
  }

  console.info(
    `[email] to=${email.to} subject="${email.subject}"\n${email.text}`,
  );
}

/** Escapes text for use inside HTML. */
export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
