import Link from "next/link";
import { after } from "next/server";
import { asc, count, desc, gte, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { leadSearches, prospectEmails, prospects } from "@/lib/db/schema";
import { footer } from "@/lib/leads/copy";
import { COUNTRIES, FINDINGS, KINDS } from "@/lib/leads/kinds";
import { mailbox, mailboxReady } from "@/lib/leads/mailbox";
import { canSend, checkReplies, leadConfig } from "@/lib/leads/run";
import { studioAccess } from "@/lib/studio/access";
import { niceDay } from "@/lib/studio/form";
import { placesConfigured } from "@/lib/studio/places";
import { Blocked, CARD, INPUT, LABEL, PRIMARY, SECONDARY } from "../ui";
import { addList, addSearch, approve, approveAll, deleteSearch, neverEmail, runNow, saveSettings, skip, toggleSearch } from "./actions";
import { RunButton } from "./run-button";

export const maxDuration = 300;

const VIEWS = {
  ready: { label: "Ready to email", statuses: ["ready", "approved"], empty: "Nothing is ready yet. Add a search below, then run it." },
  emailed: { label: "Emailed", statuses: ["contacted", "finished"], empty: "No emails have gone out yet." },
  replied: { label: "Replied", statuses: ["replied"], empty: "No replies yet. When someone answers, they appear here, in your Inbox and in Deals." },
  call: { label: "To call", statuses: ["call"], empty: "Businesses with no email address but a phone number appear here." },
  other: { label: "Left out", statuses: ["no_fit", "unchecked", "skipped", "stopped"], empty: "Nobody has been left out." },
} as const;
type View = keyof typeof VIEWS;
const SMALL = "inline-flex h-11 cursor-pointer items-center px-2 text-[15px] font-semibold underline underline-offset-4";

export default async function ScoutPage({ params, searchParams }: { params: Promise<{ gate: string }>; searchParams: Promise<{ show?: string }> }) {
  const { gate } = await params;
  const { member, blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;
  const asked = (await searchParams).show ?? "ready";
  const show: View = Object.hasOwn(VIEWS, asked) ? (asked as View) : "ready";
  const db = getDb();
  const [s, tally, searches, list, [{ n: today }]] = await Promise.all([
    leadConfig(),
    db.select({ status: prospects.status, n: count() }).from(prospects).groupBy(prospects.status),
    db.select().from(leadSearches).orderBy(asc(leadSearches.id)),
    db.select().from(prospects).where(inArray(prospects.status, [...VIEWS[show].statuses])).orderBy(desc(prospects.score), desc(prospects.id)).limit(60),
    db.select({ n: count() }).from(prospectEmails).where(gte(prospectEmails.createdAt, new Date(new Date().setUTCHours(0, 0, 0, 0)))),
  ]);
  after(checkReplies);
  const admin = member.role === "admin";
  const n = (v: View) => tally.filter((t) => (VIEWS[v].statuses as readonly string[]).includes(t.status)).reduce((a, t) => a + t.n, 0);
  const waiting = tally.find((t) => t.status === "found")?.n ?? 0;
  const ready = list.filter((p) => p.status === "ready");
  const steps = [
    { done: searches.length > 0 || tally.length > 0, text: "Add a search: a kind of business and a city" },
    { done: s.senderName.length > 1 && s.postalAddress.length > 9, text: "Fill in your name and business address under Sending" },
    { done: mailboxReady(), text: "Connect the mailbox: add LEADS_MAILBOX and LEADS_MAILBOX_PASSWORD in Vercel, then redeploy" },
  ];
  const id = (p: { id: number }) => <input type="hidden" name="id" value={p.id} />;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Lead finder</h1>
          <p className="mt-2 max-w-[60ch] text-[16px]">Every day it finds businesses, checks their websites and writes to the ones we can help. Anyone who answers lands in your Inbox.</p>
        </div>
        <form action={runNow} className="flex flex-wrap items-center gap-3"><RunButton /></form>
      </div>
      <p className="mt-3 text-[15px]">
        {!s.active ? <strong>Switched off. </strong> : !canSend(s) ? <strong>Finding and checking only. Nothing is sent until setup is finished. </strong> : <strong>{s.autoSend ? "Emails go out by themselves on weekdays. " : "Emails wait for your approval. "}</strong>}
        {today} of {s.dailyLimit} sent today{waiting > 0 && `, ${waiting} businesses still to check`}.
        {s.lastRunAt && s.lastResult && <span className="block text-[14px] text-[var(--fg-muted)]">Last run {niceDay(s.lastRunAt)}: {s.lastResult}</span>}
      </p>

      {steps.some((x) => !x.done) && (
        <section className={`${CARD} mt-6 p-5`}>
          <h2 className="text-lg font-semibold">Finish setting up</h2>
          <ol className="mt-3 space-y-2 text-[16px]">
            {steps.map((x) => <li key={x.text} className={x.done ? "text-[var(--fg-muted)]" : "font-semibold"}>{x.done ? "Done: " : "To do: "}{x.text}</li>)}
          </ol>
        </section>
      )}

      <nav aria-label="Prospects" className="mt-6 flex flex-wrap gap-2">
        {(Object.keys(VIEWS) as View[]).map((v) => (
          <Link key={v} href={`/${gate}/scout?show=${v}`} aria-current={v === show ? "page" : undefined} className={v === show ? PRIMARY : SECONDARY}>{VIEWS[v].label} ({n(v)})</Link>
        ))}
      </nav>

      {show === "ready" && ready.length > 0 && (
        <form action={approveAll} className="mt-4 flex flex-wrap items-center gap-3">
          <input type="hidden" name="ids" value={ready.map((p) => p.id).join(",")} />
          <button className={SECONDARY}>Approve all {ready.length} on this page</button>
          <span className="text-[15px]">Approved emails go out on the next run.</span>
        </form>
      )}

      <ul className="mt-4 space-y-3">
        {list.map((p) => (
          <li key={p.id} className={`${CARD} p-5`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">{p.name}{p.status === "approved" && <span className="ml-2 rounded-full bg-[#e3f1e8] px-2.5 py-0.5 text-[13px] text-[#14613d]">Approved</span>}</h2>
                <p className="break-words text-[15px]">
                  {p.website && <a href={p.website} target="_blank" rel="noreferrer noopener" className="underline underline-offset-4">{p.host}</a>}
                  {p.email && <span>{p.website && ", "}{p.email}</span>}
                  {p.phone && <span>, <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} className="underline underline-offset-4">{p.phone}</a></span>}
                  {p.place && <span className="text-[var(--fg-muted)]">, {p.place}</span>}
                </p>
              </div>
              {show === "ready" && (
                <div className="flex gap-2">
                  {p.status === "ready" && <form action={approve}>{id(p)}<input type="hidden" name="subject" value={p.subject ?? ""} /><input type="hidden" name="body" value={p.body ?? ""} /><button className={PRIMARY}>Approve</button></form>}
                  <form action={skip}>{id(p)}<button className={SECONDARY}>Skip</button></form>
                </div>
              )}
              {show === "call" && <form action={skip}>{id(p)}<button className={SECONDARY}>Done with this one</button></form>}
              {show === "emailed" && (
                <div className="flex gap-2">
                  {p.status === "contacted" && <form action={skip}>{id(p)}<button className={SECONDARY}>Stop follow-ups</button></form>}
                  <form action={neverEmail}>{id(p)}<button className={SMALL}>Never email</button></form>
                </div>
              )}
              {p.clientId && <Link href={`/${gate}/inbox?client=${p.clientId}`} className={PRIMARY}>Open conversation</Link>}
            </div>
            {p.findings.length > 0 && <p className="mt-2 text-[15px]"><strong>Found:</strong> {p.findings.map((f) => FINDINGS[f]?.label).filter(Boolean).join("; ")}</p>}
            {p.note && <p className="mt-1 text-[15px] text-[var(--fg-muted)]">{p.note}</p>}
            {show === "emailed" && <p className="mt-1 text-[15px]">{p.step} of 3 emails sent{p.nextOn ? `, next one from ${niceDay(p.nextOn)}` : ", no more to come"}.</p>}
            {show === "ready" && (
              <details className="mt-2">
                <summary className="flex h-11 cursor-pointer items-center text-[15px] font-semibold">Read or edit the email</summary>
                <form action={approve} key={`${p.subject}${p.body}`} className="grid gap-3 pt-1">
                  {id(p)}
                  <div><label className={LABEL} htmlFor={`s${p.id}`}>Subject</label><input id={`s${p.id}`} name="subject" required maxLength={200} defaultValue={p.subject ?? ""} className={INPUT} /></div>
                  <div><label className={LABEL} htmlFor={`b${p.id}`}>Email</label><textarea id={`b${p.id}`} name="body" required maxLength={3000} rows={14} defaultValue={p.body ?? ""} className={`${INPUT} !h-auto py-3`} /></div>
                  <p className="whitespace-pre-line break-words text-[14px] text-[var(--fg-muted)]">Added underneath:{footer(s.senderName || "[your name]", s.postalAddress || "[your business address]", "their-link")}</p>
                  <button className={`${SECONDARY} justify-self-start`}>Save and approve</button>
                </form>
              </details>
            )}
          </li>
        ))}
        {list.length === 0 && <li className={`${CARD} p-5 text-[16px]`}>{VIEWS[show].empty}</li>}
      </ul>
      {n(show) > list.length && <p className="mt-3 text-[15px]">Showing the strongest {list.length} of {n(show)}.</p>}

      <section className="mt-10">
        <h2 className="text-2xl font-semibold tracking-tight">Who to look for</h2>
        <form action={addSearch} className={`${CARD} mt-4 grid items-end gap-4 p-5 sm:grid-cols-[1fr_1fr_1fr_auto]`}>
          <div><label htmlFor="kind" className={LABEL}>Kind of business</label><select id="kind" name="kind" className={INPUT}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
          <div><label htmlFor="place" className={LABEL}>Cities</label><input id="place" name="place" required minLength={2} maxLength={2000} placeholder="Austin, Texas; Dallas, Texas" aria-describedby="place-hint" className={INPUT} /></div>
          <div><label htmlFor="country" className={LABEL}>Country</label><select id="country" name="country" className={INPUT}>{Object.entries(COUNTRIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <button className={PRIMARY}>Add search</button>
          <p id="place-hint" className="text-[14px] sm:col-span-4">Add several cities at once with a semicolon between them. Hair and beauty, trades, car repair, mortgage and accounting firms tend to need the most help; dentists the least.</p>
        </form>
        <ul className="mt-3 divide-y divide-[var(--hairline)]">
          {searches.map((q) => (
            <li key={q.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-[16px]">
              <span><strong>{KINDS[q.kind]?.label}</strong> in {q.place}<span className={`block text-[14px] ${q.error ? "text-[#b3321d]" : "text-[var(--fg-muted)]"}`}>{q.error ?? (!q.active ? "Paused" : q.fetchedAt ? `${q.found} businesses found` : "Starts on the next run")}</span></span>
              <span className="flex gap-2">
                <form action={toggleSearch}>{id(q)}<input type="hidden" name="active" value={q.active ? "no" : "yes"} /><button className={SMALL}>{q.active ? "Pause" : "Resume"}</button></form>
                <form action={deleteSearch}>{id(q)}<button aria-label={`Delete ${KINDS[q.kind]?.label} in ${q.place}`} className={SMALL}>Delete</button></form>
              </span>
            </li>
          ))}
        </ul>
        <details className="mt-3">
          <summary className="flex h-11 cursor-pointer items-center text-[16px] font-semibold">Add your own list</summary>
          <form action={addList} className={`${CARD} grid gap-3 p-5`}>
            <label htmlFor="list" className="text-[15px]">One business per line, as <strong>Name | website</strong>. Up to 300. They are checked first on the next run.</label>
            <textarea id="list" name="list" required rows={6} placeholder={"Golden Lending | goldenlending.com"} className={`${INPUT} !h-auto py-3`} />
            <button className={`${SECONDARY} justify-self-start`}>Add them</button>
          </form>
        </details>
        {placesConfigured() && <p className="mt-2 text-[15px]"><Link href={`/${gate}/scout/search`} className="font-semibold underline underline-offset-4">Search Google by hand</Link></p>}
        <p className="mt-3 text-[14px] text-[var(--fg-muted)]">Business listings © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline underline-offset-4">OpenStreetMap contributors</a>.</p>
      </section>

      {admin && (
        <section className="mt-10">
          <h2 className="text-2xl font-semibold tracking-tight">Sending</h2>
          <form action={saveSettings} key={JSON.stringify([s.senderName, s.postalAddress, s.dailyLimit, s.autoSend, s.active])} className={`${CARD} mt-4 grid gap-4 p-5 sm:grid-cols-2 sm:p-7`}>
            <div><label htmlFor="sender_name" className={LABEL}>Name on the emails</label><input id="sender_name" name="sender_name" maxLength={80} defaultValue={s.senderName} className={INPUT} /></div>
            <div><label htmlFor="daily_limit" className={LABEL}>Most emails per day (up to 50)</label><input id="daily_limit" name="daily_limit" type="number" min={1} max={50} defaultValue={s.dailyLimit} className={INPUT} /></div>
            <div className="sm:col-span-2"><label htmlFor="postal_address" className={LABEL}>Business postal address</label><input id="postal_address" name="postal_address" maxLength={300} defaultValue={s.postalAddress} className={INPUT} /><p className="mt-1.5 text-[14px]">Shown at the bottom of every email. US law requires a real one; a registered PO box is fine.</p></div>
            <div><label htmlFor="auto_send" className={LABEL}>Before an email goes out</label><select id="auto_send" name="auto_send" defaultValue={s.autoSend ? "yes" : "no"} className={INPUT}><option value="no">Wait for my approval</option><option value="yes">Send it automatically</option></select></div>
            <div><label htmlFor="active" className={LABEL}>Lead finder</label><select id="active" name="active" defaultValue={s.active ? "yes" : "no"} className={INPUT}><option value="yes">On, runs every day</option><option value="no">Off</option></select></div>
            <p className="text-[15px] sm:col-span-2">Mailbox: <strong>{mailboxReady() ? mailbox() : "not connected"}</strong></p>
            <button className={`${PRIMARY} justify-self-start`}>Save</button>
          </form>
        </section>
      )}
    </div>
  );
}
