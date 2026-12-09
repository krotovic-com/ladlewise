import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getStorage } from "@/lib/storage/server";
import {
  createUpload,
  isImageType,
  MAX_IMAGE_BYTES,
} from "@/lib/storage/uploads";

/** Photo kinds the browser may upload here. */
const KINDS = ["fridge", "shelf", "receipt", "cook_chat", "equipment"] as const;
type Kind = (typeof KINDS)[number];

/** Saves one photo for the signed-in household. Answers `{ id }`. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user?.householdId) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const kind = form?.get("kind");
  if (
    !(file instanceof File) ||
    typeof kind !== "string" ||
    !KINDS.includes(kind as Kind)
  ) {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  if (!isImageType(file.type)) {
    return Response.json({ error: "unsupported_type" }, { status: 415 });
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return Response.json({ error: "too_large" }, { status: 413 });
  }
  const row = await createUpload(getDb(), getStorage(), {
    householdId: user.householdId,
    userId: user.id,
    kind: kind as Kind,
    mimeType: file.type,
    bytes: new Uint8Array(await file.arrayBuffer()),
  });
  return Response.json({ id: row.id }, { status: 201 });
}
