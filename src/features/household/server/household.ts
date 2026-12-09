import { and, asc, eq, gt } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { invitation, member, organization, user } from "@/lib/db/schema";

export type MemberView = {
  userId: string;
  name: string;
  email: string;
  role: string;
};

export type PendingInvite = { id: string; email: string; expiresAt: Date };

export async function listMembers(
  db: Database,
  householdId: string,
): Promise<MemberView[]> {
  return db
    .select({
      userId: user.id,
      name: user.name,
      email: user.email,
      role: member.role,
    })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(member.organizationId, householdId))
    .orderBy(asc(member.createdAt));
}

export async function listPendingInvites(
  db: Database,
  householdId: string,
  now = new Date(),
): Promise<PendingInvite[]> {
  return db
    .select({
      id: invitation.id,
      email: invitation.email,
      expiresAt: invitation.expiresAt,
    })
    .from(invitation)
    .where(
      and(
        eq(invitation.organizationId, householdId),
        eq(invitation.status, "pending"),
        gt(invitation.expiresAt, now),
      ),
    )
    .orderBy(asc(invitation.expiresAt));
}

export type InvitationView = {
  id: string;
  email: string;
  householdId: string;
  household: string;
  inviter: string;
  /** False once accepted, cancelled or expired. */
  open: boolean;
};

/** An invitation as its link shows it, or null when there is none. */
export async function getInvitation(
  db: Database,
  id: string,
  now = new Date(),
): Promise<InvitationView | null> {
  const [row] = await db
    .select({
      id: invitation.id,
      email: invitation.email,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      householdId: organization.id,
      household: organization.name,
      inviterName: user.name,
      inviterEmail: user.email,
    })
    .from(invitation)
    .innerJoin(organization, eq(organization.id, invitation.organizationId))
    .innerJoin(user, eq(user.id, invitation.inviterId))
    .where(eq(invitation.id, id));
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    householdId: row.householdId,
    household: row.household,
    inviter: row.inviterName || row.inviterEmail,
    open: row.status === "pending" && row.expiresAt > now,
  };
}

export async function isMember(
  db: Database,
  householdId: string,
  userId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: member.id })
    .from(member)
    .where(
      and(eq(member.organizationId, householdId), eq(member.userId, userId)),
    );
  return Boolean(row);
}
