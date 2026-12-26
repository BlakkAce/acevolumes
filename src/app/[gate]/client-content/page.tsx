import Link from "next/link";
import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { clients, contentItems } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { APPROVAL } from "@/lib/studio/files";
import { today } from "@/lib/studio/form";
import { Blocked, CARD, INPUT, LABEL, PRIMARY, SECONDARY } from "../ui";
import { saveItem, setItem } from "./actions";

const CHANNELS = ["Instagram", "Facebook", "LinkedIn", "TikTok", "X", "YouTube", "Pinterest", "Email", "Blog"];
const shift = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};

export default async function ClientContentPage({ params, searchParams }: { params: Promise<{ gate: string }>; searchParams: Promise<{ month?: string; client?: string }> }) {
  const { gate } = await params;
  const { blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;
  const q = await searchParams;
  const month = /^20\d\d-(0[1-9]|1[0-2])$/.test(q.month ?? "") ? q.month! : today().slice(0, 7);
  const clientId = Number(q.client) || 0;
  const who = sql<string>`coalesce(${clients.company}, ${clients.name})`;
  const db = getDb();
  const [items, roster] = await Promise.all([
    db.select({ i: contentItems, client: who }).from(contentItems).innerJoin(clients, eq(clients.id, contentItems.clientId)).where(and(gte(contentItems.goesOutOn, `${month}-01`), lt(contentItems.goesOutOn, `${shift(month, 1)}-01`), clientId ? eq(contentItems.clientId, clientId) : undefined)).orderBy(asc(contentItems.goesOutOn), asc(contentItems.id)),
    db.select({ id: clients.id, client: who }).from(clients).orderBy(asc(who)),
  ]);
  const at = (m: string) => `/${gate}/client-content?month=${m}${clientId ? `&client=${clientId}` : ""}`;
  const fields = (i?: typeof contentItems.$inferSelect) => {
    const n = i?.id ?? "new";
    return (
      <>
        <div><label htmlFor={`channel${n}`} className={LABEL}>Where</label><select id={`channel${n}`} name="channel" defaultValue={i?.channel} className={INPUT}>{CHANNELS.map((c) => <option key={c}>{c}</option>)}</select></div>
        <div><label htmlFor={`day${n}`} className={LABEL}>Goes out on</label><input id={`day${n}`} name="goes_out_on" type="date" required defaultValue={i?.goesOutOn ?? (month === today().slice(0, 7) ? today() : `${month}-01`)} className={INPUT} /></div>
        <div className="sm:col-span-2"><label htmlFor={`caption${n}`} className={LABEL}>Words</label><textarea id={`caption${n}`} name="caption" required rows={4} maxLength={5000} defaultValue={i?.caption} className={`${INPUT} !h-auto py-3`} /></div>
        <div className="sm:col-span-2"><label htmlFor={`link${n}`} className={LABEL}>Link to the design or video</label><input id={`link${n}`} name="link" type="url" placeholder="https://" defaultValue={i?.link ?? ""} className={INPUT} /></div>
      </>
    );
  };
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 lg:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Client content</h1>
      <p className="mt-2 max-w-2xl text-[16px]">Plan posts for clients and get their yes in the portal before anything goes out. You post it yourself once it is approved.</p>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Link href={at(shift(month, -1))} className={SECONDARY}>Earlier</Link>
        <h2 className="min-w-40 text-center text-xl font-semibold">{new Date(`${month}-01`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
        <Link href={at(shift(month, 1))} className={SECONDARY}>Later</Link>
        <form className="flex min-w-0 flex-1 basis-64 gap-2 sm:justify-end">
          <input type="hidden" name="month" value={month} />
          <select name="client" aria-label="Client" defaultValue={clientId || ""} className={`${INPUT} min-w-0 sm:!w-56`}><option value="">All clients</option>{roster.map((c) => <option key={c.id} value={c.id}>{c.client}</option>)}</select>
          <button className={SECONDARY}>Show</button>
        </form>
      </div>
      <ul className="mt-6 space-y-3">
        {items.map(({ i, client }) => (
          <li key={i.id} className={`${CARD} p-4 sm:p-5`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <p className="text-[16px] font-semibold">{new Date(i.goesOutOn).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}, {i.channel}, {client}</p>
              <strong className="text-[15px]" style={{ color: APPROVAL[i.status].tint }}>{APPROVAL[i.status].label}</strong>
            </div>
            <p className="mt-2 whitespace-pre-line break-words text-[15px]">{i.caption}</p>
            {i.link && <a href={i.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[15px] font-semibold underline underline-offset-4">Open the design</a>}
            {i.feedback && <p className="mt-3 whitespace-pre-line rounded-lg bg-[var(--bg-2)] p-3 text-[15px]"><strong>Client: </strong>{i.feedback}</p>}
            <form action={setItem} className="mt-3 flex flex-wrap gap-2">
              <input type="hidden" name="id" value={i.id} />
              {(i.status === "draft" || i.status === "changes") && <button name="do" value="ask" className={SECONDARY}>Ask for approval</button>}
              {i.status === "approved" && <button name="do" value="posted" className={PRIMARY}>Mark as posted</button>}
              <button name="do" value="delete" className="h-11 cursor-pointer px-2 text-[14px] font-semibold text-[#b3321d]">Delete</button>
            </form>
            {i.status !== "posted" && (
              <details key={`${i.caption}${i.goesOutOn}${i.channel}${i.link}`} className="mt-1">
                <summary className="inline-flex h-11 cursor-pointer items-center text-[14px] font-semibold underline underline-offset-4">Change</summary>
                <form action={saveItem} className="mt-2 grid gap-4 sm:grid-cols-2"><input type="hidden" name="id" value={i.id} />{fields(i)}<button className={`${PRIMARY} justify-self-start`}>Save as draft</button></form>
              </details>
            )}
          </li>
        ))}
        {items.length === 0 && <li className="text-[16px]">Nothing planned this month.</li>}
      </ul>
      <form key={`${month}${clientId}${items.length}`} action={saveItem} className={`${CARD} mt-6 grid gap-4 p-5 sm:grid-cols-2 sm:p-7`}>
        <h2 className="text-xl font-semibold sm:col-span-2">Plan a post</h2>
        <div className="sm:col-span-2"><label htmlFor="client_id" className={LABEL}>Client</label><select id="client_id" name="client_id" required defaultValue={clientId || ""} className={INPUT}><option value="" disabled>Choose a client</option>{roster.map((c) => <option key={c.id} value={c.id}>{c.client}</option>)}</select></div>
        {fields()}
        <button className={`${PRIMARY} justify-self-start`}>Add to plan</button>
      </form>
    </div>
  );
}
