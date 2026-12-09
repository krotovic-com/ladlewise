"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { MaskIcon } from "@/components/ui/mask-icon";
import { captureFrame, prepareFile } from "./photo-image";

export type CameraState = "starting" | "on" | "off";
export type UploadKind =
  "fridge" | "shelf" | "receipt" | "cook_chat" | "equipment";

const glass = "bg-white/18 text-white";

/** Starts the back camera into `videoRef` while `active` is true. */
export function useCamera(
  videoRef: RefObject<HTMLVideoElement | null>,
  active: boolean,
): CameraState {
  const [camera, setCamera] = useState<CameraState>("starting");
  useEffect(() => {
    if (!active) return;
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
  }, [active, videoRef]);
  return camera;
}

/** Uploads one photo with POST /api/uploads and returns its id. */
export async function uploadPhoto(
  blob: Blob,
  kind: UploadKind,
): Promise<string> {
  const form = new FormData();
  form.set("file", blob, "photo");
  form.set("kind", kind);
  const response = await fetch("/api/uploads", { method: "POST", body: form });
  if (response.status === 413) throw new Error("too_large");
  if (!response.ok) throw new Error("failed");
  return ((await response.json()) as { id: string }).id;
}

/**
 * The dark camera screen (Figma frame 03): close button, an optional
 * control next to it, the viewfinder with a status pill, then gallery,
 * shutter and done buttons. Photos come out as Blob promises.
 */
export function CameraScreen({
  title,
  closeLabel,
  onClose,
  topControl,
  active,
  message,
  galleryLabel,
  shutterLabel,
  busy,
  onPhotos,
  doneLabel,
  doneCount,
  onDone,
  footer,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  topControl?: React.ReactNode;
  active: boolean;
  /** Status text for the current camera state. */
  message: (camera: CameraState) => string;
  galleryLabel: string;
  shutterLabel: string;
  busy: boolean;
  onPhotos: (photos: Promise<Blob>[]) => void;
  doneLabel: string;
  doneCount: number;
  onDone: () => void;
  footer?: React.ReactNode;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const camera = useCamera(videoRef, active);

  return (
    <main className="bg-ink flex h-dvh flex-col gap-4 pt-[env(safe-area-inset-top)] pb-[calc(env(safe-area-inset-bottom)+16px)] text-white">
      <h1 className="sr-only">{title}</h1>
      <div className="flex min-h-11 items-center gap-3 px-4 pt-2">
        <button
          type="button"
          aria-label={closeLabel}
          onClick={onClose}
          className={`${glass} flex rounded-full p-2.5`}
        >
          <MaskIcon name="x" size={20} />
        </button>
        {topControl}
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
          <span className="flex-1">{message(camera)}</span>
        </p>
      </div>

      <div className="grid grid-cols-3 items-center px-6">
        <button
          type="button"
          aria-label={galleryLabel}
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className={`${glass} flex justify-self-start rounded-full p-3.5`}
        >
          <MaskIcon name="image" size={24} />
        </button>
        <button
          type="button"
          aria-label={shutterLabel}
          disabled={camera !== "on" || busy}
          onClick={() => onPhotos([captureFrame(videoRef.current!)])}
          className="flex size-[76px] items-center justify-center justify-self-center rounded-full border-4 border-white disabled:opacity-50"
        >
          <span className="bg-turmeric size-14 rounded-full" />
        </button>
        <button
          type="button"
          disabled={doneCount === 0 || busy}
          onClick={onDone}
          className="bg-basil text-body flex items-center gap-2 justify-self-end rounded-full py-2.5 pr-2.5 pl-4 font-semibold disabled:opacity-50"
        >
          {doneLabel}
          <span className="text-caption text-basil min-w-6 rounded-full bg-white px-1.5 py-0.5 text-center font-bold">
            {doneCount}
          </span>
        </button>
      </div>
      {footer}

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
          if (files.length > 0) onPhotos(files.map(prepareFile));
        }}
      />
    </main>
  );
}
