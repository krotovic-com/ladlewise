"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { saveApiKeyAction } from "./actions";
import { IconBox } from "./icon-box";

export type ApiKeyCardStrings = {
  title: string;
  missing: string;
  verified: string;
  note: string;
  help: string;
  change: string;
  add: string;
  label: string;
  placeholder: string;
  save: string;
  cancel: string;
  invalid: string;
  failed: string;
};

/** Shows the masked key; the full key is only ever typed, never shown. */
export function ApiKeyCard({
  maskedKey,
  verified,
  strings,
}: {
  maskedKey: string | null;
  verified: boolean;
  strings: ApiKeyCardStrings;
}) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(formData: FormData) {
    const key = String(formData.get("apiKey") ?? "");
    setError(null);
    startTransition(async () => {
      try {
        const result = await saveApiKeyAction(key);
        if (result.ok) setEditing(false);
        else setError(strings.invalid);
      } catch {
        setError(strings.failed);
      }
    });
  }

  return (
    <section
      aria-label={strings.title}
      className="border-line flex flex-col gap-2.5 rounded-2xl border bg-white p-4"
    >
      <div className="flex items-center gap-2.5">
        <IconBox icon="key" size="md" />
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold">{strings.title}</p>
          <p className="text-small text-ink-muted" data-testid="api-key-mask">
            {maskedKey ?? strings.missing}
          </p>
        </div>
        {maskedKey && verified && (
          <span className="text-small bg-ink rounded-full px-3.5 py-2 font-semibold text-white">
            {strings.verified}
          </span>
        )}
      </div>

      {editing ? (
        <form action={submit} className="flex flex-col gap-2.5">
          <label className="text-small flex flex-col gap-1 font-semibold">
            {strings.label}
            <input
              name="apiKey"
              type="password"
              required
              autoComplete="off"
              spellCheck={false}
              placeholder={strings.placeholder}
              className="text-body border-line outline-basil h-12 rounded-md border px-3.5 font-normal"
            />
          </label>
          <p className="text-caption text-ink-muted font-medium">
            {strings.help}
          </p>
          {error && (
            <p role="alert" className="text-small text-tomato">
              {error}
            </p>
          )}
          <Button type="submit" disabled={pending}>
            {strings.save}
          </Button>
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setEditing(false);
              setError(null);
            }}
          >
            {strings.cancel}
          </Button>
        </form>
      ) : (
        <>
          {maskedKey && (
            <p className="text-caption text-ink-muted font-medium">
              {strings.note}
            </p>
          )}
          <Button variant="secondary" onClick={() => setEditing(true)}>
            {maskedKey ? strings.change : strings.add}
          </Button>
        </>
      )}
    </section>
  );
}
