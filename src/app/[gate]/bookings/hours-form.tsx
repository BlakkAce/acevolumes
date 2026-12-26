"use client";

import { useActionState } from "react";
import { INPUT, LABEL, PRIMARY } from "../styles";
import { saveHours } from "./actions";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export type HoursValue = { open: boolean; timezone: string; days: number[]; startMinute: number; endMinute: number; lengthMinutes: number; noticeHours: number };

export function HoursForm({ value, zones }: { value: HoursValue; zones: string[] }) {
  const [state, run, pending] = useActionState(saveHours, null);
  return (
    <form key={JSON.stringify(value)} action={run} className="space-y-5">
      <label className="flex cursor-pointer items-center gap-3 text-[16px] font-semibold">
        <input type="checkbox" name="open" value="yes" defaultChecked={value.open} className="h-5 w-5 accent-[var(--fg)]" />
        Let people book calls
      </label>
      <fieldset>
        <legend className={LABEL}>Days</legend>
        <div className="flex flex-wrap gap-2">
          {DAYS.map((d, i) => (
            <label key={d} className="flex h-11 cursor-pointer items-center gap-2 rounded-xl border hairline bg-white px-3 text-[15px]">
              <input type="checkbox" name="days" value={i} defaultChecked={value.days.includes(i)} className="h-4 w-4 accent-[var(--fg)]" />
              {d}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor="bh-start" className={LABEL}>From</label><input id="bh-start" name="start" type="time" required defaultValue={clock(value.startMinute)} className={INPUT} /></div>
        <div><label htmlFor="bh-end" className={LABEL}>Until</label><input id="bh-end" name="end" type="time" required defaultValue={clock(value.endMinute)} className={INPUT} /></div>
        <div>
          <label htmlFor="bh-length" className={LABEL}>Length of a call</label>
          <select id="bh-length" name="length" defaultValue={value.lengthMinutes} className={INPUT}>
            {[15, 20, 30, 45, 60].map((n) => <option key={n} value={n}>{n} minutes</option>)}
          </select>
        </div>
        <div><label htmlFor="bh-notice" className={LABEL}>Hours of notice you need</label><input id="bh-notice" name="notice" type="number" min={0} max={168} defaultValue={value.noticeHours} className={INPUT} /></div>
        <div className="sm:col-span-2">
          <label htmlFor="bh-zone" className={LABEL}>These hours are in this time zone</label>
          <select id="bh-zone" name="timezone" defaultValue={value.timezone} className={INPUT}>
            {zones.map((z) => <option key={z}>{z}</option>)}
          </select>
        </div>
      </div>
      <button type="submit" disabled={pending} className={PRIMARY}>{pending ? "Saving" : "Save hours"}</button>
      {state?.error && <p role="alert" className="text-[15px] font-semibold text-[#b3321d]">{state.error}</p>}
      {state?.done && <p role="status" className="text-[15px] font-semibold text-[#1a7044]">{state.done}</p>}
    </form>
  );
}
