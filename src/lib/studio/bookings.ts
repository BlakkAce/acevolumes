import { and, eq, gt } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { bookingHours, bookings } from "@/lib/db/schema";
import { freeSlots } from "./slots";

/** Opening hours and the times still free, or null while booking is closed. */
export async function openTimes() {
  const db = getDb();
  const [hours] = await db.select().from(bookingHours).where(eq(bookingHours.id, 1));
  if (!hours?.open) return null;
  const taken = await db
    .select({ startsAt: bookings.startsAt, endsAt: bookings.endsAt })
    .from(bookings)
    .where(and(eq(bookings.status, "booked"), gt(bookings.endsAt, new Date())));
  return { hours, slots: freeSlots(hours, taken) };
}
