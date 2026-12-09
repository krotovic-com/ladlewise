"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { MaskIcon } from "@/components/ui/mask-icon";
import { pluralCategory } from "@/lib/i18n/format";
import { addItemsAction, draftFromTextAction } from "./actions";
import type { ExpiryStrings } from "./expiry";
import { ReviewItems, type ReviewStrings } from "./review-items";
import type { DraftResult } from "./server/parse";
import type { LocationStrings } from "./strings";

export type AddStrings = {
  title: string;
  back: string;
  textLabel: string;
  textPlaceholder: string;
  textHelp: string;
  process: string;
  failed: string;
  reviewTitle: string;
  foundOne: string;
  foundFew: string;
  foundOther: string;
  hints: Record<"ai" | "no_key" | "budget_exceeded" | "failed", string>;
  review: ReviewStrings;
};

/** Type what you bought, check the items, save them to the inventory. */
export function AddFromText({
  today,
  lang,
  strings,
  locations,
  expiry,
}: {
  today: string;
  lang: string;
  strings: AddStrings;
  locations: LocationStrings;
  expiry: ExpiryStrings;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<DraftResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  if (draft) {
    const count = draft.items.length;
    const found = {
      one: strings.foundOne,
      few: strings.foundFew,
      other: strings.foundOther,
    }[pluralCategory(count, lang)].replace("{count}", String(count));
    return (
      <>
        <PageHeader
          title={strings.reviewTitle}
          eyebrow={found}
          backLabel={strings.back}
          onBack={() => setDraft(null)}
        />
        <div className="flex flex-1 flex-col gap-3 px-5 pt-2">
          <p
            className={`text-small flex items-center gap-2.5 rounded-2xl p-3 ${
              draft.mode === "ai"
                ? "bg-basil-soft text-basil"
                : "bg-cream text-ink"
            }`}
          >
            <MaskIcon name="sparkle" size={20} />
            <span className="flex-1">
              {
                strings.hints[
                  draft.mode === "ai" ? "ai" : (draft.reason ?? "failed")
                ]
              }
            </span>
          </p>
          <ReviewItems
            initial={draft.items}
            today={today}
            lang={lang}
            strings={strings.review}
            locations={locations}
            expiry={expiry}
            onSave={async (items) => {
              await addItemsAction(items);
              router.push("/inventory");
            }}
          />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={strings.title}
        backLabel={strings.back}
        backHref="/inventory"
      />
      <form
        className="flex flex-1 flex-col gap-3 px-5 pt-2 pb-8"
        onSubmit={(event) => {
          event.preventDefault();
          setFailed(false);
          startTransition(async () => {
            try {
              setDraft(await draftFromTextAction(text));
            } catch {
              setFailed(true);
            }
          });
        }}
      >
        <label className="text-small flex flex-col gap-1 font-semibold">
          {strings.textLabel}
          <textarea
            required
            rows={5}
            value={text}
            placeholder={strings.textPlaceholder}
            onChange={(e) => setText(e.target.value)}
            className="text-body border-line rounded-md border p-3.5 font-normal"
          />
        </label>
        <p className="text-caption text-ink-muted font-medium">
          {strings.textHelp}
        </p>
        {failed && (
          <p role="alert" className="text-small text-tomato">
            {strings.failed}
          </p>
        )}
        <Button type="submit" disabled={pending || !text.trim()}>
          {strings.process}
        </Button>
      </form>
    </>
  );
}
