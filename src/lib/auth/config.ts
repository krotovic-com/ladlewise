import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { magicLink, organization } from "better-auth/plugins";
import { and, asc, eq, gt } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import type { Email } from "@/lib/email";
import type { Translator } from "@/lib/i18n/store";
import { invitationEmail } from "./invitation-email";
import { magicLinkEmail } from "./magic-link-email";

export type AuthDeps = {
  db: Database;
  /** Public URL of the app, e.g. https://ladlewise.example.com */
  appUrl: string;
  secret?: string;
  sendEmail: (email: Email) => Promise<void>;
  translator: () => Promise<Translator>;
  /** Off only in e2e tests, which sign in more often than the limit allows. */
  rateLimit?: boolean;
  /**
   * Receives magic links instead of emailing them. Used by the seed-owner
   * script to print a sign-in link on the server.
   */
  deliverMagicLink?: (email: string, url: string) => Promise<void>;
};

/** Magic links expire after 10 minutes and work once. */
export const MAGIC_LINK_TTL_SECONDS = 10 * 60;
/** Household invitations stay valid for a week. */
export const INVITATION_TTL_SECONDS = 7 * 24 * 60 * 60;

async function hasPendingInvitation(db: Database, email: string) {
  const [invite] = await db
    .select({ id: schema.invitation.id })
    .from(schema.invitation)
    .where(
      and(
        eq(schema.invitation.email, email.toLowerCase()),
        eq(schema.invitation.status, "pending"),
        gt(schema.invitation.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return Boolean(invite);
}

async function userExists(db: Database, email: string) {
  const [user] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.email, email.toLowerCase()))
    .limit(1);
  return Boolean(user);
}

/**
 * Better Auth with passkeys (main sign-in), magic links (backup) and
 * organizations (households). Public sign-up is closed: a new account can
 * only be created for an email with a pending household invitation; the
 * first account comes from `pnpm seed:owner`.
 */
export function createAuth(deps: AuthDeps) {
  const { db } = deps;
  const app = new URL(deps.appUrl);

  return betterAuth({
    appName: "Ladlewise",
    baseURL: app.origin,
    secret: deps.secret,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: { enabled: false },
    // Undefined keeps Better Auth's default: on in production.
    rateLimit: { enabled: deps.rateLimit },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (!(await hasPendingInvitation(db, user.email))) {
              throw new APIError("FORBIDDEN", {
                message: "Sign-ups are closed",
              });
            }
          },
        },
      },
      session: {
        create: {
          // Start every session in the user's first household.
          before: async (session) => {
            const [membership] = await db
              .select({ organizationId: schema.member.organizationId })
              .from(schema.member)
              .where(eq(schema.member.userId, session.userId))
              .orderBy(asc(schema.member.createdAt))
              .limit(1);
            return {
              data: {
                ...session,
                activeOrganizationId: membership?.organizationId ?? null,
              },
            };
          },
        },
      },
    },
    plugins: [
      passkey({
        rpID: app.hostname,
        rpName: "Ladlewise",
        origin: app.origin,
      }),
      magicLink({
        expiresIn: MAGIC_LINK_TTL_SECONDS,
        storeToken: "hashed",
        sendMagicLink: async ({ email, url }) => {
          // Only send links to existing accounts or invited people, and do
          // it silently so the form does not reveal who has an account.
          if (
            !(await userExists(db, email)) &&
            !(await hasPendingInvitation(db, email))
          ) {
            // Say so in the server log only, so the owner can tell a
            // mistyped email from an email problem.
            console.info(
              `[auth] no sign-in link sent: ${email} has no account or invitation`,
            );
            return;
          }
          if (deps.deliverMagicLink) {
            await deps.deliverMagicLink(email, url);
            return;
          }
          const t = await deps.translator();
          await deps.sendEmail(magicLinkEmail(t, email, url));
        },
      }),
      organization({
        allowUserToCreateOrganization: false,
        invitationExpiresIn: INVITATION_TTL_SECONDS,
        // Inviting the same email again replaces the old invitation.
        cancelPendingInvitationsOnReInvite: true,
        sendInvitationEmail: async ({ id, email, organization, inviter }) => {
          const t = await deps.translator();
          await deps.sendEmail(
            invitationEmail(
              t,
              email,
              new URL(`/invite/${id}`, app.origin).toString(),
              inviter.user.name || inviter.user.email,
              organization.name,
            ),
          );
        },
      }),
      // Must stay last: lets server actions set auth cookies.
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
