"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MaskIcon } from "@/components/ui/mask-icon";
import { pluralCategory } from "@/lib/i18n/format";
import {
  addPhotoItemsAction,
  discardPhotosAction,
  draftFromPhotosAction,
} from "./actions";
import { DraftReview } from "./draft-review";
import type { ExpiryStrings } from "./expiry";
import { captureFrame, prepareFile } from "./photo-image";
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

const glass = "bg-white/18 text-white";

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

async function upload(blob: Blob, mode: Mode): Promise<string> {
  const form = new FormData();
  form.set("file", blob, "photo");
  form.set("kind", mode);
  const response = await fetch("/api/uploads", { method: "POST", body: form });
  if (response.status === 413) throw new Error("too_large");
  if (!response.ok) throw new Error("failed");
  return ((await response.json()) as { id: string }).id;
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
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>("fridge");
  const [camera, setCamera] = useState<"starting" | "on" | "off">("starting");
  const [uploadIds, setUploadIds] = useState<string[]>([]);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [reviewing, setReviewing] = useState(false);

  useEffect(() => {
    if (reviewing) return;
    let stream: MediaStream | undefined;
    let cancelled = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error();
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "environment",
            width: { ideal: 1920 },
            height: { ideal: 1440 },
          },
          audio: false,
        });
        if (cancelled) return;
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        setCamera("on");
      } catch {
        if (!cancelled) setCamera("off");
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [reviewing]);

  async function recognize(blobs: Promise<Blob>[]) {
    setStatus({ kind: "working" });
    try {
      for (const pending of blobs) {
        const id = await upload(await pending, mode);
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
  let message: string;
  if (status.kind === "working") message = strings.working;
  else if (status.kind === "error") {
    message = {
      failed: strings.failed,
      too_large: strings.tooLarge,
      budget_exceeded: strings.budgetExceeded,
      nothing: strings.nothing,
    }[status.reason];
  } else if (count > 0) {
    message = {
      one: strings.foundOne,
      few: strings.foundFew,
      other: strings.foundOther,
    }[pluralCategory(count, lang)].replace("{count}", String(count));
  } else if (camera === "off") message = strings.noCamera;
  else message = strings.aim[mode];

  return (
    <main className="bg-ink flex h-dvh flex-col gap-4 pt-[env(safe-area-inset-top)] pb-[calc(env(safe-area-inset-bottom)+16px)] text-white">
      <h1 className="sr-only">{strings.title}</h1>
      <div className="flex items-center gap-3 px-4 pt-2">
        <button
          type="button"
          aria-label={strings.close}
          onClick={close}
          className={`${glass} flex rounded-full p-2.5`}
        >
          <MaskIcon name="x" size={20} />
        </button>
        <div
          role="radiogroup"
          aria-label={strings.modeLabel}
          className={`${glass} text-small flex flex-1 rounded-full p-1 font-semibold`}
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
      </div>

      <div className="relative mx-4 flex flex-1 overflow-hidden rounded-3xl bg-black/40">
        <video
          ref={videoRef}
          muted
          playsInline
          className={`h-full w-full object-cover ${camera === "on" ? "" : "hidden"}`}
        />
        <p
          role="status"
          className="bg-ink/85 text-small absolute inset-x-4 bottom-4 flex items-center gap-2 rounded-2xl px-4 py-2.5"
        >
          <MaskIcon name="sparkle" size={18} />
          <span className="flex-1">{message}</span>
        </p>
      </div>

      <div className="grid grid-cols-3 items-center px-6">
        <button
          type="button"
          aria-label={strings.gallery}
          disabled={working}
          onClick={() => fileRef.current?.click()}
          className={`${glass} flex justify-self-start rounded-full p-3.5`}
        >
          <MaskIcon name="image" size={24} />
        </button>
        <button
          type="button"
          aria-label={strings.shutter}
          disabled={camera !== "on" || working}
          onClick={() => void recognize([captureFrame(videoRef.current!)])}
          className="flex size-[76px] items-center justify-center justify-self-center rounded-full border-4 border-white disabled:opacity-50"
        >
          <span className="bg-turmeric size-14 rounded-full" />
        </button>
        <button
          type="button"
          disabled={count === 0 || working}
          onClick={() => setReviewing(true)}
          className="bg-basil text-body flex items-center gap-2 justify-self-end rounded-full py-2.5 pr-2.5 pl-4 font-semibold disabled:opacity-50"
        >
          {strings.done}
          <span className="text-caption text-basil min-w-6 rounded-full bg-white px-1.5 py-0.5 text-center font-bold">
            {count}
          </span>
        </button>
      </div>
      <Link
        href="/inventory/add"
        className="text-small self-center font-semibold text-white/80 underline"
      >
        {strings.typeInstead}
      </Link>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        data-testid="photo-input"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length > 0) void recognize(files.map(prepareFile));
        }}
      />
    </main>
  );
}
