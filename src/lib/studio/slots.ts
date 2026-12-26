// Turns weekly opening hours into bookable moments, correct across time zones
// and clock changes. Pure, so it can be tested without a database.

export type Hours = {
  timezone: string;
  days: number[];
  startMinute: number;
  endMinute: number;
  lengthMinutes: number;
  noticeHours: number;
};

export const DAYS_AHEAD = 21;

/** How far a zone's wall clock is ahead of UTC at a given moment, in ms. */
function offsetAt(ms: number, timeZone: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    })
      .formatToParts(ms)
      .map((x) => [x.type, Number(x.value)]),
  );
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}

/** The moment a wall-clock time happens in a zone, or null if the clocks skip it. */
function toInstant(wall: number, timeZone: string): number | null {
  const first = wall - offsetAt(wall, timeZone);
  const ms = wall - offsetAt(first, timeZone);
  return ms + offsetAt(ms, timeZone) === wall ? ms : null;
}

export function freeSlots(h: Hours, taken: { startsAt: Date; endsAt: Date }[], now = Date.now()): number[] {
  const earliest = now + h.noticeHours * 36e5;
  const local = new Date(now + offsetAt(now, h.timezone));
  const slots: number[] = [];
  for (let d = 0; d <= DAYS_AHEAD; d++) {
    const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + d);
    if (!h.days.includes(new Date(midnight).getUTCDay())) continue;
    for (let m = h.startMinute; m + h.lengthMinutes <= h.endMinute; m += h.lengthMinutes) {
      const start = toInstant(midnight + m * 6e4, h.timezone);
      if (start === null || start < earliest) continue;
      const end = start + h.lengthMinutes * 6e4;
      if (!taken.some((t) => t.startsAt.getTime() < end && t.endsAt.getTime() > start)) slots.push(start);
    }
  }
  return slots;
}
