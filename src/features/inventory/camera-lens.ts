/**
 * Picking a back camera lens and zoom levels. Phones with several back
 * cameras list each lens as its own device, and browsers do not always open
 * the main one for `facingMode: "environment"`: some open the telephoto lens,
 * so the picture looks heavily zoomed in.
 */

export type LensKind = "ultra" | "main" | "tele" | "multi";

export type Lens = { deviceId: string; label: string; kind: LensKind };

const FRONT = /front|user|facing front|přední|selfie|facetime/i;
const ULTRA = /ultra|ultraširok|ultra-wide/i;
const TELE = /tele/i;
// iOS "virtual" cameras that switch lenses on their own.
const MULTI = /dual|triple|duální|trojit/i;
// Android Chrome names cameras "camera2 <n>, facing back".
const ANDROID_INDEX = /camera2?\s*(\d+)/i;

export function lensKind(label: string): LensKind {
  if (ULTRA.test(label)) return "ultra";
  if (TELE.test(label)) return "tele";
  if (MULTI.test(label)) return "multi";
  return "main";
}

function androidIndex(label: string): number {
  const match = ANDROID_INDEX.exec(label);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

/**
 * The back cameras among `devices`, in a stable order. Empty when the
 * browser hides labels (before the camera permission is granted).
 */
export function backLenses(
  devices: Pick<MediaDeviceInfo, "kind" | "deviceId" | "label">[],
): Lens[] {
  const cameras = devices.filter(
    (d) => d.kind === "videoinput" && d.deviceId !== "" && d.label !== "",
  );
  return cameras
    .filter((d) => !FRONT.test(d.label))
    .map((d) => ({
      deviceId: d.deviceId,
      label: d.label,
      kind: lensKind(d.label),
    }))
    .sort((a, b) => androidIndex(a.label) - androidIndex(b.label));
}

/**
 * The lens to use when the person has not chosen one: the first plain wide
 * camera (on Android the lowest-numbered back camera, which is the main
 * one), else whatever the browser opened.
 */
export function preferredLens(lenses: Lens[]): Lens | undefined {
  return lenses.find((lens) => lens.kind === "main") ?? lenses[0];
}

/** Short names for lens buttons: "0,5×", "1×", "Tele"; numbers if unsure. */
export function lensNames(
  lenses: Lens[],
  names: { ultra: string; main: string; tele: string; multi: string },
): string[] {
  const kinds = lenses.map((lens) => lens.kind);
  if (new Set(kinds).size !== kinds.length) {
    return lenses.map((_, index) => String(index + 1));
  }
  return kinds.map((kind) => names[kind]);
}

export type ZoomRange = { min: number; max: number };

/** Up to four zoom steps the camera supports, always starting at its widest. */
export function zoomPresets({ min, max }: ZoomRange): number[] {
  if (!(max > min)) return [];
  const steps = [min, 1, 2, 3, 5].filter((z) => z >= min && z <= max);
  return [...new Set(steps)].sort((a, b) => a - b).slice(0, 4);
}

/** "0,5×", "2×" in the app's language. */
export function formatZoom(zoom: number, lang: string): string {
  return `${zoom.toLocaleString(lang, { maximumFractionDigits: 1 })}×`;
}
