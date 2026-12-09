"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { MaskIcon } from "@/components/ui/mask-icon";
import { importRecipeAction, type ImportOutcome } from "./actions";
import type { ImportStrings } from "./strings";

type ImportError = Extract<ImportOutcome, { ok: false }>["error"];

/** Header and link field of the import screen (Figma frame 12). */
export function ImportHeader({ strings }: { strings: ImportStrings }) {
  return (
    <header className="flex min-h-14 items-center gap-3 px-5 py-2 md:px-7 md:pt-7 xl:px-10 xl:pt-8">
      <Link
        href="/recipes/cookbook"
        aria-label={strings.close}
        className="bg-cream flex rounded-full p-2"
      >
        <MaskIcon name="x" size={20} />
      </Link>
      <h1 className="font-display text-h1 xl:text-display flex-1 font-bold">
        {strings.title}
      </h1>
    </header>
  );
}

export function ImportForm({
  strings,
  initialUrl = "",
}: {
  strings: ImportStrings;
  initialUrl?: string;
}) {
  const router = useRouter();
  const [url, setUrl] = useState(initialUrl);
  const [error, setError] = useState<ImportError | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-3.5"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        startTransition(async () => {
          const result = await importRecipeAction(url);
          if (result.ok) {
            router.replace(
              `/recipes/import?id=${result.id}&url=${encodeURIComponent(url)}`,
            );
          } else setError(result.error);
        });
      }}
    >
      <label className="border-basil flex items-center gap-2.5 rounded-md border px-3.5 py-3">
        <MaskIcon name="link" size={18} className="text-basil" />
        <input
          type="text"
          inputMode="url"
          autoComplete="url"
          required
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder={strings.urlPlaceholder}
          aria-label={strings.url}
          className="text-body placeholder:text-ink-muted flex-1 bg-transparent outline-none"
        />
      </label>
      {error && (
        <p role="alert" className="text-small text-tomato">
          {strings.errors[error]}
        </p>
      )}
      {pending ? (
        <p
          role="status"
          className="bg-basil-soft text-basil text-small flex items-center gap-2.5 rounded-2xl p-3"
        >
          <MaskIcon name="sparkle" size={20} className="animate-pulse" />
          {strings.reading}
        </p>
      ) : (
        <Button type="submit" disabled={!url.trim()}>
          {strings.read}
        </Button>
      )}
    </form>
  );
}
