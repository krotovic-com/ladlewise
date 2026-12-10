"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { pluralCategory } from "@/lib/i18n/format";
import {
  addPhotoItemsAction,
  discardPhotosAction,
  draftFromPhotosAction,
} from "./actions";
import { CameraScreen, uploadPhoto } from "./camera";
import { DraftReview } from "./draft-review";
import type { ExpiryStrings } from "./expiry";
import type { DraftItem } from "./server/parse";
import type { LocationStrings, PhotoStrings } from "./strings";

type Mode = "fridge" | "receipt";
type Status =
  | { kind: "idle" }
  | { kind: "working" }
  | {
      kind: "error";
      reason: "failed" | "too_large" | "budget_exceeded" | "nothing";
    };

/** Adds items the person does not have yet; keeps the first of duplicates. */
function merge(current: DraftItem[], found: DraftItem[]): DraftItem[] {
  const seen = new Set(current.map((i) => i.name.toLocaleLowerCase("cs")));
  const added = found.filter((item) => {
    const key = item.name.toLocaleLowerCase("cs");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [...current, ...added];
}

/**
 * Photo entry (Figma frame 03): take one or more photos of the fridge, a
 * shelf or a receipt; each is recognized as soon as it is taken. "Hotovo"
 * opens the review screen.
 */
export function PhotoCapture({
  today,
  lang,
  strings,
  locations,
  expiry,
}: {
  today: string;
  lang: string;
  strings: PhotoStrings;
  locations: LocationStrings;
  expiry: ExpiryStrings;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("fridge");
  const [uploadIds, setUploadIds] = useState<string[]>([]);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [reviewing, setReviewing] = useState(false);

  async function recognize(blobs: Promise<Blob>[]) {
    setStatus({ kind: "working" });
    try {
      for (const pending of blobs) {
        const id = await uploadPhoto(await pending, mode);
        setUploadIds((ids) => [...ids, id]);
        const result = await draftFromPhotosAction([id], mode);
        if (result.reason === "budget_exceeded") {
          setStatus({ kind: "error", reason: "budget_exceeded" });
          return;
        }
        if (result.mode !== "ai") throw new Error("failed");
        if (result.items.length === 0) {
          setStatus({ kind: "error", reason: "nothing" });
          return;
        }
        setItems((current) => merge(current, result.items));
      }
      setStatus({ kind: "idle" });
    } catch (error) {
      setStatus({
        kind: "error",
        reason:
          error instanceof Error && error.message === "too_large"
            ? "too_large"
            : "failed",
      });
    }
  }

  function close() {
    if (uploadIds.length > 0) void discardPhotosAction(uploadIds);
    router.push("/inventory");
  }

  if (reviewing) {
    const count = items.length;
    const eyebrow = {
      one: strings.reviewOne,
      few: strings.reviewFew,
      other: strings.reviewOther,
    }[pluralCategory(count, lang)].replace("{count}", String(count));
    return (
      <main className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
        <DraftReview
          title={strings.reviewTitle}
          eyebrow={eyebrow}
          hint={strings.reviewHint}
          aiHint
          back={strings.back}
          onBack={() => setReviewing(false)}
          items={items}
          today={today}
          lang={lang}
          strings={strings.review}
          locations={locations}
          expiry={expiry}
          onSave={async (confirmed) => {
            await addPhotoItemsAction(confirmed, uploadIds);
            router.push("/inventory");
          }}
        />
      </main>
    );
  }

  const count = items.length;
  const working = status.kind === "working";
  const message = (camera: string) => {
    if (status.kind === "working") return strings.working;
    if (status.kind === "error") {
      return {
        failed: strings.failed,
        too_large: strings.tooLarge,
        budget_exceeded: strings.budgetExceeded,
        nothing: strings.nothing,
      }[status.reason];
    }
    if (count > 0) {
      return {
        one: strings.foundOne,
        few: strings.foundFew,
        other: strings.foundOther,
      }[pluralCategory(count, lang)].replace("{count}", String(count));
    }
    return camera === "off" ? strings.noCamera : strings.aim[mode];
  };

  return (
    <CameraScreen
      title={strings.title}
      closeLabel={strings.close}
      onClose={close}
      topControl={
        <div
          role="radiogroup"
          aria-label={strings.modeLabel}
          className="text-small flex flex-1 rounded-full bg-white/18 p-1 font-semibold text-white"
        >
          {(["fridge", "receipt"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={`flex-1 rounded-full px-3 py-2 ${
                mode === m ? "text-ink bg-white" : "text-white"
              }`}
            >
              {strings.modes[m]}
            </button>
          ))}
        </div>
      }
      active={!reviewing}
      message={message}
      galleryLabel={strings.gallery}
      drop={strings.drop}
      lens={strings.lens}
      shutterLabel={strings.shutter}
      busy={working}
      onPhotos={(photos) => void recognize(photos)}
      doneLabel={strings.done}
      doneCount={count}
      onDone={() => setReviewing(true)}
      footer={
        <div className="flex justify-center gap-5">
          <Link
            href="/inventory/add"
            className="text-small font-semibold text-white/80 underline"
          >
            {strings.typeInstead}
          </Link>
          <Link
            href="/inventory/check"
            className="text-small font-semibold text-white/80 underline"
          >
            {strings.checkLink}
          </Link>
        </div>
      }
    />
  );
}
