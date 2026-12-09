import "server-only";

import { count, eq } from "drizzle-orm";
import { getDb, passkey } from "@/lib/db";

export async function userHasPasskey(userId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ n: count() })
    .from(passkey)
    .where(eq(passkey.userId, userId));
  return (row?.n ?? 0) > 0;
}
