"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";
import { acceptInviteAction } from "./actions";

export type InviteState =
  | { kind: "signed_out"; email: string }
  | { kind: "accept" }
  | { kind: "wrong_account"; text: string }
  | { kind: "member"; text: string }
  | { kind: "gone"; text: string };

export type InviteStrings = {
  nameLabel: string;
  namePlaceholder: string;
  sendLink: string;
  linkSent: string;
  accept: string;
  openApp: string;
  failed: string;
  signOut: string;
};

/** The action part of an invitation link: sign in, accept, or explain. */
export function InviteCard({
  invitationId,
  state,
  strings,
}: {
  invitationId: string;
  state: InviteState;
  strings: InviteStrings;
}) {
  const [name, setName] = useState("");
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  if (state.kind === "signed_out") {
    if (sent) {
      return (
        <p role="status" className="text-body">
          {strings.linkSent.replace("{email}", state.email)}
        </p>
      );
    }
    return (
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setFailed(false);
          start(async () => {
            const { error } = await authClient.signIn.magicLink({
              email: state.email,
              name: name.trim() || undefined,
              callbackURL: `/invite/${invitationId}`,
              errorCallbackURL: "/sign-in?error=link",
            });
            if (error) setFailed(true);
            else setSent(true);
          });
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="text-small text-ink-muted">{strings.nameLabel}</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={strings.namePlaceholder}
            maxLength={60}
            autoComplete="given-name"
            className="border-line text-body rounded-xl border bg-white px-3 py-2.5"
          />
        </label>
        <Button type="submit" disabled={pending}>
          {strings.sendLink}
        </Button>
        {failed && (
          <p role="alert" className="text-small text-tomato">
            {strings.failed}
          </p>
        )}
      </form>
    );
  }

  if (state.kind === "accept") {
    return (
      <div className="flex flex-col gap-3">
        <Button
          disabled={pending}
          onClick={() =>
            start(async () => {
              setFailed(false);
              const result = await acceptInviteAction(invitationId);
              if (result && !result.ok) setFailed(true);
            })
          }
        >
          {strings.accept}
        </Button>
        {failed && (
          <p role="alert" className="text-small text-tomato">
            {strings.failed}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-body">{state.text}</p>
      {state.kind === "wrong_account" ? (
        <Button
          variant="secondary"
          onClick={() =>
            start(async () => {
              await authClient.signOut();
              window.location.reload();
            })
          }
        >
          {strings.signOut}
        </Button>
      ) : (
        <Link href="/" className={buttonClass("secondary")}>
          {strings.openApp}
        </Link>
      )}
    </div>
  );
}
