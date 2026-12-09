/** Claude's sweet spot: larger images are scaled down anyway. */
export const MAX_IMAGE_SIDE = 1568;
const PASS_THROUGH_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PASS_THROUGH_BYTES = 2 * 1024 * 1024;

/** Scales a source to fit MAX_IMAGE_SIDE and encodes it as JPEG. */
async function encode(
  source: CanvasImageSource,
  width: number,
  height: number,
): Promise<Blob> {
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))),
      "image/jpeg",
      0.85,
    ),
  );
}

/** One frame of the camera preview, ready to upload. */
export function captureFrame(video: HTMLVideoElement): Promise<Blob> {
  return encode(video, video.videoWidth, video.videoHeight);
}

/**
 * A picked file, ready to upload. Small images in a format Claude reads are
 * sent unchanged; everything else is scaled and re-encoded.
 */
export async function prepareFile(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    if (
      PASS_THROUGH_TYPES.includes(file.type) &&
      file.size <= PASS_THROUGH_BYTES &&
      Math.max(bitmap.width, bitmap.height) <= MAX_IMAGE_SIDE
    ) {
      return file;
    }
    return await encode(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}
