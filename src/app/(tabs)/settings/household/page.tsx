import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { HouseholdView } from "@/features/household/household-view";
import {
  listMembers,
  listPendingInvites,
} from "@/features/household/server/household";
import { requireUser } from "@/lib/auth";
import { HOME_TIME_ZONE } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { currentLang, getT } from "@/lib/i18n/server";

async function Household() {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const lang = currentLang();
  if (!user.householdId) return null;
  const [members, invites] = await Promise.all([
    listMembers(getDb(), user.householdId),
    listPendingInvites(getDb(), user.householdId),
  ]);
  const date = new Intl.DateTimeFormat(lang, {
    day: "numeric",
    month: "numeric",
    timeZone: HOME_TIME_ZONE,
  });
  return (
    <>
      <PageHeader
        phoneBackOnly
        title={t("ui.settings.household.title")}
        backHref="/settings"
        backLabel={t("ui.common.back")}
      />
      <HouseholdView
        currentUserId={user.id}
        members={members}
        invites={invites.map((i) => ({
          id: i.id,
          email: i.email,
          until: t("ui.household.pending_until", {
            date: date.format(i.expiresAt),
          }),
        }))}
        strings={{
          members: t("ui.household.members"),
          you: t("ui.household.you"),
          pending: t("ui.household.pending"),
          cancelInvite: t("ui.household.cancel_invite"),
          inviteTitle: t("ui.household.invite_title"),
          inviteHint: t("ui.household.invite_hint"),
          inviteLabel: t("ui.household.invite_label"),
          invitePlaceholder: t("ui.household.invite_placeholder"),
          inviteSend: t("ui.household.invite_send"),
          inviteSent: t("ui.household.invite_sent"),
          inviteMember: t("ui.household.invite_member"),
          inviteFailed: t("ui.household.invite_failed"),
        }}
      />
    </>
  );
}

export default function HouseholdPage() {
  return (
    <main className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <Suspense>
        <Household />
      </Suspense>
    </main>
  );
}
