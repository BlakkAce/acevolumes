import Link from "next/link";
import { asc, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { clients, messages, portals } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { niceDay } from "@/lib/studio/form";
import { ShareLink } from "../documents/share-link";
import { Blocked, CARD, INPUT, PRIMARY, SECONDARY } from "../ui";
import { markAnswered, reply } from "./actions";

const when = (d: Date) => `${niceDay(d)}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`;

export default async function InboxPage({ params, searchParams }: { params: Promise<{ gate: string }>; searchParams: Promise<{ client?: string }> }) {
  const { gate } = await params;
  const { blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;
  const db = getDb();
  const last = db
    .selectDistinctOn([messages.clientId], { clientId: messages.clientId, body: messages.body, at: messages.createdAt })
    .from(messages)
    .orderBy(messages.clientId, desc(messages.id))
    .as("last");
  const threads = await db
    .select({
      id: clients.id,
      who: sql<string>`coalesce(${clients.company}, ${clients.name})`,
      body: last.body,
      at: last.at,
      waiting: sql<number>`(select count(*) from ${messages} m where m.client_id = ${clients.id} and m.from_client and m.answered_at is null)::int`,
    })
    .from(last)
    .innerJoin(clients, eq(clients.id, last.clientId))
    .orderBy(desc(last.at));
  const asked = Number((await searchParams).client) || 0;
  const [open] = asked ? await db.select({ c: clients, portal: portals }).from(clients).leftJoin(portals, eq(portals.clientId, clients.id)).where(eq(clients.id, asked)) : [];
  const chat = open ? await db.select().from(messages).where(eq(messages.clientId, asked)).orderBy(asc(messages.id)) : [];
  const waiting = chat.some((m) => m.fromClient && !m.answeredAt);
  const portalOn = !open?.portal || open.portal.open;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 lg:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Inbox</h1>
      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[20rem_1fr]">
        <ul className={`space-y-2 ${open ? "hidden lg:block" : ""}`}>
          {threads.map((t) => (
            <li key={t.id}>
              <Link href={`/${gate}/inbox?client=${t.id}`} aria-current={t.id === asked ? "true" : undefined} className={`${CARD} block p-4 hover:border-[var(--fg)] ${t.id === asked ? "!border-[var(--fg)]" : ""}`}>
                <span className="flex items-baseline justify-between gap-3 text-[16px]"><strong className="truncate">{t.who}</strong>{t.waiting > 0 && <span className="shrink-0 rounded-full bg-[#b3321d] px-2.5 py-0.5 text-[13px] font-semibold text-white">Reply</span>}</span>
                <span className="mt-1 line-clamp-2 text-[14px] text-[var(--fg-muted)]">{t.body}</span>
              </Link>
            </li>
          ))}
          {threads.length === 0 && <li className="text-[15px]">No messages yet. Website enquiries and client portal messages arrive here.</li>}
        </ul>
        {open ? (
          <section className={`${CARD} p-5 sm:p-7`}>
            <Link href={`/${gate}/inbox`} className="text-[15px] font-semibold underline underline-offset-4 lg:hidden">All messages</Link>
            <h2 className="mt-2 text-2xl font-semibold lg:mt-0"><Link href={`/${gate}/clients/${asked}`} className="hover:underline">{open.c.company || open.c.name}</Link></h2>
            <ol className="mt-5 space-y-3">
              {chat.map((m) => (
                <li key={m.id} className={`max-w-[42rem] rounded-xl p-4 ${m.fromClient ? "bg-[var(--bg-2)]" : "ml-auto border hairline"}`}>
                  <p className="text-[14px] font-semibold">{m.author}{m.via === "website" ? ", from the website" : m.via === "email" ? ", by email" : ""}, {when(m.createdAt)}</p>
                  <p className="mt-1 whitespace-pre-line break-words text-[16px]">{m.body}</p>
                </li>
              ))}
              {chat.length === 0 && <li className="text-[15px]">No messages with this client yet.</li>}
            </ol>
            {portalOn ? (
              <form action={reply} key={chat.length} className="mt-6">
                <input type="hidden" name="client_id" value={asked} />
                <textarea name="body" required rows={4} maxLength={5000} aria-label="Your reply" placeholder="Write a reply" className={`${INPUT} !h-auto py-3`} />
                <button className={`${PRIMARY} mt-3`}>Send to their portal</button>
              </form>
            ) : <p className="mt-6 text-[15px]">Their portal is closed, so reply by email.</p>}
            <div className="mt-4 flex flex-wrap gap-2 border-t hairline pt-4">
              {open.c.email && <a href={`mailto:${open.c.email}`} className={SECONDARY}>Reply by email</a>}
              {waiting && <form action={markAnswered}><input type="hidden" name="client_id" value={asked} /><button className={SECONDARY}>Mark as answered</button></form>}
            </div>
            {open.portal?.open && (
              <details className="mt-4">
                <summary className="cursor-pointer text-[15px] font-semibold">Their portal link</summary>
                <p className="my-3 text-[15px]">We do not email clients automatically. If they have not seen their portal yet, send them this.</p>
                <ShareLink path={`/portal/${open.portal.token}`} email={open.c.email} subject="Your AceVolumes project page" />
              </details>
            )}
          </section>
        ) : threads.length > 0 && <p className="hidden text-[16px] lg:block">Pick a conversation.</p>}
      </div>
    </div>
  );
}
