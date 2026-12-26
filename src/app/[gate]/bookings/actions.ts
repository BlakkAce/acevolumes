"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { bookingHours, bookings, deals, interactions } from "@/lib/db/schema";
import { CALL_STEP } from "@/lib/studio/open-deal";
import { requireAdmin, requireSession } from "@/lib/studio/session";

const minutes = (v: FormDataEntryValue | null) => {
  const m = /^(\d\d):(\d\d)$/.exec(String(v ?? ""));
  return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
};
const refresh = () => {
  revalidatePath("/[gate]", "layout");
  revalidatePath("/book");
};

export type HoursState = { error?: string; done?: string } | null;

export async function saveHours(_: HoursState, fd: FormData): Promise<HoursState> {
  await requireAdmin();
  const timezone = String(fd.get("timezone") ?? "");
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    return { error: "Pick a time zone from the list." };
  }
  const row = {
    open: fd.get("open") === "yes",
    timezone,
    days: [...new Set(fd.getAll("days").map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
    startMinute: minutes(fd.get("start")),
    endMinute: minutes(fd.get("end")),
    lengthMinutes: [15, 20, 30, 45, 60].find((n) => n === Number(fd.get("length"))) ?? 30,
    noticeHours: Math.min(Math.max(Math.round(Number(fd.get("notice")) || 0), 0), 168),
  };
  if (!row.days.length) return { error: "Pick at least one day." };
  if (row.startMinute < 0 || row.endMinute - row.startMinute < row.lengthMinutes) {
    return { error: "The closing time must be later than the opening time." };
  }
  await getDb().insert(bookingHours).values({ id: 1, ...row }).onConflictDoUpdate({ target: bookingHours.id, set: row });
  refresh();
  return { done: row.open ? "Saved. People can book now." : "Saved. Booking is closed." };
}

export async function setBooking(fd: FormData) {
  await requireSession();
  const id = Number(fd.get("id"));
  const status = String(fd.get("status"));
  if (!Number.isSafeInteger(id) || !["done", "missed", "cancelled"].includes(status)) return;
  await getDb().transaction(async (tx) => {
    const [b] = await tx.update(bookings).set({ status }).where(eq(bookings.id, id)).returning();
    if (b?.clientId) {
      const said = { done: "Call held", missed: "Did not join the call", cancelled: "Call cancelled" }[status];
      await tx.insert(interactions).values({ clientId: b.clientId, type: "meeting", summary: said! });
      const now = new Date();
      await tx
        .update(deals)
        .set({ nextStep: status === "done" ? "Follow up after the call" : "Arrange a new call", nextFollowUpAt: now, updatedAt: now })
        .where(and(eq(deals.clientId, b.clientId), eq(deals.nextStep, CALL_STEP)));
    }
  });
  refresh();
}
