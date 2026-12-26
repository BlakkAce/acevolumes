"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import { bookCall } from "./actions";

const never = () => () => {};
const FIELD = "h-12 w-full rounded-xl border hairline bg-white px-3 text-[16px] outline-none focus:border-[var(--fg)]";
const PRIMARY = "inline-flex h-12 cursor-pointer items-center rounded-xl bg-[var(--accent)] px-6 text-[16px] font-semibold text-[var(--accent-fg)] disabled:bg-[#5a544a]";

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");

/** Times are shown in the visitor's own time zone, which only the browser knows. */
export function BookingForm({ slots, minutes }: { slots: number[]; minutes: number }) {
  const zone = useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone, () => "");
  const [state, run, pending] = useActionState(bookCall, null);
  const [day, setDay] = useState("");
  const [start, setStart] = useState(0);
  if (!zone) return <p className="min-h-96 text-[17px]">Loading times</p>;

  const fmt = (ms: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, ...o }).format(ms);
  const dayOf = (ms: number) => fmt(ms, { weekday: "short", day: "numeric", month: "short" });
  const time = (ms: number) => fmt(ms, { hour: "2-digit", minute: "2-digit" });
  const place = zone.split("/").pop()!.replace(/_/g, " ");

  if (state?.booked) {
    const { start: s, end } = state.booked;
    const google = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent("Call with AceVolumes")}&dates=${stamp(s)}/${stamp(end)}`;
    const ics = `data:text/calendar;charset=utf-8,${encodeURIComponent(
      ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AceVolumes//Booking//EN", "BEGIN:VEVENT", `UID:${s}@acevolumes`, `DTSTAMP:${stamp(s)}`, `DTSTART:${stamp(s)}`, `DTEND:${stamp(end)}`, "SUMMARY:Call with AceVolumes", "END:VEVENT", "END:VCALENDAR"].join("\r\n"),
    )}`;
    return (
      <div role="status" className="rounded-2xl border hairline bg-white p-6 sm:p-10">
        <h2 className="text-3xl font-semibold tracking-tight">Your call is booked</h2>
        <p className="mt-4 text-[18px]">{fmt(s, { weekday: "long", day: "numeric", month: "long" })}, {time(s)} to {time(end)} ({place} time).</p>
        <p className="mt-2 text-[17px]">We will contact you by email with how to join. Save the time now so you do not miss it.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href={google} target="_blank" rel="noopener" className={PRIMARY}>Add to Google Calendar</a>
          <a href={ics} download="acevolumes-call.ics" className="inline-flex h-12 items-center rounded-xl border hairline px-6 text-[16px] font-semibold">Other calendars</a>
        </div>
      </div>
    );
  }

  const days = [...new Set(slots.map(dayOf))];
  const shown = days.includes(day) ? day : days[0];
  const times = slots.filter((s) => dayOf(s) === shown);
  const chosen = times.includes(start) ? start : 0;
  const pill = (on: boolean) =>
    `min-h-12 cursor-pointer rounded-xl border px-4 text-[16px] font-semibold ${on ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--bg)]" : "hairline bg-white hover:border-[var(--fg)]"}`;
  return (
    <form action={run} className="grid gap-10 lg:grid-cols-2">
      <div>
        <h2 className="text-2xl font-semibold">Pick a time</h2>
        <p className="mt-2 text-[16px]">{minutes} minutes, shown in {place} time.</p>
        <div role="group" aria-label="Day" className="mt-5 flex flex-wrap gap-2">
          {days.map((d) => <button key={d} type="button" aria-pressed={d === shown} onClick={() => setDay(d)} className={pill(d === shown)}>{d}</button>)}
        </div>
        <div role="group" aria-label="Time" className="mt-6 grid grid-cols-3 gap-2 border-t hairline pt-6 sm:grid-cols-4">
          {times.map((t) => <button key={t} type="button" aria-pressed={t === chosen} onClick={() => setStart(t)} className={pill(t === chosen)}>{time(t)}</button>)}
        </div>
      </div>
      <div className="space-y-4">
        <h2 className="text-2xl font-semibold">Your details</h2>
        {state?.error && <p role="alert" className="rounded-xl bg-[#b3321d] px-4 py-3 text-[16px] font-semibold text-white">{state.error}</p>}
        <input type="hidden" name="start" value={chosen || ""} />
        <input type="hidden" name="timezone" value={zone} />
        <input type="text" name="_honey" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px]" />
        <div>
          <label htmlFor="bk-name" className="mb-1.5 block text-[15px] font-semibold">Name</label>
          <input id="bk-name" name="name" required minLength={2} maxLength={120} autoComplete="name" className={FIELD} />
        </div>
        <div>
          <label htmlFor="bk-email" className="mb-1.5 block text-[15px] font-semibold">Email</label>
          <input id="bk-email" name="email" type="email" required autoComplete="email" className={FIELD} />
        </div>
        <div>
          <label htmlFor="bk-phone" className="mb-1.5 block text-[15px] font-semibold">Phone or WhatsApp (optional)</label>
          <input id="bk-phone" name="phone" type="tel" autoComplete="tel" className={FIELD} />
        </div>
        <div>
          <label htmlFor="bk-topic" className="mb-1.5 block text-[15px] font-semibold">What would you like to talk about?</label>
          <textarea id="bk-topic" name="topic" rows={3} maxLength={2000} className={`${FIELD} h-auto py-3`} />
        </div>
        <button type="submit" disabled={pending || !chosen} className={PRIMARY}>
          {pending ? "Booking" : chosen ? `Book ${shown}, ${time(chosen)}` : "Pick a time first"}
        </button>
      </div>
    </form>
  );
}
