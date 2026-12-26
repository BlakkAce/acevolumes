import Link from "next/link";
import { after } from "next/server";
import { asc, count, desc, gte, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { leadSearches, prospectEmails, prospects } from "@/lib/db/schema";
import { footer } from "@/lib/leads/copy";
import { COUNTRIES, FINDINGS, KINDS } from "@/lib/leads/kinds";
import { mailbox, mailboxReady } from "@/lib/leads/mailbox";
import { LEADS_PER_RUN, canSend, checkReplies, leadConfig } from "@/lib/leads/run";
import { studioAccess } from "@/lib/studio/access";
import { niceDay } from "@/lib/studio/form";
import { placesConfigured } from "@/lib/studio/places";
import { Blocked, CARD, INPUT, LABEL, PRIMARY, SECONDARY } from "../ui";
import { addList, addSearch, approve, approvePicked, deleteSearch, include, leaveOut, neverEmail, runNow, saveSettings, setAutomation, toggleKind, toggleSearch } from "./actions";
import { EmailForm, PickAll, PickButton } from "./pick";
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
const PAGE = 50;
const SMALL = "inline-flex h-11 cursor-pointer items-center px-2 text-[15px] font-semibold underline underline-offset-4";

export default async function ScoutPage({ params, searchParams }: { params: Promise<{ gate: string }>; searchParams: Promise<{ show?: string; page?: string; back?: string }> }) {
  const { gate } = await params;
  const { member, blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;
  const query = await searchParams;
  const asked = query.show ?? "ready";
  const page = Math.min(Math.max(Math.trunc(Number(query.page)) || 1, 1), 1000);
  const back = /^(\d+)-(\d+)-(\d+)$/.exec(query.back ?? "");
  const show: View = Object.hasOwn(VIEWS, asked) ? (asked as View) : "ready";
  const db = getDb();
  const [s, tally, searches, list, [{ n: today }]] = await Promise.all([
    leadConfig(),
    db.select({ status: prospects.status, n: count() }).from(prospects).groupBy(prospects.status),
    db.select().from(leadSearches).orderBy(asc(leadSearches.id)),
    db.select().from(prospects).where(inArray(prospects.status, [...VIEWS[show].statuses])).orderBy(desc(prospects.score), desc(prospects.id)).limit(PAGE).offset((page - 1) * PAGE),
    db.select({ n: count() }).from(prospectEmails).where(gte(prospectEmails.createdAt, new Date(new Date().setUTCHours(0, 0, 0, 0)))),
  ]);
  after(checkReplies);
  const admin = member.role === "admin";
  const n = (v: View) => tally.filter((t) => (VIEWS[v].statuses as readonly string[]).includes(t.status)).reduce((a, t) => a + t.n, 0);
  const waiting = tally.find((t) => t.status === "found")?.n ?? 0;
  const pages = Math.ceil(n(show) / PAGE);
  // Asked to stop, or bounced: those are not ours to bring back.
  const canPick = (p: { status: string; note: string | null }) => show === "ready" || show === "call" || (show === "other" && p.status !== "stopped" && !/do-not-email/.test(p.note ?? ""));
  const pickable = list.filter(canPick);
  const kinds = [...new Set(searches.map((q) => `${q.kind} ${q.country}`))].map((key) => {
    const rows = searches.filter((q) => `${q.kind} ${q.country}` === key);
    return { key, kind: rows[0].kind, country: rows[0].country, rows, on: rows.some((q) => q.active), done: rows.filter((q) => q.fetchedAt && !q.error).length, found: rows.reduce((a, q) => a + q.found, 0) };
  });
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
          <p className="mt-2 max-w-[60ch] text-[16px]">It finds businesses, checks their websites and writes to the ones you can help. Anyone who answers lands in your Inbox.</p>
        </div>
        <form action={runNow} className="flex flex-wrap items-center gap-3"><RunButton /></form>
      </div>
      <section className={`${CARD} mt-6 flex flex-wrap items-center justify-between gap-4 p-5`}>
        <div className="max-w-[62ch]">
          <h2 className="text-lg font-semibold">Automation is {s.automation ? "on" : "off"}{s.automation && <span aria-hidden className="ml-2 inline-block size-2.5 rounded-full bg-[#1a7a4d]" />}</h2>
          <p className="mt-1 text-[15px]">
            {s.automation
              ? `It works every hour, day and night, looking for up to ${LEADS_PER_RUN} leads each time: about one every five minutes. When a city runs out it moves to the next one.`
              : `Nothing happens until you press Run it now. Switch it on and it looks for up to ${LEADS_PER_RUN} leads every hour, about one every five minutes, and moves to new cities by itself.`}
            {" "}{!canSend(s) ? "Nothing is emailed until setup is finished." : s.autoSend ? "Emails go out without asking you." : "Emails wait for your approval."} {today} of {s.dailyLimit} sent today{waiting > 0 && `, ${waiting} businesses still to check`}.
          </p>
          {s.lastRunAt && s.lastResult && <p className="mt-1 text-[14px] text-[var(--fg-muted)]">Last run {s.lastRunAt.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" })}, Lagos time: {s.lastResult}</p>}
        </div>
        {admin ? <form action={setAutomation}><input type="hidden" name="on" value={s.automation ? "no" : "yes"} /><button className={s.automation ? SECONDARY : PRIMARY}>{s.automation ? "Turn automation off" : "Turn automation on"}</button></form> : <p className="text-[14px]">An admin can change this.</p>}
      </section>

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

      {back && <p role="status" className={`${CARD} mt-4 p-4 text-[16px]`}>{[Number(back[1]) && `${back[1]} added to Ready to email`, Number(back[2]) && `${back[2]} added to To call`, Number(back[3]) && `${back[3]} could not be added: no email or phone was found, or the address is already in use. Open the lead to type an email in yourself`].filter(Boolean).join(". ") || "Tick at least one lead first"}.</p>}

      {pickable.length > 0 && (
        <form id="pick" key={`${show}${page}${list.map((p) => p.id + p.status).join()}`} className="sticky top-0 z-10 mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 bg-[var(--bg)] py-2">
          <PickAll count={pickable.length} />
          <div className="flex flex-wrap gap-2">
            {show === "ready" && <PickButton action={approvePicked} className={PRIMARY}>Approve selected</PickButton>}
            {show === "other" ? <PickButton action={include} className={PRIMARY}>Include selected</PickButton> : <PickButton action={leaveOut} className={SECONDARY}>Leave out selected</PickButton>}
          </div>
        </form>
      )}
      {show === "other" && <p className="mt-2 text-[15px]">Tick the ones you still want. If there is an email address they go to Ready to email, otherwise to To call. People who asked us to stop stay out for good.</p>}

      <ul className="mt-4 space-y-3">
        {list.map((p) => (
          <li key={p.id} className={`${CARD} p-5`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 gap-3">
                {canPick(p) && <input type="checkbox" name="ids" value={p.id} form="pick" aria-label={`Select ${p.name}`} className="mt-1 size-5 shrink-0 cursor-pointer accent-[var(--accent)]" />}
                <div className="min-w-0">
                <h2 className="text-lg font-semibold">{p.name}{p.status === "approved" && <span className="ml-2 rounded-full bg-[#e3f1e8] px-2.5 py-0.5 text-[13px] text-[#14613d]">Approved</span>}</h2>
                <p className="break-words text-[15px]">
                  {p.website && <a href={p.website} target="_blank" rel="noreferrer noopener" className="underline underline-offset-4">{p.host}</a>}
                  {p.email && <span>{p.website && ", "}{p.email}</span>}
                  {p.phone && <span>, <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} className="underline underline-offset-4">{p.phone}</a></span>}
                  {p.place && <span className="text-[var(--fg-muted)]">, {p.place}</span>}
                </p>
                </div>
              </div>
              {p.status === "ready" && <form action={approve}>{id(p)}<input type="hidden" name="subject" value={p.subject ?? ""} /><input type="hidden" name="body" value={p.body ?? ""} /><button className={PRIMARY}>Approve</button></form>}
              {show === "emailed" && (
                <div className="flex gap-2">
                  {p.status === "contacted" && <form action={leaveOut}><input type="hidden" name="ids" value={p.id} /><button className={SECONDARY}>Stop follow-ups</button></form>}
                  <form action={neverEmail}>{id(p)}<button className={SMALL}>Never email</button></form>
                </div>
              )}
              {p.clientId && <Link href={`/${gate}/inbox?client=${p.clientId}`} className={PRIMARY}>Open conversation</Link>}
            </div>
            {p.findings.length > 0 && <p className="mt-2 text-[15px]"><strong>Found:</strong> {p.findings.map((f) => FINDINGS[f]?.label).filter(Boolean).join("; ")}</p>}
            {p.note && <p className="mt-1 text-[15px] text-[var(--fg-muted)]">{p.note}</p>}
            {show === "emailed" && <p className="mt-1 text-[15px]">{p.step} of 3 emails sent{p.nextOn ? `, next one from ${niceDay(p.nextOn)}` : ", no more to come"}.</p>}
            {(show === "call" || (show === "other" && canPick(p))) && p.website && p.step === 0 && (
              <details className="mt-1">
                <summary className="flex h-11 cursor-pointer items-center text-[15px] font-semibold">{p.email ? "Use a different email" : "I have their email"}</summary>
                <EmailForm id={p.id} />
              </details>
            )}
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
      {pages > 1 && (
        <p className="mt-4 flex flex-wrap items-center gap-3 text-[15px]">
          {page > 1 && <Link href={`/${gate}/scout?show=${show}&page=${page - 1}`} className={SECONDARY}>Previous</Link>}
          Page {page} of {pages}
          {page < pages && <Link href={`/${gate}/scout?show=${show}&page=${page + 1}`} className={SECONDARY}>Next</Link>}
        </p>
      )}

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
          {kinds.map((k) => (
            <li key={k.key} className="py-2 text-[16px]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span><strong>{KINDS[k.kind]?.label}</strong>, {COUNTRIES[k.country]}<span className="block text-[14px] text-[var(--fg-muted)]">{k.on ? "" : "Paused. "}{k.done} {k.done === 1 ? "city" : "cities"} done, {k.found} businesses found</span></span>
                <form action={toggleKind}><input type="hidden" name="kind" value={k.kind} /><input type="hidden" name="country" value={k.country} /><input type="hidden" name="active" value={k.on ? "no" : "yes"} /><button className={SMALL}>{k.on ? "Pause" : "Resume"}</button></form>
              </div>
              <details>
                <summary className="flex h-11 cursor-pointer items-center text-[15px] font-semibold">See cities</summary>
                <ul className="pb-2">
                  {k.rows.map((q) => (
                    <li key={q.id} className="flex flex-wrap items-center justify-between gap-3 text-[15px]">
                      <span>{q.place}<span className={q.error ? "text-[#b3321d]" : "text-[var(--fg-muted)]"}>: {q.error ?? (!q.active ? "paused" : q.fetchedAt ? `${q.found} found` : "next in line")}</span></span>
                      {q.error || !q.fetchedAt
                        ? <form action={deleteSearch}>{id(q)}<button aria-label={`Delete ${q.place}`} className={SMALL}>Delete</button></form>
                        : <form action={toggleSearch}>{id(q)}<input type="hidden" name="active" value={q.active ? "no" : "yes"} /><button aria-label={`${q.active ? "Pause" : "Resume"} ${q.place}`} className={SMALL}>{q.active ? "Pause" : "Resume"}</button></form>}
                    </li>
                  ))}
                </ul>
              </details>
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
          <form action={saveSettings} key={JSON.stringify([s.senderName, s.postalAddress, s.dailyLimit, s.autoSend])} className={`${CARD} mt-4 grid gap-4 p-5 sm:grid-cols-2 sm:p-7`}>
            <div><label htmlFor="sender_name" className={LABEL}>Name on the emails</label><input id="sender_name" name="sender_name" maxLength={80} defaultValue={s.senderName} className={INPUT} /></div>
            <div><label htmlFor="daily_limit" className={LABEL}>Most emails per day (up to 50)</label><input id="daily_limit" name="daily_limit" type="number" min={1} max={50} defaultValue={s.dailyLimit} className={INPUT} /></div>
            <div className="sm:col-span-2"><label htmlFor="postal_address" className={LABEL}>Business postal address</label><input id="postal_address" name="postal_address" maxLength={300} defaultValue={s.postalAddress} className={INPUT} /><p className="mt-1.5 text-[14px]">Shown at the bottom of every email. US law requires a real one; a registered PO box is fine.</p></div>
            <div><label htmlFor="auto_send" className={LABEL}>Before an email goes out</label><select id="auto_send" name="auto_send" defaultValue={s.autoSend ? "yes" : "no"} className={INPUT}><option value="no">Wait for my approval</option><option value="yes">Send it automatically</option></select></div>
            <p className="text-[15px] sm:col-span-2">Mailbox: <strong>{mailboxReady() ? mailbox() : "not connected"}</strong></p>
            <button className={`${PRIMARY} justify-self-start`}>Save</button>
          </form>
        </section>
      )}
    </div>
  );
}
