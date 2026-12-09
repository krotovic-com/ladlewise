"use server";

import { APIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAuth, requireUser } from "@/lib/auth";

export type InviteResult =
  | { ok: true; email: string }
  | { ok: false; reason: "invalid" | "member" | "failed" };

/** Invites someone into the current household by email. */
export async function inviteAction(rawEmail: string): Promise<InviteResult> {
  const user = await requireUser();
  if (!user.householdId) throw new Error("The user has no household.");
  const parsed = z.email().max(254).safeParse(rawEmail.trim().toLowerCase());
  if (!parsed.success) return { ok: false, reason: "invalid" };
  try {
    await getAuth().api.createInvitation({
      headers: await headers(),
      body: {
        email: parsed.data,
        // Everyone gets the same rights for now, including inviting others.
        role: "admin",
        organizationId: user.householdId,
      },
    });
  } catch (error) {
    if (
      error instanceof APIError &&
      error.body?.code === "USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION"
    ) {
      return { ok: false, reason: "member" };
    }
    console.error("Invitation failed", error);
    return { ok: false, reason: "failed" };
  }
  revalidatePath("/settings", "layout");
  return { ok: true, email: parsed.data };
}

export async function cancelInviteAction(invitationId: string) {
  await requireUser();
  await getAuth().api.cancelInvitation({
    headers: await headers(),
    body: { invitationId: z.string().min(1).max(100).parse(invitationId) },
  });
  revalidatePath("/settings", "layout");
}

/** Joins the household and makes it the active one, then opens the app. */
export async function acceptInviteAction(invitationId: string) {
  await requireUser();
  const id = z.string().min(1).max(100).parse(invitationId);
  const requestHeaders = await headers();
  const auth = getAuth();
  try {
    const result = await auth.api.acceptInvitation({
      headers: requestHeaders,
      body: { invitationId: id },
    });
    await auth.api.setActiveOrganization({
      headers: requestHeaders,
      body: { organizationId: result!.invitation.organizationId },
    });
  } catch (error) {
    console.error("Accepting the invitation failed", error);
    return { ok: false as const };
  }
  redirect("/");
}
