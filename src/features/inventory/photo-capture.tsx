"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { MaskIcon } from "@/components/ui/mask-icon";
import {
  addScanRoundAction,
  discardPhotosAction,
  draftFromPhotosAction,
  matchInventoryAction,
  undoScanRoundAction,
} from "./actions";
import { CameraScreen, uploadPhoto } from "./camera";
import type { ExpiryStrings } from "./expiry";
import type { Merge } from "./review-items";
import {
  ApproveView,
  plural,
  type RoundPhoto,
  type RoundStatus,
  RoundView,
} from "./scan-round";
import type { InventoryMatch } from "./server/items";
import type { DraftItem } from "./server/parse";
import type { LocationStrings, PhotoStrings } from "./strings";

type Mode = "fridge" | "receipt";
type View = "camera" | "round" | "approve";

/** Photos of one round are recognized together, so keep it small. */
const MAX_PHOTOS = 6;

type Round = {
  number: number;
  photos: RoundPhoto[];
  items: DraftItem[];
  status: RoundStatus;
};

type Saved = {
  count: number;
  undo: { added: string[]; restored: Merge[] };
};

/**
 * Photo entry in rounds (Figma 22–27). Each round: photograph a few items,
 * the AI recognizes them from all the round's photos together (add more
 * photos to help it), then approve. Items already at home are offered as
 * "add to what you have". After approval the camera is ready for the next
 * round, with a running count; "Hotovo" goes back to the inventory.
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
  const s = strings.scan;
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("fridge");
  const [view, setView] = useState<View>("camera");
  const [round, setRound] = useState<Round | null>(null);
  const [nextRound, setNextRound] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const [matches, setMatches] = useState<(InventoryMatch | null)[]>();
  const [total, setTotal] = useState(0);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [undoing, setUndoing] = useState(false);
  // The latest recognition; older answers are dropped.
  const request = useRef(0);
  // Photos of the open round, for code that runs after awaits.
  const photosRef = useRef<RoundPhoto[]>([]);

  const errorMessage = (reason: string) =>
    ({
      too_large: strings.tooLarge,
      budget_exceeded: strings.budgetExceeded,
      nothing: strings.nothing,
    })[reason] ?? strings.failed;

  function updateRound(changes: Partial<Round>) {
    setRound((r) => (r ? { ...r, ...changes } : r));
  }

  async function recognize(ids: string[]) {
    const seq = ++request.current;
    updateRound({ status: { kind: "working" } });
    try {
      const result = await draftFromPhotosAction(ids, mode);
      if (seq !== request.current) return;
      if (result.mode !== "ai") {
        updateRound({
          status: { kind: "error", message: errorMessage(result.reason ?? "") },
        });
      } else if (result.items.length === 0) {
        updateRound({
          items: [],
          status: { kind: "error", message: strings.nothing },
        });
      } else {
        updateRound({ items: result.items, status: { kind: "ready" } });
      }
    } catch {
      if (seq === request.current) {
        updateRound({ status: { kind: "error", message: strings.failed } });
      }
    }
  }

  async function addPhotos(blobs: Promise<Blob>[]) {
    setSaved(null);
    if (!round) {
      photosRef.current = [];
      setRound({
        number: nextRound,
        photos: [],
        items: [],
        status: { kind: "working" },
      });
    } else {
      updateRound({ status: { kind: "working" } });
    }
    setView("round");
    setUploading(true);
    let failure: string | undefined;
    for (const pending of blobs) {
      if (photosRef.current.length >= MAX_PHOTOS) break;
      try {
        const blob = await pending;
        const id = await uploadPhoto(blob, mode);
        photosRef.current = [
          ...photosRef.current,
          { id, url: URL.createObjectURL(blob) },
        ];
        updateRound({ photos: photosRef.current });
      } catch (error) {
        failure =
          error instanceof Error && error.message === "too_large"
            ? "too_large"
            : "failed";
      }
    }
    setUploading(false);
    if (photosRef.current.length === 0 || failure) {
      updateRound({
        status: { kind: "error", message: errorMessage(failure ?? "failed") },
      });
      if (photosRef.current.length === 0) return;
    }
    await recognize(photosRef.current.map((p) => p.id));
  }

  /** Ends the open round: its photos are deleted unless it was saved. */
  function endRound(discard: boolean) {
    request.current++;
    const photos = photosRef.current;
    if (discard && photos.length > 0) {
      void discardPhotosAction(photos.map((p) => p.id));
    }
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    photosRef.current = [];
    setRound(null);
    setMatches(undefined);
    setView("camera");
  }

  async function approve() {
    if (!round) return;
    setContinuing(true);
    try {
      setMatches(
        await matchInventoryAction(
          round.items.map(({ name, location }) => ({ name, location })),
        ),
      );
    } catch {
      // Without matches every item is simply new.
      setMatches(undefined);
    }
    setContinuing(false);
    setView("approve");
  }

  async function save(items: DraftItem[], merges: Merge[]) {
    const undo = await addScanRoundAction(
      items,
      merges,
      photosRef.current.map((p) => p.id),
    );
    const count = items.length + merges.length;
    setTotal((t) => t + count);
    setSaved({ count, undo });
    setNextRound((n) => n + 1);
    endRound(false);
  }

  async function undoSaved() {
    if (!saved) return;
    setUndoing(true);
    try {
      await undoScanRoundAction(saved.undo);
      setTotal((t) => t - saved.count);
      setSaved(null);
    } finally {
      setUndoing(false);
    }
  }

  function close() {
    endRound(true);
    router.push("/inventory");
  }

  if (round && view === "round") {
    return (
      <RoundView
        round={round.number}
        photos={round.photos}
        items={round.items}
        status={round.status}
        maxPhotos={MAX_PHOTOS}
        today={today}
        lang={lang}
        strings={strings}
        expiry={expiry}
        onAddPhoto={() => setView("camera")}
        onContinue={() => void approve()}
        onDiscard={() => endRound(true)}
        continuing={continuing}
      />
    );
  }

  if (round && view === "approve") {
    return (
      <ApproveView
        round={round.number}
        photos={round.photos.length}
        items={round.items}
        matches={matches}
        today={today}
        lang={lang}
        strings={strings}
        locations={locations}
        expiry={expiry}
        onBack={() => setView("round")}
        onDiscard={() => endRound(true)}
        onSave={save}
      />
    );
  }

  const message = (camera: string) => {
    if (uploading) return strings.working;
    if (camera === "off") return strings.noCamera;
    if (round) {
      const count = String(round.photos.length + 1);
      const unsure = round.items.find((item) => item.uncertain);
      return unsure
        ? s.aimClose.replace("{count}", count).replace("{name}", unsure.name)
        : s.aimMore.replace("{count}", count);
    }
    if (mode === "receipt") return strings.aim.receipt;
    return nextRound === 1
      ? s.aimFirst
      : s.aimNext.replace("{round}", String(nextRound));
  };

  const notice = saved && (
    <div
      role="status"
      className="bg-basil text-small flex w-full max-w-[420px] items-center gap-2.5 rounded-2xl px-3.5 py-3 font-semibold text-white shadow-lg"
    >
      <span className="text-basil flex size-5 items-center justify-center rounded-full bg-white">
        <MaskIcon name="check" size={12} />
      </span>
      <span className="flex-1">
        {plural(s.added, saved.count, lang).replace("{total}", String(total))}
      </span>
      <button
        type="button"
        disabled={undoing}
        onClick={() => void undoSaved()}
        className="text-turmeric underline disabled:opacity-50"
      >
        {s.undo}
      </button>
    </div>
  );

  return (
    <CameraScreen
      title={strings.title}
      closeLabel={strings.close}
      onClose={close}
      topControl={
        round ? (
          <p className="text-small flex-1 text-right font-semibold">
            <span className="rounded-full bg-white/18 px-3.5 py-2">
              {s.roundLabel.replace("{round}", String(round.number))}
            </span>
          </p>
        ) : (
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
        )
      }
      active={view === "camera"}
      message={message}
      notice={notice}
      galleryLabel={strings.gallery}
      drop={strings.drop}
      lens={strings.lens}
      shutterLabel={strings.shutter}
      busy={uploading}
      onPhotos={(photos) => void addPhotos(photos)}
      doneLabel={round ? s.toItems : strings.done}
      doneCount={round ? round.photos.length : total}
      onDone={() => (round ? setView("round") : router.push("/inventory"))}
      footer={
        !round && (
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
        )
      }
    />
  );
}
