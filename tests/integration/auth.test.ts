import { passkey } from "@better-auth/passkey";
import { getAuthTables } from "better-auth/db";
import { magicLink, organization } from "better-auth/plugins";
import { getTableColumns, getTableName, type Table } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  getInvitation,
  listMembers,
  listPendingInvites,
} from "@/features/household/server/household";
import { createAuth } from "@/lib/auth/config";
import { seedOwner } from "@/lib/auth/seed-owner";
import { createSignInLink } from "@/lib/auth/sign-in-link";
import * as schema from "@/lib/db/schema";
import type { Email } from "@/lib/email";
import { seedUiStrings } from "@/lib/i18n/seed";
import { TranslationStore } from "@/lib/i18n/store";
import { connectTestDb } from "./test-db";

const { db, pool } = connectTestDb();
const sent: Email[] = [];
const auth = createAuth({
  db,
  appUrl: "http://localhost:3000",
  secret: "integration-test-secret-0123456789abcdef",
  sendEmail: async (email) => {
    sent.push(email);
  },
  translator: () => new TranslationStore(db).translator("cs"),
});

const OWNER = {
  email: "lukas@example.com",
  name: "Lukáš",
  household: "Naše kuchyně",
};

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  sent.length = 0;
  await db.delete(schema.invitation);
  await db.delete(schema.member);
  await db.delete(schema.organization);
  await db.delete(schema.user);
  await seedUiStrings(db);
});

async function requestLink(email: string) {
  await auth.api.signInMagicLink({
    body: { email, callbackURL: "/" },
    headers: new Headers(),
  });
}

/** Opens the emailed link and returns the session cookie it sets. */
async function openLink(email: Email) {
  const url = email.text.match(/https?:\/\/\S+/)?.[0];
  expect(url).toBeDefined();
  const response = await auth.handler(new Request(url!));
  const cookie = response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  return { response, cookie };
}

describe("auth schema", () => {
  it("has every table and field Better Auth expects", () => {
    const expected = getAuthTables({
      plugins: [
        passkey(),
        magicLink({ sendMagicLink: async () => {} }),
        organization(),
      ],
    });
    for (const [model, table] of Object.entries(expected)) {
      const drizzleTable = (schema as Record<string, unknown>)[model] as
        Table | undefined;
      expect(drizzleTable, `table ${model}`).toBeDefined();
      expect(getTableName(drizzleTable!)).toBe(table.modelName);
      const columns = Object.keys(getTableColumns(drizzleTable!));
      for (const field of ["id", ...Object.keys(table.fields)]) {
        expect(columns, `${model}.${field}`).toContain(field);
      }
    }
  });
});

describe("seedOwner", () => {
  it("creates the owner and household once", async () => {
    const first = await seedOwner(db, OWNER);
    const second = await seedOwner(db, {
      ...OWNER,
      email: "  Lukas@Example.com ",
    });
    expect(second).toEqual(first);

    const members = await db.select().from(schema.member);
    expect(members).toHaveLength(1);
    expect(members[0]).toMatchObject({ userId: first.userId, role: "owner" });
    const [household] = await db.select().from(schema.organization);
    expect(household).toMatchObject({
      name: "Naše kuchyně",
      slug: "nase-kuchyne",
    });
  });
});

describe("createSignInLink", () => {
  it("returns a one-time link that signs the owner in, without email", async () => {
    await seedOwner(db, OWNER);
    const link = await createSignInLink(db, {
      email: " Lukas@Example.com",
      appUrl: "http://localhost:3000",
      secret: "integration-test-secret-0123456789abcdef",
    });
    expect(link?.expiresInMinutes).toBe(10);
    expect(sent).toHaveLength(0);

    const { response, cookie } = await openLink({
      to: OWNER.email,
      subject: "",
      text: link!.url,
      html: "",
    });
    expect(response.status).toBe(302);
    const session = await auth.api.getSession({
      headers: new Headers({ cookie }),
    });
    expect(session?.user.email).toBe(OWNER.email);

    // The link works once.
    const again = await auth.handler(new Request(link!.url));
    expect(again.headers.get("location")).toContain("error");
  });

  it("returns null for an email without an account", async () => {
    const link = await createSignInLink(db, {
      email: "stranger@example.com",
      appUrl: "http://localhost:3000",
      secret: "integration-test-secret-0123456789abcdef",
    });
    expect(link).toBeNull();
  });
});

