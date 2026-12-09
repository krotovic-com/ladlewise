import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { sendEmail } from "@/lib/email";
import { serverEnv } from "@/lib/env";
import { translationStore } from "@/lib/i18n/shared";
import { createAuth, type Auth } from "./config";

const globalForAuth = globalThis as unknown as { ladlewiseAuth?: Auth };

/** The app's Better Auth instance, created on first use (not at build time). */
export function getAuth(): Auth {
  if (!globalForAuth.ladlewiseAuth) {
    const env = serverEnv();
    globalForAuth.ladlewiseAuth = createAuth({
      db: getDb(),
      appUrl: env.APP_URL,
      secret: env.BETTER_AUTH_SECRET,
      sendEmail: (email) =>
        sendEmail(
          {
            from: env.EMAIL_FROM,
            resendApiKey: env.RESEND_API_KEY,
            outboxDir: env.EMAIL_OUTBOX_DIR,
          },
          email,
        ),
      translator: () => translationStore().translator(env.DEFAULT_LANG),
      rateLimit: env.AUTH_RATE_LIMIT === "off" ? false : undefined,
    });
  }
  return globalForAuth.ladlewiseAuth;
}

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  householdId: string | null;
};

/** The signed-in user, or null. Reads the session cookie (request time). */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  // Read headers first: it defers the rest to request time (never the build).
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    householdId: session.session.activeOrganizationId ?? null,
  };
}

/** Like getCurrentUser, but redirects to sign-in when signed out. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return user;
}
