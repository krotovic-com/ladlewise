import { and, count, desc, eq, gte, sql, sum } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import type { AiUseCase } from "@/lib/db/json-types";
import { aiUsage } from "@/lib/db/schema";

/** Months follow the household's clock, not UTC. */
export const SPEND_TIME_ZONE = "Europe/Prague";

const monthStart = sql`(date_trunc('month', now() at time zone ${SPEND_TIME_ZONE}) at time zone ${SPEND_TIME_ZONE})`;

export async function recordUsage(
  db: Database,
  row: typeof aiUsage.$inferInsert,
): Promise<void> {
  await db.insert(aiUsage).values(row);
}

/** EUR spent by the household since the start of this month. */
export async function monthSpendEur(
  db: Database,
  householdId: string,
): Promise<number> {
  const [row] = await db
    .select({ total: sum(aiUsage.costEur) })
    .from(aiUsage)
    .where(
      and(
        eq(aiUsage.householdId, householdId),
        gte(aiUsage.createdAt, monthStart),
      ),
    );
  return Number(row?.total ?? 0);
}

export type UsageByUseCase = {
  useCase: AiUseCase;
  calls: number;
  costEur: number;
};

/** This month's calls and cost per use case, most expensive first. */
export async function monthUsageByUseCase(
  db: Database,
  householdId: string,
): Promise<UsageByUseCase[]> {
  const total = sum(aiUsage.costEur);
  const rows = await db
    .select({
      useCase: aiUsage.useCase,
      calls: count(),
      costEur: total,
    })
    .from(aiUsage)
    .where(
      and(
        eq(aiUsage.householdId, householdId),
        gte(aiUsage.createdAt, monthStart),
      ),
    )
    .groupBy(aiUsage.useCase)
    .orderBy(desc(total));
  return rows.map((r) => ({
    useCase: r.useCase,
    calls: r.calls,
    costEur: Number(r.costEur ?? 0),
  }));
}
