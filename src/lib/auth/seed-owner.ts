import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { member, organization, user } from "@/lib/db/schema";

export type SeedOwnerInput = { email: string; name: string; household: string };

function slugify(value: string): string {
  const slug = value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "household";
}

/**
 * Creates the first account and its household (sign-ups are closed, so this
 * is the only way in). Safe to run again: existing rows are reused.
 */
export async function seedOwner(db: Database, input: SeedOwnerInput) {
  const email = input.email.trim().toLowerCase();
  return db.transaction(async (tx) => {
    let [owner] = await tx.select().from(user).where(eq(user.email, email));
    if (!owner) {
      [owner] = await tx
        .insert(user)
        .values({
          id: randomUUID(),
          email,
          name: input.name,
          emailVerified: true,
        })
        .returning();
    }

    const slug = slugify(input.household);
    let [household] = await tx
      .select()
      .from(organization)
      .where(eq(organization.slug, slug));
    if (!household) {
      [household] = await tx
        .insert(organization)
        .values({
          id: randomUUID(),
          name: input.household,
          slug,
          createdAt: new Date(),
        })
        .returning();
    }

    const [existing] = await tx
      .select()
      .from(member)
      .where(
        and(
          eq(member.userId, owner!.id),
          eq(member.organizationId, household!.id),
        ),
      );
    if (!existing) {
      await tx.insert(member).values({
        id: randomUUID(),
        userId: owner!.id,
        organizationId: household!.id,
        role: "owner",
        createdAt: new Date(),
      });
    }

    return { userId: owner!.id, householdId: household!.id };
  });
}