describe("magic link sign-in", () => {
  it("emails existing users a Czech link that signs them in to their household", async () => {
    const { userId, householdId } = await seedOwner(db, OWNER);

    await requestLink(OWNER.email);

    expect(sent).toHaveLength(1);
    expect(sent[0]!.subject).toBe("Přihlášení do Ladlewise");
    expect(sent[0]!.to).toBe(OWNER.email);

    const { response, cookie } = await openLink(sent[0]!);
    expect(response.status).toBe(302);

    const session = await auth.api.getSession({
      headers: new Headers({ cookie }),
    });
    expect(session?.user.id).toBe(userId);
    expect(session?.session.activeOrganizationId).toBe(householdId);
  });

  it("sends nothing to unknown emails", async () => {
    await requestLink("stranger@example.com");
    expect(sent).toHaveLength(0);
  });

  it("does not create accounts without an invitation", async () => {
    const ctx = await auth.$context;
    await expect(
      ctx.internalAdapter.createUser(
        { email: "stranger@example.com", name: "Stranger" },
        { method: "magic-link" },
      ),
    ).rejects.toThrow();
    expect(await db.select().from(schema.user)).toHaveLength(0);
  });

  it("lets an invited person create an account through the link", async () => {
    const { userId, householdId } = await seedOwner(db, OWNER);
    await db.insert(schema.invitation).values({
      id: "inv-1",
      organizationId: householdId,
      email: "partner@example.com",
      role: "owner",
      status: "pending",
      expiresAt: new Date(Date.now() + 86_400_000),
      inviterId: userId,
    });

    await requestLink("partner@example.com");
    expect(sent).toHaveLength(1);

    const { cookie } = await openLink(sent[0]!);
    const session = await auth.api.getSession({
      headers: new Headers({ cookie }),
    });
    expect(session?.user.email).toBe("partner@example.com");
  });
});

describe("household invitations", () => {
  it("emails an invitation that the invited person accepts", async () => {
    const { householdId } = await seedOwner(db, OWNER);
    await requestLink(OWNER.email);
    const { cookie: ownerCookie } = await openLink(sent.pop()!);

    await auth.api.createInvitation({
      headers: new Headers({ cookie: ownerCookie }),
      body: {
        email: "partner@example.com",
        role: "admin",
        organizationId: householdId,
      },
    });
    const invitationMail = sent.pop()!;
    expect(invitationMail.to).toBe("partner@example.com");
    expect(invitationMail.subject).toBe("Lukáš vás zve do Ladlewise");
    expect(invitationMail.text).toContain("Naše kuchyně");
    const id = invitationMail.text.match(/\/invite\/(\S+)/)?.[1];
    expect(id).toBeDefined();
    expect(await listPendingInvites(db, householdId)).toHaveLength(1);
    expect(await getInvitation(db, id!)).toMatchObject({
      email: "partner@example.com",
      household: "Naše kuchyně",
      inviter: "Lukáš",
      open: true,
    });

    // The partner signs up through a magic link (with a name), then accepts.
    await auth.api.signInMagicLink({
      body: { email: "partner@example.com", name: "Jana", callbackURL: "/" },
      headers: new Headers(),
    });
    const { cookie } = await openLink(sent.pop()!);
    const headers = new Headers({ cookie });
    await auth.api.acceptInvitation({ headers, body: { invitationId: id! } });

    const members = await listMembers(db, householdId);
    expect(members.map((m) => [m.name, m.role])).toEqual([
      ["Lukáš", "owner"],
      ["Jana", "admin"],
    ]);
    expect(await getInvitation(db, id!)).toMatchObject({ open: false });
    expect(await listPendingInvites(db, householdId)).toEqual([]);

    // A later sign-in starts in the shared household.
    await requestLink("partner@example.com");
    const again = await openLink(sent.pop()!);
    const session = await auth.api.getSession({
      headers: new Headers({ cookie: again.cookie }),
    });
    expect(session?.session.activeOrganizationId).toBe(householdId);
  });

  it("replaces an earlier invitation for the same email", async () => {
    const { householdId } = await seedOwner(db, OWNER);
    await requestLink(OWNER.email);
    const { cookie } = await openLink(sent.pop()!);
    const headers = new Headers({ cookie });
    const body = {
      email: "partner@example.com",
      role: "admin" as const,
      organizationId: householdId,
    };
    await auth.api.createInvitation({ headers, body });
    await auth.api.createInvitation({ headers, body });
    expect(await listPendingInvites(db, householdId)).toHaveLength(1);
    expect(sent.filter((m) => m.to === "partner@example.com")).toHaveLength(2);
  });
});
