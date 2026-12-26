"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { dbConfigured, getDb } from "@/lib/db";
import { bookings, clients, interactions } from "@/lib/db/schema";
import { cleanEmail, isEmail, tooManyAttempts } from "@/lib/studio/accounts";
import { openTimes } from "@/lib/studio/bookings";
import { CALL_STEP, openDeal } from "@/lib/studio/open-deal";

export type BookState = { error?: string; booked?: { start: number; end: number } } | null;

export async function bookCall(_: BookState, fd: FormData): Promise<BookState> {
  const str = (k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);
  if (str("_honey", 50) || !dbConfigured()) return { error: "Booking is not open right now." };
  const name = str("name", 120);
  const email = cleanEmail(str("email", 200));
  const phone = str("phone", 60) || null;
  const topic = str("topic", 2000) || null;
  const start = Number(str("start", 20));
  if (name.length < 2 || !isEmail(email)) return { error: "Please enter your name and a valid email." };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (await tooManyAttempts({ [`book:${ip}`]: 8 })) return { error: "Too many tries. Please wait ten minutes." };
  let timezone = str("timezone", 60);
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    timezone = "UTC";
  }

  const open = await openTimes();
  if (!open) return { error: "Booking is not open right now." };
  if (!open.slots.includes(start)) return { error: "That time has just gone. Please pick another." };
  const startsAt = new Date(start);
  const endsAt = new Date(start + open.hours.lengthMinutes * 6e4);

  const db = getDb();
  const clientId = await db.transaction(async (tx) => {
    // One booking at a time, so overlapping times cannot both get through.
    await tx.execute(sql`select pg_advisory_xact_lock(74201)`);
    const [clash] = await tx
      .select({ id: bookings.id })
      .from(bookings)
      .where(sql`${bookings.status} = 'booked' and ${bookings.startsAt} < ${endsAt.toISOString()} and ${bookings.endsAt} > ${startsAt.toISOString()}`)
      .limit(1);
    if (clash) return null;
    let [c] = await tx.select({ id: clients.id }).from(clients).where(eq(sql`lower(${clients.email})`, email)).limit(1);
    if (!c) [c] = await tx.insert(clients).values({ name, email, phone, source: "website", projectSummary: topic }).returning({ id: clients.id });
    const [row] = await tx
      .insert(bookings)
      .values({ clientId: c.id, name, email, phone, topic, startsAt, endsAt, timezone })
      .onConflictDoNothing()
      .returning({ id: bookings.id });
    if (!row) return null;
    await tx.insert(interactions).values({
      clientId: c.id,
      type: "meeting",
      summary: `Booked a call for ${startsAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC${topic ? `\n${topic}` : ""}`,
    });
    return c.id;
  });
  if (!clientId) return { error: "That time has just gone. Please pick another." };
  await openDeal({ clientId, title: "Discovery call", source: "website", notes: topic, nextStep: CALL_STEP, due: startsAt });
  revalidatePath("/[gate]", "layout");
  revalidatePath("/book");
  return { booked: { start, end: endsAt.getTime() } };
}
