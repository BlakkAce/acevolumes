import type { Metadata } from "next";
import Image from "next/image";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray, ne, or } from "drizzle-orm";
import { money } from "@/lib/currency";
import { getDb } from "@/lib/db";
import { contentItems, contracts, deals, files, invoices, messages, onboardingItems, portals, projects, proposals, tasks } from "@/lib/db/schema";
import { DOC_LABEL } from "@/lib/studio/documents";
import { APPROVAL, UPLOAD_ERROR, fileSize } from "@/lib/studio/files";
import { niceDay } from "@/lib/studio/form";
import { displayStatus } from "@/lib/studio/invoices";
import { portalClient } from "@/lib/studio/portal";
import { currentMember } from "@/lib/studio/session";
import { decide, saveAnswers, sendMessage } from "./actions";
import { PortalForm } from "./portal-form";

export const metadata: Metadata = {
  title: { absolute: "Your project with AceVolumes" },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const CARD = "rounded-2xl border hairline bg-white p-5 sm:p-8";
const FIELD = "w-full rounded-xl border hairline bg-white px-3 py-3 text-[16px] outline-none focus:border-[var(--fg)]";
const PRIMARY = "inline-flex h-12 cursor-pointer items-center rounded-xl bg-[var(--accent)] px-6 text-[16px] font-semibold text-[var(--accent-fg)]";
const SECONDARY = "inline-flex h-12 cursor-pointer items-center rounded-xl border hairline bg-white px-6 text-[16px] font-semibold";
const LINK = "break-words font-semibold underline underline-offset-4";

export default async function PortalPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ e?: string }> }) {
  await connection();
  const [{ token }, { e }] = await Promise.all([params, searchParams]);
  const client = await portalClient(token);
  if (!client) notFound();
  const db = getDb();
  const id = client.id;
  if (!(await currentMember())) await db.update(portals).set({ lastSeenAt: new Date() }).where(eq(portals.clientId, id));
  const [work, steps, questions, docs, posts, bills, offers, agreements, chat] = await Promise.all([
    db.select().from(projects).where(eq(projects.clientId, id)).orderBy(desc(projects.id)),
    db.select({ projectId: tasks.projectId, id: tasks.id, title: tasks.title, status: tasks.status, dueOn: tasks.dueOn, milestone: tasks.milestone }).from(tasks).innerJoin(projects, eq(projects.id, tasks.projectId)).where(eq(projects.clientId, id)).orderBy(asc(tasks.dueOn), asc(tasks.id)),
    db.select({ q: onboardingItems }).from(onboardingItems).innerJoin(projects, eq(projects.id, onboardingItems.projectId)).where(and(eq(projects.clientId, id), ne(projects.status, "done"))).orderBy(asc(onboardingItems.id)),
    db.select({ id: files.id, name: files.name, size: files.size, url: files.url, fromClient: files.fromClient, approval: files.approval, feedback: files.feedback, createdAt: files.createdAt }).from(files).where(and(eq(files.clientId, id), or(eq(files.shared, true), eq(files.fromClient, true)))).orderBy(desc(files.id)),
    db.select().from(contentItems).where(and(eq(contentItems.clientId, id), ne(contentItems.status, "draft"))).orderBy(asc(contentItems.goesOutOn)),
    db.select().from(invoices).where(and(eq(invoices.clientId, id), ne(invoices.status, "draft"))).orderBy(desc(invoices.id)),
    db.select({ id: proposals.id, title: proposals.title, status: proposals.status, token: proposals.shareToken }).from(proposals).innerJoin(deals, eq(deals.id, proposals.dealId)).where(and(eq(deals.clientId, id), inArray(proposals.status, ["sent", "accepted"]))).orderBy(desc(proposals.id)),
    db.select({ id: contracts.id, title: contracts.title, status: contracts.status, token: contracts.shareToken }).from(contracts).innerJoin(deals, eq(deals.id, contracts.dealId)).where(and(eq(deals.clientId, id), ne(contracts.status, "draft"))).orderBy(desc(contracts.id)),
    db.select().from(messages).where(and(eq(messages.clientId, id), eq(messages.via, "portal"))).orderBy(desc(messages.id)).limit(100),
  ]);
  const toApprove = [
    ...docs.filter((f) => f.approval === "waiting").map((f) => ({ kind: "file", id: f.id, title: f.name, body: "", href: f.url ?? `/portal/${token}/file/${f.id}` })),
    ...posts.filter((p) => p.status === "waiting").map((p) => ({ kind: "content", id: p.id, title: `${p.channel}, ${niceDay(p.goesOutOn)}`, body: p.caption, href: p.link })),
  ];
  const papers = [
    ...offers.map((p) => ({ key: `p${p.id}`, href: `/proposal/${p.token}`, title: `Proposal: ${p.title}`, note: p.status === "sent" ? "Waiting for your answer" : DOC_LABEL[p.status] })),
    ...agreements.map((k) => ({ key: `k${k.id}`, href: `/contract/${k.token}`, title: k.title, note: k.status === "sent" ? "Waiting for your signature" : DOC_LABEL[k.status] })),
    ...bills.map((i) => ({ key: `i${i.id}`, href: `/invoice/${i.shareToken}`, title: `Invoice ${i.number}: ${money(i.total, i.currency)}`, note: { paid: "Paid", overdue: "Overdue", sent: `Due ${niceDay(i.dueAt)}`, draft: "" }[displayStatus(i)] })),
  ];
  const missing = questions.filter(({ q }) => !q.answer).length;

  return (
    <main className="theme-studio min-h-[100dvh] bg-[var(--bg-2)] px-4 py-8 text-[var(--fg)] sm:py-12">
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <Image src="/brand/logo-ink.png" alt="AceVolumes" width={93} height={62} priority />
        <header>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">Hello, {client.company || client.name}</h1>
          <p className="mt-3 text-[17px]">Everything about your work with us, in one place. Keep this link private.</p>
        </header>

        {toApprove.length > 0 && (
          <section id="approve" className="space-y-4">
            <h2 className="text-2xl font-semibold">Needs your approval</h2>
            {toApprove.map((a) => (
              <div key={a.kind + a.id} className={CARD}>
                <h3 className="text-[18px] font-semibold">{a.title}</h3>
                {a.body && <p className="mt-2 whitespace-pre-line text-[16px]">{a.body}</p>}
                {a.href && <a href={a.href} target="_blank" rel="noopener noreferrer" className={`${LINK} mt-2 inline-block text-[16px]`}>Open it</a>}
                <PortalForm action={decide} hidden={{ token, kind: a.kind, id: a.id }} className="mt-4">
                  <label className="block text-[15px] font-semibold">
                    Anything to change?
                    <textarea name="feedback" rows={2} maxLength={3000} className={`${FIELD} mt-1.5 font-normal`} />
                  </label>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button name="answer" value="approve" className={PRIMARY}>Approve</button>
                    <button name="answer" value="changes" className={SECONDARY}>Ask for changes</button>
                  </div>
                </PortalForm>
              </div>
            ))}
          </section>
        )}

        {work.map((p) => {
          const all = steps.filter((s) => s.projectId === p.id);
          const done = all.filter((s) => s.status === "done").length;
          const shown = all.filter((s) => s.milestone);
          return (
            <section key={p.id} className={CARD}>
              <h2 className="text-2xl font-semibold">{p.name}</h2>
              <p className="mt-1 text-[16px]">{p.status === "done" ? "Finished" : p.status === "paused" ? "Paused" : p.dueOn ? `Expected by ${niceDay(p.dueOn)}` : "In progress"}</p>
              <progress value={p.status === "done" ? 1 : done} max={p.status === "done" ? 1 : all.length || 1} aria-label="Progress" className="studio-progress mt-4" />
              <ol className="mt-5 space-y-3">
                {shown.map((s) => (
                  <li key={s.id} className="flex items-baseline gap-3 text-[16px]">
                    <span aria-hidden className={`inline-flex h-6 w-6 shrink-0 self-center items-center justify-center rounded-full text-[13px] font-bold ${s.status === "done" ? "bg-[#1a7044] text-white" : "border-2 border-[var(--fg-muted)]"}`}>{s.status === "done" && "✓"}</span>
                    <span className="flex-1">{s.title}</span>
                    <span className="text-[14px] text-[var(--fg-muted)]">{s.status === "done" ? "Done" : s.status === "doing" ? "Working on it" : niceDay(s.dueOn)}</span>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}

        {questions.length > 0 && (
          <details className={CARD} open={missing > 0}>
            <summary className="cursor-pointer text-2xl font-semibold">Questions for you{missing > 0 && ` (${missing} left)`}</summary>
            <PortalForm action={saveAnswers} hidden={{ token }} className="mt-5">
              <div className="space-y-5">
                {questions.map(({ q }) => (
                  <label key={q.id} className="block text-[16px] font-semibold">
                    {q.question}
                    <textarea name={`q${q.id}`} rows={2} maxLength={5000} defaultValue={q.answer ?? ""} className={`${FIELD} mt-1.5 font-normal`} />
                  </label>
                ))}
              </div>
              <button className={`${PRIMARY} mt-5`}>Save answers</button>
            </PortalForm>
          </details>
        )}

        {papers.length > 0 && (
          <section className={CARD}>
            <h2 className="text-2xl font-semibold">Papers and invoices</h2>
            <ul className="mt-3 divide-y divide-[var(--hairline)]">
              {papers.map((d) => <li key={d.key} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3.5 text-[16px]"><a href={d.href} className={LINK}>{d.title}</a><span className="text-[15px]">{d.note}</span></li>)}
            </ul>
          </section>
        )}

        <section id="files" className={CARD}>
          <h2 className="text-2xl font-semibold">Files</h2>
          {e && UPLOAD_ERROR[e] && <p role="alert" className="mt-3 text-[15px] font-semibold text-[#b3321d]">{UPLOAD_ERROR[e]}</p>}
          <ul className="mt-3 divide-y divide-[var(--hairline)]">
            {docs.map((f) => (
              <li key={f.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3.5 text-[16px]">
                <a href={f.url ?? `/portal/${token}/file/${f.id}`} target="_blank" rel="noopener noreferrer" className={LINK}>{f.name}</a>
                <span className="text-[14px] text-[var(--fg-muted)]">{[f.fromClient && "from you", fileSize(f.size), f.approval === "waiting" ? "waiting for you" : APPROVAL[f.approval].label.toLowerCase()].filter(Boolean).join(", ")}</span>
              </li>
            ))}
          </ul>
          <form action={`/portal/${token}/upload`} method="post" encType="multipart/form-data" className="mt-4 flex flex-wrap items-center gap-3">
            {work[0] && <input type="hidden" name="project_id" value={work[0].id} />}
            <input type="file" name="file" required aria-label="Send us a file" className="min-w-0 max-w-full text-[15px] file:mr-3 file:h-12 file:cursor-pointer file:rounded-xl file:border-0 file:bg-[var(--bg-2)] file:px-4 file:font-semibold" />
            <button className={SECONDARY}>Send file</button>
          </form>
          <p className="mt-2 text-[14px]">Up to 4 MB. For bigger files, send a link in a message.</p>
        </section>

        <section id="messages" className={CARD}>
          <h2 className="text-2xl font-semibold">Messages</h2>
          <PortalForm action={sendMessage} hidden={{ token }} clear className="mt-4">
            <textarea name="body" required rows={3} maxLength={5000} aria-label="Your message" placeholder="Write to us" className={FIELD} />
            <button className={`${PRIMARY} mt-3`}>Send message</button>
          </PortalForm>
          <ol className="mt-6 space-y-4">
            {chat.map((m) => (
              <li key={m.id} className={`rounded-xl p-4 ${m.fromClient ? "bg-[var(--bg-2)]" : "border hairline"}`}>
                <p className="text-[14px] font-semibold">{m.fromClient ? m.author : `${m.author}, AceVolumes`}, {niceDay(m.createdAt)}</p>
                <p className="mt-1 whitespace-pre-line break-words text-[16px]">{m.body}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </main>
  );
}
