"use client";

import { PageHeader } from "@/components/page-header";
import { MaskIcon } from "@/components/ui/mask-icon";
import type { ExpiryStrings } from "./expiry";
import { ReviewItems, type ReviewStrings } from "./review-items";
import type { DraftItem } from "./server/parse";
import type { LocationStrings } from "./strings";

/** The review screen shared by text and photo entry (Figma frame 04). */
export function DraftReview({
  title,
  eyebrow,
  hint,
  aiHint,
  back,
  onBack,
  items,
  today,
  lang,
  strings,
  locations,
  expiry,
  onSave,
}: {
  title: string;
  eyebrow: string;
  hint: string;
  /** Green hint when the AI did the work, neutral when it did not. */
  aiHint: boolean;
  back: string;
  onBack: () => void;
  items: DraftItem[];
  today: string;
  lang: string;
  strings: ReviewStrings;
  locations: LocationStrings;
  expiry: ExpiryStrings;
  onSave: (items: DraftItem[]) => Promise<void>;
}) {
  return (
    <>
      <PageHeader
        title={title}
        eyebrow={eyebrow}
        backLabel={back}
        onBack={onBack}
      />
      <div className="flex flex-1 flex-col gap-3 px-5 pt-2 md:max-w-[808px] md:px-7 xl:max-w-[840px] xl:px-10">
        <p
          className={`text-small flex items-center gap-2.5 rounded-2xl p-3 ${
            aiHint ? "bg-basil-soft text-basil" : "bg-cream text-ink"
          }`}
        >
          <MaskIcon name="sparkle" size={20} />
          <span className="flex-1">{hint}</span>
        </p>
        <ReviewItems
          initial={items}
          today={today}
          lang={lang}
          strings={strings}
          locations={locations}
          expiry={expiry}
          onSave={onSave}
        />
      </div>
    </>
  );
}
