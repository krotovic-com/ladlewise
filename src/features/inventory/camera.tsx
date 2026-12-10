"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { MaskIcon } from "@/components/ui/mask-icon";
import { DESKTOP, useMediaQuery } from "@/components/ui/use-media-query";
import {
  backLenses,
  formatZoom,
  type Lens,
  lensNames,
  preferredLens,
  type ZoomRange,
  zoomPresets,
} from "./camera-lens";
import { captureFrame, prepareFile } from "./photo-image";

export type CameraState = "starting" | "on" | "off";
export type UploadKind =
  "fridge" | "shelf" | "receipt" | "cook_chat" | "equipment";

const glass = "bg-white/18 text-white";

/** The person's last lens and zoom, so the camera opens the same next time. */
const SAVED_KEY = "ladlewise.camera";
type SavedCamera = { deviceId: string; zoom?: number };

function readSaved(): SavedCamera | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "null");
    return typeof value?.deviceId === "string" ? value : undefined;
  } catch {
    return undefined;
  }
}

function save(value: SavedCamera) {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(value));
  } catch {
    // Private mode or storage full: the choice lasts until the page closes.
  }
}

// `zoom` is missing from TypeScript's DOM types.
type ZoomCapabilities = { zoom?: ZoomRange };
type ZoomSettings = { zoom?: number };

function applyZoom(track: MediaStreamTrack, zoom: number): Promise<void> {
  return track.applyConstraints({
    advanced: [{ zoom } as MediaTrackConstraintSet],
  });
}

/** Opens one camera; asks for zoom control where the browser offers it. */
async function openCamera(deviceId?: string): Promise<MediaStream> {
  const video: MediaTrackConstraints = {
    ...(deviceId
      ? { deviceId: { exact: deviceId } }
      : { facingMode: "environment" }),
    width: { ideal: 1920 },
    height: { ideal: 1440 },
  };
  try {
    // Chrome only reports the zoom range when it was asked for.
    return await navigator.mediaDevices.getUserMedia({
      video: { ...video, zoom: true } as MediaTrackConstraints,
      audio: false,
    });
  } catch (error) {
    if ((error as Error).name === "NotAllowedError") throw error;
    return navigator.mediaDevices.getUserMedia({ video, audio: false });
  }
}

function stopStream(stream: MediaStream | undefined) {
  stream?.getTracks().forEach((track) => track.stop());
}

export type CameraZoom = { presets: number[]; value: number };

export type Camera = {
  state: CameraState;
  /** Back cameras to choose from; empty or one when there is no choice. */
  lenses: Lens[];
  lensId?: string;
  selectLens: (deviceId: string) => void;
  /** Zoom steps, when the open camera can zoom. */
  zoom?: CameraZoom;
  setZoom: (zoom: number) => void;
};

/**
 * Starts the back camera into `videoRef` while `active` is true. Opens the
 * lens and zoom the person picked last time, else the main wide lens (some
 * phones otherwise open the telephoto one).
 */
