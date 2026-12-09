import Image from "next/image";
import { Suspense } from "react";
import { getInvitation, isMember } from "@/features/household/server/household";
import { InviteCard, type InviteState } from "@/features/household/invite-card";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getT } from "@/lib/i18n/server";

async function Invite({ params }: { params: Promise<{ id: string }> }) {
  const [t, { id }] = await Promise.all([getT(), params]);
  const [invite, user] = await Promise.all([
    getInvitation(getDb(), id.slice(0, 100)),
    getCurrentUser(),
  ]);

  let state: InviteState;
  if (!invite) {
    state = { kind: "gone", text: t("ui.invite.gone") };
  } else if (user && (await isMember(getDb(), invite.householdId, user.id))) {
    state = {
      kind: "member",
      text: t("ui.invite.already_member", { household: invite.household }),
    };
  } else if (!invite.open) {
    state = { kind: "gone", text: t("ui.invite.gone") };
  } else if (!user) {
    state = { kind: "signed_out", email: invite.email };
  } else if (user.email.toLowerCase() !== invite.email.toLowerCase()) {
    state = {
      kind: "wrong_account",
      text: t("ui.invite.wrong_account", {
        email: invite.email,
        current: user.email,
      }),
    };
  } else {
    state = { kind: "accept" };
  }

  return (
    <section className="flex flex-col gap-4 rounded-t-[28px] bg-white px-6 pt-7 pb-10">
      <h1 className="font-display text-h1 font-bold">{t("ui.invite.title")}</h1>
      {invite && invite.open && (
        <>
          <p className="text-body">
            {t("ui.invite.intro", {
              inviter: invite.inviter,
              household: invite.household,
            })}
          </p>
          <p className="text-small text-ink-muted">
            {t("ui.invite.explain", { email: invite.email })}
          </p>
        </>
      )}
      <InviteCard
        invitationId={id}
        state={state}
        strings={{
          nameLabel: t("ui.invite.name_label"),
          namePlaceholder: t("ui.invite.name_placeholder"),
          sendLink: t("ui.invite.send_link"),
          linkSent: t("ui.invite.link_sent"),
          accept: t("ui.invite.accept"),
          openApp: t("ui.invite.open_app"),
          failed: t("ui.invite.failed"),
          signOut: t("ui.account.sign_out"),
        }}
      />
    </section>
  );
}

export default function InvitePage(props: PageProps<"/invite/[id]">) {
  return (
    <main className="bg-turmeric flex min-h-dvh flex-col justify-end pt-[env(safe-area-inset-top)]">
      <div className="flex flex-1 items-center px-7">
        <div className="w-fit rounded-[28px] bg-white p-2.5">
          <Image src="/brand/logo-mark.svg" alt="" width={64} height={64} />
        </div>
      </div>
      <Suspense>
        <Invite params={props.params} />
      </Suspense>
    </main>
  );
}
