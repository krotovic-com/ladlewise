"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";

export type SignInStrings = {
  title: string;
  subtitle: string;
  passkey: string;
  emailLink: string;
  inviteOnly: string;
  emailLabel: string;
  emailPlaceholder: string;
  sendLink: string;
  back: string;
  linkSent: string;
  passkeyFailed: string;
  errorGeneric: string;
};

type Mode = "choose" | "email" | "sent";

export function SignInSheet({
  strings,
  linkError,
}: {
  strings: SignInStrings;
  linkError: string | null;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("choose");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(linkError);

  // Offer saved passkeys in the email field's autofill (conditional UI).
  useEffect(() => {
    if (mode !== "email") return;
    let cancelled = false;
    (async () => {
      if (!(await PublicKeyCredential?.isConditionalMediationAvailable?.()))
        return;
      const result = await authClient.signIn.passkey({ autoFill: true });
      if (!cancelled && !result?.error) router.replace("/");
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mode, router]);

  async function signInWithPasskey() {
    setBusy(true);
    setError(null);
    const result = await authClient.signIn.passkey();
    setBusy(false);
    if (result?.error) {
      setError(strings.passkeyFailed);
      return;
    }
    router.replace("/");
  }

  async function sendMagicLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: sendError } = await authClient.signIn.magicLink({
      email,
      callbackURL: "/",
      errorCallbackURL: "/sign-in?error=link",
    });
    setBusy(false);
    if (sendError) {
      setError(strings.errorGeneric);
      return;
    }
    setMode("sent");
  }

  return (
    <section
      aria-labelledby="sign-in-title"
      className="flex flex-col gap-3 rounded-t-[28px] bg-white px-6 pt-7 pb-10"
    >
      <h2 id="sign-in-title" className="font-display text-h2 font-semibold">
        {strings.title}
      </h2>

      {mode === "choose" && (
        <>
          <p className="text-small text-ink-muted">{strings.subtitle}</p>
          <Button onClick={signInWithPasskey} disabled={busy}>
            {strings.passkey}
          </Button>
          <Button
            variant="secondary"
            onClick={() => setMode("email")}
            disabled={busy}
          >
            {strings.emailLink}
          </Button>
        </>
      )}

      {mode === "email" && (
        <form onSubmit={sendMagicLink} className="flex flex-col gap-3">
          <label className="text-small font-semibold" htmlFor="email">
            {strings.emailLabel}
          </label>
          <input
            id="email"
            type="email"
            required
            autoFocus
            autoComplete="username webauthn"
            inputMode="email"
            placeholder={strings.emailPlaceholder}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="text-body border-line focus:border-basil h-[52px] rounded-md border-[1.5px] px-4 outline-none"
          />
          <Button type="submit" disabled={busy}>
            {strings.sendLink}
          </Button>
          <Button
            variant="ghost"
            onClick={() => setMode("choose")}
            disabled={busy}
          >
            {strings.back}
          </Button>
        </form>
      )}

      {mode === "sent" && (
        <>
          <p role="status" className="text-body">
            {strings.linkSent.replace("{email}", email)}
          </p>
          <Button variant="ghost" onClick={() => setMode("choose")}>
            {strings.back}
          </Button>
        </>
      )}

      {error && (
        <p
          role="alert"
          className="text-small text-tomato bg-tomato-soft rounded-md px-3 py-2"
        >
          {error}
        </p>
      )}

      <div className="flex items-center gap-2">
        <Image src="/icons/user.svg" alt="" width={16} height={16} />
        <p className="text-caption text-ink-muted flex-1 font-medium">
          {strings.inviteOnly}
        </p>
      </div>
    </section>
  );
}