export function useCamera(
  videoRef: RefObject<HTMLVideoElement | null>,
  active: boolean,
): Camera {
  const [state, setState] = useState<CameraState>("starting");
  const [lenses, setLenses] = useState<Lens[]>([]);
  const [lensId, setLensId] = useState<string>();
  const [zoom, setZoomState] = useState<CameraZoom>();
  // The lens the person tapped; reopens the camera.
  const [requested, setRequested] = useState<string>();
  const trackRef = useRef<MediaStreamTrack | null>(null);

  useEffect(() => {
    if (!active) return;
    let stream: MediaStream | undefined;
    let cancelled = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error();
        const saved = readSaved();
        let wanted = requested ?? saved?.deviceId;
        if (wanted) {
          stream = await openCamera(wanted).catch(() => undefined);
          if (!stream) wanted = undefined;
        }
        stream ??= await openCamera();
        if (cancelled) return stopStream(stream);
        const found = backLenses(
          await navigator.mediaDevices.enumerateDevices(),
        );
        let track = stream.getVideoTracks()[0];
        const preferred = preferredLens(found);
        if (
          !wanted &&
          preferred &&
          preferred.deviceId !== track.getSettings().deviceId
        ) {
          const better = await openCamera(preferred.deviceId).catch(
            () => undefined,
          );
          if (better) {
            stopStream(stream);
            stream = better;
            track = stream.getVideoTracks()[0];
          }
        }
        if (cancelled) return stopStream(stream);

        const current = track.getSettings().deviceId;
        const range = (track.getCapabilities?.() as ZoomCapabilities)?.zoom;
        const presets = range ? zoomPresets(range) : [];
        let value = (track.getSettings() as ZoomSettings).zoom ?? presets[0];
        const savedZoom =
          !requested && saved?.deviceId === current ? saved?.zoom : undefined;
        if (
          range &&
          savedZoom != null &&
          savedZoom >= range.min &&
          savedZoom <= range.max
        ) {
          await applyZoom(track, savedZoom)
            .then(() => (value = savedZoom))
            .catch(() => undefined);
        }
        trackRef.current = track;
        setLenses(found);
        setLensId(current);
        setZoomState(presets.length > 1 ? { presets, value } : undefined);

        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        if (!cancelled) setState("on");
      } catch {
        if (!cancelled) setState("off");
      }
    })();
    return () => {
      cancelled = true;
      trackRef.current = null;
      stopStream(stream);
    };
  }, [active, videoRef, requested]);

  return {
    state,
    lenses,
    lensId,
    selectLens: (deviceId) => {
      if (deviceId === lensId) return;
      save({ deviceId });
      setRequested(deviceId);
    },
    zoom,
    setZoom: (value) => {
      const track = trackRef.current;
      if (!track || !lensId) return;
      applyZoom(track, value)
        .then(() => {
          setZoomState((z) => (z ? { ...z, value } : z));
          save({ deviceId: lensId, zoom: value });
        })
        .catch(() => undefined);
    },
  };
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

export type DropStrings = { title: string; hint: string };

export type LensStrings = {
  lang: string;
  lens: string;
  zoom: string;
  kinds: { ultra: string; main: string; tele: string; multi: string };
};

function Chips<T extends string | number>({
  label,
  options,
  value,
  onSelect,
}: {
  label: string;
  options: { value: T; text: string; title?: string }[];
  value: T | undefined;
  onSelect: (value: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="bg-ink/70 text-caption flex gap-1 rounded-full p-1 font-bold"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          title={option.title}
          onClick={() => onSelect(option.value)}
          className={`flex min-h-9 min-w-9 items-center justify-center rounded-full px-2 ${
            option.value === value ? "text-ink bg-turmeric" : "text-white"
          }`}
        >
          {option.text}
        </button>
      ))}
    </div>
  );
}

/** Lens and zoom buttons over the viewfinder, like a phone's camera app. */
function LensControls({
  camera,
  strings,
}: {
  camera: Camera;
  strings: LensStrings;
}) {
  if (camera.state !== "on") return null;
  const choose = camera.lenses.length > 1;
  if (!choose && !camera.zoom) return null;
  const names = lensNames(camera.lenses, strings.kinds);
  return (
    <div className="absolute inset-x-0 top-3 flex flex-col items-center gap-2">
      {choose && (
        <Chips
          label={strings.lens}
          options={camera.lenses.map((lens, index) => ({
            value: lens.deviceId,
            text: names[index],
            title: lens.label,
          }))}
          value={camera.lensId}
          onSelect={camera.selectLens}
        />
      )}
      {camera.zoom && (
        <Chips
          label={strings.zoom}
          options={camera.zoom.presets.map((zoom) => ({
            value: zoom,
            text: formatZoom(zoom, strings.lang),
          }))}
          value={camera.zoom.value}
          onSelect={camera.setZoom}
        />
      )}
    </div>
  );
}

