import type { Database } from "@/lib/db/client";
import { createAuth, MAGIC_LINK_TTL_SECONDS } from "./config";

export type SignInLinkInput = {
  email: string;
  /** Public URL of the app (APP_URL). */
  appUrl: string;
  secret?: string;
};

/**
 * Creates a one-time magic link for an existing account without sending an
 * email, so the server owner can sign in before email works. Returns null
 * when the email has no account.
 */
export async function createSignInLink(
  db: Database,
  input: SignInLinkInput,
): Promise<{ url: string; expiresInMinutes: number } | null> {
  let link: string | null = null;
  const auth = createAuth({
    db,
    appUrl: input.appUrl,
    secret: input.secret,
    rateLimit: false,
    sendEmail: async () => {
      throw new Error("createSignInLink never sends email");
    },
    translator: async () => {
      throw new Error("createSignInLink needs no translations");
    },
    deliverMagicLink: async (_email, url) => {
      link = url;
    },
  });
  await auth.api.signInMagicLink({
    body: { email: input.email.trim().toLowerCase(), callbackURL: "/" },
    headers: new Headers(),
  });
  return link
    ? { url: link, expiresInMinutes: MAGIC_LINK_TTL_SECONDS / 60 }
    : null;
}
