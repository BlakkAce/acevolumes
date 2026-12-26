import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { deals } from "@/lib/db/schema";
import { OPEN_STAGES } from "./deals";

/** Next step of a deal made by the booking page; it changes once the call is held or cancelled. */
export const CALL_STEP = "Hold the booked call";

/**
 * Puts a new lead on the pipeline board. A client who already has an open deal
 * keeps it. Never throws: a lead must be stored even if its deal cannot be.
 */
export async function openDeal({ nextStep, due, ...d }: {
  clientId: number;
  title: string;
  service?: string | null;
  source: string;
  value?: string | null;
  currency?: string;
  notes?: string | null;
  nextStep?: string;
  due?: Date;
}): Promise<number | null> {
  try {
    const db = getDb();
    const [open] = await db
      .select({ id: deals.id })
      .from(deals)
      .where(and(eq(deals.clientId, d.clientId), inArray(deals.stage, OPEN_STAGES)))
      .limit(1);
    if (open) return null;
    const [row] = await db.insert(deals).values({
      ...d,
      currency: d.currency || "USD",
      nextStep: nextStep ?? "Make first contact",
      nextFollowUpAt: due ?? new Date(),
    }).returning({ id: deals.id });
    return row.id;
  } catch (err) {
    console.error("openDeal failed", err instanceof Error ? err.message : err);
    return null;
  }
}