/**
 * The dark camera screen (Figma frame 03): close button, an optional
 * control next to it, the viewfinder with a status pill, then gallery,
 * shutter and done buttons. Photos come out as Blob promises.
 *
 * Tablets put the buttons in a column next to the viewfinder. Desktops
 * (with `drop` strings) get a drag-and-drop upload area instead of the camera.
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
  drop,
  lens,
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
  drop?: DropStrings;
  lens: LensStrings;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const upload = useMediaQuery(DESKTOP) && drop != null;
  const camera = useCamera(videoRef, active && !upload);
  const [dragging, setDragging] = useState(false);

  const fileInput = (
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
  );

  if (upload) {
    return (
      <main className="flex min-h-dvh flex-col">
        <header className="flex items-center gap-3 px-10 pt-8 pb-5">
          <button
            type="button"
            aria-label={closeLabel}
            onClick={onClose}
            className="bg-cream flex rounded-full p-2.5"
          >
            <MaskIcon name="x" size={20} />
          </button>
          <h1 className="font-display text-display font-bold">{title}</h1>
        </header>
        <div className="grid flex-1 grid-cols-[minmax(0,1fr)_360px] items-start gap-7 px-10 pb-8">
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              const files = Array.from(event.dataTransfer.files).filter((f) =>
                f.type.startsWith("image/"),
              );
              if (files.length > 0 && !busy) onPhotos(files.map(prepareFile));
            }}
            className={`flex min-h-[460px] flex-col items-center justify-center gap-4 rounded-[28px] border-2 border-dashed p-10 text-center ${
              dragging
                ? "border-basil bg-basil-soft"
                : "border-mustard bg-cream"
            }`}
          >
            <span className="bg-turmeric flex size-16 items-center justify-center rounded-2xl">
              <MaskIcon name="image" size={30} />
            </span>
            <h2 className="font-display text-h1 font-bold">{drop.title}</h2>
            <p className="text-body text-ink-muted max-w-[420px]">
              {drop.hint}
            </p>
            <Button
              variant="secondary"
              className="w-auto"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              {galleryLabel}
            </Button>
          </div>
          <aside className="bg-ink flex flex-col gap-4 rounded-[24px] p-5 text-white">
            {topControl}
            <p
              role="status"
              className="text-small flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-3"
            >
              <MaskIcon name="sparkle" size={18} />
              <span className="flex-1">{message("on")}</span>
            </p>
            {footer}
            <button
              type="button"
              disabled={doneCount === 0 || busy}
              onClick={onDone}
              className="bg-basil text-body flex h-[52px] items-center justify-center gap-2 rounded-md font-semibold disabled:opacity-50"
            >
              {doneLabel}
              <span className="text-caption text-basil min-w-6 rounded-full bg-white px-1.5 py-0.5 text-center font-bold">
                {doneCount}
              </span>
            </button>
          </aside>
        </div>
        {fileInput}
      </main>
    );
  }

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

      <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row md:gap-6">
        <div className="relative mx-4 flex flex-1 overflow-hidden rounded-3xl bg-black/40 md:mr-0">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`h-full w-full object-cover ${camera.state === "on" ? "" : "hidden"}`}
          />
          <LensControls camera={camera} strings={lens} />
          <p
            role="status"
            className="bg-ink/85 text-small absolute inset-x-4 bottom-4 flex items-center gap-2 rounded-2xl px-4 py-2.5"
          >
            <MaskIcon name="sparkle" size={18} />
            <span className="flex-1">{message(camera.state)}</span>
          </p>
        </div>

        <div className="grid grid-cols-3 items-center px-6 md:flex md:w-[150px] md:flex-col-reverse md:justify-center md:gap-8 md:pr-6 md:pl-0">
          <button
            type="button"
            aria-label={galleryLabel}
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className={`${glass} flex justify-self-start rounded-full p-3.5 md:self-center`}
          >
            <MaskIcon name="image" size={24} />
          </button>
          <button
            type="button"
            aria-label={shutterLabel}
            disabled={camera.state !== "on" || busy}
            onClick={() => onPhotos([captureFrame(videoRef.current!)])}
            className="flex size-[76px] items-center justify-center justify-self-center rounded-full border-4 border-white disabled:opacity-50 md:self-center"
          >
            <span className="bg-turmeric size-14 rounded-full" />
          </button>
          <button
            type="button"
            disabled={doneCount === 0 || busy}
            onClick={onDone}
            className="bg-basil text-body flex items-center gap-2 justify-self-end rounded-full py-2.5 pr-2.5 pl-4 font-semibold disabled:opacity-50 md:self-center"
          >
            {doneLabel}
            <span className="text-caption text-basil min-w-6 rounded-full bg-white px-1.5 py-0.5 text-center font-bold">
              {doneCount}
            </span>
          </button>
        </div>
      </div>
      {footer}
      {fileInput}
    </main>
  );
}
