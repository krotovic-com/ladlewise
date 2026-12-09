import "server-only";

import { count, eq } from "drizzle-orm";
import { getDb, member, organization } from "@/lib/db";

export async function householdSummary(householdId: string) {
  const db = getDb();
  const [[household], [members]] = await Promise.all([
    db
      .select({ name: organization.name })
      .from(organization)
      .where(eq(organization.id, householdId)),
    db
      .select({ n: count() })
      .from(member)
      .where(eq(member.organizationId, householdId)),
  ]);
  return { name: household?.name ?? "", members: members?.n ?? 0 };
}
