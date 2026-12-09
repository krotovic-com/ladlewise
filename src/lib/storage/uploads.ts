import { randomUUID } from "node:crypto";
import { and, eq, inArray, lte } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { upload, uploadKind } from "@/lib/db/schema";
import type { FileStorage } from "./index";

export type UploadKind = (typeof uploadKind.enumValues)[number];

/** Claude accepts these; the browser converts other formats to JPEG. */
export const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;
export type ImageType = keyof typeof IMAGE_TYPES;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const HOUR = 3600 * 1000;
/** Photos never confirmed are removed after a day. */
const UNCONFIRMED_TTL = 24 * HOUR;
/** Receipts are kept 30 days after confirming, as the spec says. */
const RECEIPT_TTL = 30 * 24 * HOUR;

export function isImageType(type: string): type is ImageType {
  return Object.hasOwn(IMAGE_TYPES, type);
}

export async function createUpload(
  db: Database,
  storage: FileStorage,
  input: {
    householdId: string;
    userId: string | null;
    kind: UploadKind;
    mimeType: ImageType;
    bytes: Uint8Array;
  },
  now = new Date(),
) {
  if (input.bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new Error("Image is too large.");
  }
  const relativePath = `${input.householdId}/${randomUUID()}.${IMAGE_TYPES[input.mimeType]}`;
  await storage.put(relativePath, input.bytes);
  const [row] = await db
    .insert(upload)
    .values({
      householdId: input.householdId,
      kind: input.kind,
      path: relativePath,
      mimeType: input.mimeType,
      sizeBytes: input.bytes.byteLength,
      deleteAfter: new Date(now.getTime() + UNCONFIRMED_TTL),
      createdBy: input.userId,
    })
    .returning();
  return row!;
}

/** The household's uploads with these ids, with their bytes. */
export async function readUploads(
  db: Database,
  storage: FileStorage,
  householdId: string,
  ids: string[],
) {
  if (ids.length === 0) return [];
  const rows = await db
    .select()
    .from(upload)
    .where(and(eq(upload.householdId, householdId), inArray(upload.id, ids)));
  if (rows.length !== new Set(ids).size) throw new Error("Upload not found.");
  return Promise.all(
    rows.map(async (row) => ({ ...row, bytes: await storage.read(row.path) })),
  );
}

async function removeRows(
  db: Database,
  storage: FileStorage,
  rows: { id: string; path: string }[],
) {
  for (const row of rows) {
    await storage.remove(row.path);
    await db.delete(upload).where(eq(upload.id, row.id));
  }
}

/**
 * After the items are confirmed: fridge and shelf photos go right away,
 * receipts stay for 30 days.
 */
export async function settleUploads(
  db: Database,
  storage: FileStorage,
  householdId: string,
  ids: string[],
  now = new Date(),
) {
  if (ids.length === 0) return;
  const rows = await db
    .select()
    .from(upload)
    .where(and(eq(upload.householdId, householdId), inArray(upload.id, ids)));
  const receipts = rows.filter((r) => r.kind === "receipt");
  await removeRows(
    db,
    storage,
    rows.filter((r) => r.kind !== "receipt"),
  );
  if (receipts.length > 0) {
    await db
      .update(upload)
      .set({ deleteAfter: new Date(now.getTime() + RECEIPT_TTL) })
      .where(
        inArray(
          upload.id,
          receipts.map((r) => r.id),
        ),
      );
  }
}

/** Deletes these uploads now, whatever their kind. */
export async function discardUploads(
  db: Database,
  storage: FileStorage,
  householdId: string,
  ids: string[],
) {
  if (ids.length === 0) return;
  const rows = await db
    .select({ id: upload.id, path: upload.path })
    .from(upload)
    .where(and(eq(upload.householdId, householdId), inArray(upload.id, ids)));
  await removeRows(db, storage, rows);
}

/** Deletes every upload past its time. Run by the worker. */
export async function deleteExpiredUploads(
  db: Database,
  storage: FileStorage,
  now = new Date(),
): Promise<number> {
  const rows = await db
    .select({ id: upload.id, path: upload.path })
    .from(upload)
    .where(lte(upload.deleteAfter, now));
  await removeRows(db, storage, rows);
  return rows.length;
}
