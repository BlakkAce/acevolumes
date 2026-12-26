import { and, asc, desc, eq, gte, ne, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { clients, projects, teamMembers, timeEntries, timers } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { addDays, niceDay, today } from "@/lib/studio/form";
import { hours } from "@/lib/studio/time";
import { Blocked, CARD, INPUT, LABEL, PRIMARY, SECONDARY } from "../ui";
import { addTime, deleteTime, startTimer, stopTimer } from "./actions";
import { Clock } from "./clock";

export default async function TimePage({ params }: { params: Promise<{ gate: string }> }) {
  const { gate } = await params;
  const { member, blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;
  const admin = member.role === "admin";
  const db = getDb();
  const weekday = (new Date().getUTCDay() + 6) % 7;
  const monday = addDays(today(), -weekday);
  const [open, [running], entries] = await Promise.all([
    db.select({ id: projects.id, name: projects.name, client: sql<string>`coalesce(${clients.company}, ${clients.name})` }).from(projects).innerJoin(clients, eq(clients.id, projects.clientId)).where(ne(projects.status, "done")).orderBy(asc(projects.name)),
    db.select({ t: timers, project: projects.name }).from(timers).innerJoin(projects, eq(projects.id, timers.projectId)).where(eq(timers.memberId, member.id)),
    db.select({ t: timeEntries, who: teamMembers.name, project: projects.name }).from(timeEntries).innerJoin(teamMembers, eq(teamMembers.id, timeEntries.memberId)).innerJoin(projects, eq(projects.id, timeEntries.projectId)).where(and(gte(timeEntries.workedOn, monday), admin ? undefined : eq(timeEntries.memberId, member.id))).orderBy(desc(timeEntries.workedOn), desc(timeEntries.id)),
  ]);
  const totals = new Map<string, number>();
  for (const e of entries) totals.set(e.who, (totals.get(e.who) ?? 0) + e.t.minutes);
  const pick = (id: string) => (
    <div>
      <label htmlFor={id} className={LABEL}>Project</label>
      <select id={id} name="project_id" required defaultValue="" className={INPUT}>
        <option value="" disabled>Choose a project</option>
        {open.map((p) => <option key={p.id} value={p.id}>{p.name}{p.name.includes(p.client) ? "" : `, ${p.client}`}</option>)}
      </select>
    </div>
  );
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 lg:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Time</h1>
      {running && (
        <section className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl bg-[var(--fg)] p-5 text-[var(--bg)] sm:p-7">
          <p className="text-4xl font-semibold"><Clock since={running.t.startedAt.getTime()} /></p>
          <p className="min-w-0 flex-1 text-[16px]"><strong>{running.project}</strong>{running.t.note && <span className="block">{running.t.note}</span>}</p>
          <form action={stopTimer}><button className="h-12 cursor-pointer rounded-xl bg-white px-6 text-[16px] font-semibold text-[var(--fg)]">Stop and save</button></form>
        </section>
      )}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <form action={startTimer} className={`${CARD} space-y-4 p-5`}>
          <h2 className="text-xl font-semibold">{running ? "Switch to something else" : "Start the clock"}</h2>
          {pick("clock_project")}
          <input name="note" aria-label="What are you working on?" placeholder="What are you working on?" className={INPUT} />
          <button className={PRIMARY}>Start</button>
        </form>
        <form action={addTime} className={`${CARD} space-y-4 p-5`}>
          <h2 className="text-xl font-semibold">Add time by hand</h2>
          {pick("hand_project")}
          <div className="grid grid-cols-2 gap-3">
            <input name="hours" required inputMode="decimal" aria-label="Hours" placeholder="Hours, such as 1.5" className={INPUT} />
            <input name="worked_on" type="date" required aria-label="Day" defaultValue={today()} className={INPUT} />
          </div>
          <input name="note" aria-label="What you did" placeholder="What did you do?" className={INPUT} />
          <button className={SECONDARY}>Add time</button>
        </form>
      </div>
      <h2 className="mt-8 text-xl font-semibold">This week</h2>
      <p className="mt-2 text-[16px]">{[...totals].map(([who, m]) => `${admin ? `${who} ` : ""}${hours(m)}`).join(", ") || "No time added yet."}</p>
      <ul className="mt-3 divide-y divide-[var(--hairline)]">
        {entries.map(({ t, who, project }) => (
          <li key={t.id} className="flex items-center justify-between gap-4 py-2.5 text-[15px]">
            <span className="min-w-0"><strong>{project}</strong><span className="block text-[14px] text-[var(--fg-muted)]">{[admin && who, niceDay(t.workedOn), t.note].filter(Boolean).join(", ")}</span></span>
            <span className="flex shrink-0 items-center gap-2"><strong>{hours(t.minutes)}</strong><form action={deleteTime}><input type="hidden" name="id" value={t.id} /><button aria-label={`Delete ${hours(t.minutes)} on ${project}`} className="h-11 cursor-pointer px-2 text-[14px] font-semibold text-[#b3321d]">Delete</button></form></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
