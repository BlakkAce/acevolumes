import Link from "next/link";
import { asc, desc, eq, ne } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { bookingHours, bookings } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { Blocked, CARD, SECONDARY } from "../ui";
import { setBooking } from "./actions";
import { HoursForm } from "./hours-form";

const LABEL: Record<string, string> = { done: "Held", missed: "Did not join", cancelled: "Cancelled" };
const CLOSED = { open: false, timezone: "UTC", days: [1, 2, 3, 4, 5], startMinute: 540, endMinute: 1020, lengthMinutes: 30, noticeHours: 12 };

export default async function BookingsPage({ params }: { params: Promise<{ gate: string }> }) {
  const { gate } = await params;
  const { member, blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;
  const db = getDb();
  const now = new Date();
  const [[hours], coming, past] = await Promise.all([
    db.select().from(bookingHours).where(eq(bookingHours.id, 1)),
    db.select().from(bookings).where(eq(bookings.status, "booked")).orderBy(asc(bookings.startsAt)),
    db.select().from(bookings).where(ne(bookings.status, "booked")).orderBy(desc(bookings.startsAt)).limit(20),
  ]);
  const zone = hours?.timezone ?? "UTC";
  const when = (d: Date, timeZone = zone) => d.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone });

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 lg:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Bookings</h1>
      <p className="mt-2 text-[16px]">
        {hours?.open ? <>People can book at <a href="/book" target="_blank" rel="noopener" className="font-semibold underline underline-offset-4">your booking page</a>. Times below are in {zone}.</> : "Booking is closed. Set your hours and switch it on."}
      </p>
      <div className={`mt-6 grid items-start gap-6 ${member.role === "admin" ? "lg:grid-cols-[1fr_24rem]" : ""}`}>
        <div>
          <h2 className="text-xl font-semibold">Coming up</h2>
          <ul className="mt-3 space-y-3">
            {coming.map((b) => (
              <li key={b.id} className={`${CARD} p-5`}>
                <p className="text-[17px] font-semibold">{when(b.startsAt)}{b.endsAt < now && " (time has passed)"}</p>
                {b.timezone !== zone && <p className="text-[14px] text-[var(--fg-muted)]">{when(b.startsAt, b.timezone)} for them ({b.timezone})</p>}
                <p className="mt-2 text-[15px]">
                  {b.clientId ? <Link href={`/${gate}/clients/${b.clientId}`} className="font-semibold underline underline-offset-4">{b.name}</Link> : b.name}
                  , <a href={`mailto:${b.email}`} className="break-all underline underline-offset-4">{b.email}</a>
                  {b.phone && `, ${b.phone}`}
                </p>
                {b.topic && <p className="mt-2 whitespace-pre-line text-[15px]">{b.topic}</p>}
                <form action={setBooking} className="mt-4 flex flex-wrap gap-2">
                  <input type="hidden" name="id" value={b.id} />
                  {b.startsAt < now && <button name="status" value="done" className={SECONDARY}>Call held</button>}
                  {b.startsAt < now && <button name="status" value="missed" className={SECONDARY}>Did not join</button>}
                  <button name="status" value="cancelled" className={`${SECONDARY} text-[#b3321d]`}>Cancel</button>
                </form>
              </li>
            ))}
            {coming.length === 0 && <li className="text-[15px]">No calls booked.</li>}
          </ul>
          {coming.length > 0 && <p className="mt-3 text-[14px]">Cancelling here does not tell the client. Email them too.</p>}
          {past.length > 0 && (
            <>
              <h2 className="mt-8 text-xl font-semibold">Earlier</h2>
              <ul className="mt-3 divide-y divide-[var(--hairline)] text-[15px]">
                {past.map((b) => <li key={b.id} className="flex flex-wrap justify-between gap-x-4 py-3"><span>{b.name}, {when(b.startsAt)}</span><span className="font-semibold">{LABEL[b.status] ?? b.status}</span></li>)}
              </ul>
            </>
          )}
        </div>
        {member.role === "admin" && (
          <section className={`${CARD} p-5`}>
            <h2 className="mb-5 text-xl font-semibold">Booking hours</h2>
            <HoursForm value={hours ?? CLOSED} zones={["UTC", ...Intl.supportedValuesOf("timeZone").filter((z) => z !== "UTC")]} />
          </section>
        )}
      </div>
    </div>
  );
}
