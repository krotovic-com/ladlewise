"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { MaskIcon } from "@/components/ui/mask-icon";
import { cancelInviteAction, inviteAction } from "./actions";

export type HouseholdStrings = {
  members: string;
  you: string;
  pending: string;
  cancelInvite: string;
  inviteTitle: string;
  inviteHint: string;
  inviteLabel: string;
  invitePlaceholder: string;
  inviteSend: string;
  inviteSent: string;
  inviteMember: string;
  inviteFailed: string;
};

function initials(name: string) {
  return name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toLocaleUpperCase())
    .join("");
}

/** Members, pending invitations and the invite form. */
export function HouseholdView({
  currentUserId,
  members,
  invites,
  strings,
}: {
  currentUserId: string;
  members: { userId: string; name: string; email: string }[];
  invites: { id: string; email: string; until: string }[];
  strings: HouseholdStrings;
}) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(
    null,
  );
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-col gap-5 px-5 pt-2 pb-6 md:px-7 xl:px-10">
      <section className="flex flex-col gap-1">
        <h2 className="text-caption text-ink-muted font-medium uppercase">
          {strings.members}
        </h2>
        <ul className="flex flex-col">
          {members.map((m) => (
            <li
              key={m.userId}
              className="border-line flex items-center gap-3 border-b py-3"
            >
              <span
                aria-hidden
                className="bg-turmeric font-display text-small flex size-10 shrink-0 items-center justify-center rounded-full font-semibold"
              >
                {initials(m.name || m.email)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-body font-semibold">
                  {m.name || m.email}
                  {m.userId === currentUserId && (
                    <span className="text-ink-muted font-normal">
                      {" "}
                      · {strings.you}
                    </span>
                  )}
                </span>
                <span className="text-small text-ink-muted truncate">
                  {m.email}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {invites.length > 0 && (
        <section className="flex flex-col gap-1">
          <h2 className="text-caption text-ink-muted font-medium uppercase">
            {strings.pending}
          </h2>
          <ul className="flex flex-col">
            {invites.map((invite) => (
              <li
                key={invite.id}
                className="border-line flex items-center gap-3 border-b py-3"
              >
                <span className="bg-cream flex size-10 shrink-0 items-center justify-center rounded-full">
                  <MaskIcon name="clock" size={18} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-body truncate font-semibold">
                    {invite.email}
                  </span>
                  <span className="text-small text-ink-muted">
                    {invite.until}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={pending}
                  aria-label={strings.cancelInvite.replace(
                    "{email}",
                    invite.email,
                  )}
                  onClick={() =>
                    start(async () => {
                      await cancelInviteAction(invite.id);
                    })
                  }
                  className="flex p-2"
                >
                  <MaskIcon name="x" size={18} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="bg-cream flex flex-col gap-3 rounded-2xl p-4">
        <h2 className="font-display text-[15px] leading-5 font-semibold">
          {strings.inviteTitle}
        </h2>
        <p className="text-small text-ink-muted">{strings.inviteHint}</p>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            setMessage(null);
            start(async () => {
              const result = await inviteAction(email);
              if (result.ok) {
                setEmail("");
                setMessage({
                  ok: true,
                  text: strings.inviteSent.replace("{email}", result.email),
                });
              } else {
                setMessage({
                  ok: false,
                  text:
                    result.reason === "member"
                      ? strings.inviteMember.replace("{email}", email.trim())
                      : strings.inviteFailed,
                });
              }
            });
          }}
        >
          <label className="flex flex-col gap-1">
            <span className="text-small text-ink-muted">
              {strings.inviteLabel}
            </span>
            <input
              type="email"
              required
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={strings.invitePlaceholder}
              className="border-line text-body rounded-xl border bg-white px-3 py-2.5"
            />
          </label>
          <Button type="submit" disabled={pending}>
            {strings.inviteSend}
          </Button>
          {message && (
            <p
              role={message.ok ? "status" : "alert"}
              className={`text-small ${message.ok ? "text-basil" : "text-tomato"} font-semibold`}
            >
              {message.text}
            </p>
          )}
        </form>
      </section>
    </div>
  );
}
