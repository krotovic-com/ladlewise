"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";

const DISMISSED_KEY = "ladlewise.passkeyPromptDismissed";

export type PasskeyPromptStrings = {
  title: string;
  body: string;
  add: string;
  later: string;
  failed: string;
};

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

/** Asks a user who signed in by email link to add a passkey on this device. */
export function PasskeyPrompt({ strings }: { strings: PasskeyPromptStrings }) {
  const router = useRouter();
  const dismissedStored = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(DISMISSED_KEY) === "1",
    () => true,
  );
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  if (dismissed || dismissedStored) return null;

  async function addPasskey() {
    setBusy(true);
    setError(false);
    const result = await authClient.passkey.addPasskey({
      name: navigator.platform || undefined,
    });
    setBusy(false);
    if (result?.error) {
      setError(true);
      return;
    }
    router.refresh();
  }

  function later() {
    localStorage.setItem(DISMISSED_KEY, "1");
    setDismissed(true);
  }

  return (
    <section
      aria-labelledby="passkey-prompt-title"
      className="bg-basil-soft flex flex-col gap-3 rounded-md p-4"
    >
      <h2
        id="passkey-prompt-title"
        className="font-display text-h2 font-semibold"
      >
        {strings.title}
      </h2>
      <p className="text-small text-ink-muted">{strings.body}</p>
      <Button onClick={addPasskey} disabled={busy}>
        {strings.add}
      </Button>
      <Button variant="ghost" onClick={later} disabled={busy}>
        {strings.later}
      </Button>
      {error && (
        <p role="alert" className="text-small text-tomato">
          {strings.failed}
        </p>
      )}
    </section>
  );
}
