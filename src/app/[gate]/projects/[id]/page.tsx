import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq, sql } from "drizzle-orm";
import { money } from "@/lib/currency";
import { getDb } from "@/lib/db";
import { clients, expenses, files, onboardingItems, portals, projects, tasks, teamMembers, timeEntries, timers } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { APPROVAL, UPLOAD_ERROR, fileSize } from "@/lib/studio/files";
import { niceDay, today } from "@/lib/studio/form";
import { PROJECT_STATUS } from "@/lib/studio/projects";
import { hours } from "@/lib/studio/time";
import { ShareLink } from "../../documents/share-link";
import { addTime, startTimer } from "../../time/actions";
import { Blocked, CARD, INPUT, LABEL, PRIMARY, SECONDARY } from "../../ui";
import { addFileLink, addQuestion, addTask, deleteFile, deleteProject, deleteQuestion, deleteTask, saveProject, saveTask, setFile, setPortal, setTask } from "../actions";

const TABS = [["", "Tasks"], ["questions", "Client answers"], ["files", "Files"], ["time", "Time"], ["portal", "Client portal"], ["details", "Details"]] as const;
const RED = "h-11 cursor-pointer px-2 text-[14px] font-semibold text-[#b3321d]";
const CHECK = "h-5 w-5 accent-[var(--fg)]";

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ gate: string; id: string }>;
  searchParams: Promise<{ tab?: string; e?: string }>;
}) {
  const { gate, id: raw } = await params;
  const { member, blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;
  const { tab: asked, e } = await searchParams;
  const tab = TABS.find(([t]) => t === asked)?.[0] ?? "";
  const id = Number(raw) || 0;
  const db = getDb();
  const [row] = await db.select({ p: projects, c: clients }).from(projects).innerJoin(clients, eq(clients.id, projects.clientId)).where(eq(projects.id, id));
  if (!row) notFound();
  const { p, c } = row;
  const admin = member.role === "admin";
  const [list, team, questions, docs, [portal], time, [timer], spent] = await Promise.all([
    db.select({ t: tasks, who: teamMembers.name }).from(tasks).leftJoin(teamMembers, eq(teamMembers.id, tasks.assigneeId)).where(eq(tasks.projectId, id)).orderBy(sql`${tasks.dueOn} nulls last`, asc(tasks.id)),
    db.select({ id: teamMembers.id, name: teamMembers.name }).from(teamMembers).where(eq(teamMembers.active, true)).orderBy(asc(teamMembers.name)),
    db.select().from(onboardingItems).where(eq(onboardingItems.projectId, id)).orderBy(asc(onboardingItems.id)),
    db.select({ id: files.id, name: files.name, size: files.size, url: files.url, addedBy: files.addedBy, fromClient: files.fromClient, shared: files.shared, approval: files.approval, feedback: files.feedback, createdAt: files.createdAt }).from(files).where(eq(files.projectId, id)).orderBy(desc(files.id)),
    db.select().from(portals).where(eq(portals.clientId, c.id)),
    db.select({ t: timeEntries, who: teamMembers.name }).from(timeEntries).innerJoin(teamMembers, eq(teamMembers.id, timeEntries.memberId)).where(eq(timeEntries.projectId, id)).orderBy(desc(timeEntries.workedOn), desc(timeEntries.id)),
    db.select().from(timers).where(eq(timers.memberId, member.id)),
    admin ? db.select({ currency: expenses.currency, total: sql<string>`sum(${expenses.amount})` }).from(expenses).where(eq(expenses.projectId, id)).groupBy(expenses.currency) : [],
  ]);
  const base = `/${gate}`;
  const done = list.filter((r) => r.t.status === "done").length;
  const minutes = time.reduce((n, r) => n + r.t.minutes, 0);
  const answered = questions.filter((q) => q.answer).length;
  const people = (value: number | null, elId?: string) => (
    <select id={elId} name="assignee" aria-label="Who does it" defaultValue={value ?? ""} className={INPUT}>
      <option value="">Nobody yet</option>
      {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
    </select>
  );

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 lg:px-6">
      <Link href={`${base}/projects`} className="text-[15px] font-semibold underline underline-offset-4">All projects</Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">{p.name}</h1>
      <p className="mt-2 text-[16px]">
        <Link href={`${base}/clients/${c.id}`} className="font-semibold underline underline-offset-4">{c.company || c.name}</Link>, {PROJECT_STATUS[p.status as "active"].toLowerCase()}
        {p.dueOn && `, due ${niceDay(p.dueOn)}`}
      </p>
      <progress value={done} max={list.length || 1} aria-label={`${done} of ${list.length} tasks done`} className="studio-progress mt-5" />
      <p className="mt-2 text-[15px]">{done} of {list.length} tasks done</p>

      <nav aria-label="Project" className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-1">
        {TABS.map(([t, label]) => (
          <Link key={t} href={`${base}/projects/${id}${t ? `?tab=${t}` : ""}`} aria-current={t === tab ? "page" : undefined} className={`flex h-11 shrink-0 items-center rounded-xl px-4 text-[15px] font-semibold ${t === tab ? "bg-[var(--fg)] text-[var(--bg)]" : "bg-[var(--bg-2)]"}`}>
            {label}
            {t === "questions" && questions.length > 0 && ` ${answered}/${questions.length}`}
          </Link>
        ))}
      </nav>

      {tab === "" && (
        <>
          <ul className="mt-5 space-y-2">
            {list.map(({ t, who }) => {
              const late = t.status !== "done" && !!t.dueOn && t.dueOn < today();
              return (
                <li key={t.id} className={`${CARD} p-3 sm:px-4`}>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <form action={setTask}>
                      <input type="hidden" name="id" value={t.id} />
                      <button name="status" value={t.status === "done" ? "todo" : "done"} aria-label={t.status === "done" ? `Reopen ${t.title}` : `Finish ${t.title}`} className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 text-[17px] font-bold ${t.status === "done" ? "border-[#1a7044] bg-[#1a7044] text-white" : "border-[var(--fg-muted)] bg-white hover:border-[#1a7044]"}`}>
                        {t.status === "done" && "✓"}
                      </button>
                    </form>
                    <div className="min-w-0 flex-1">
                      <p className={`text-[16px] font-semibold ${t.status === "done" ? "line-through" : ""}`}>{t.title}</p>
                      <p className="text-[14px] text-[var(--fg-muted)]">
                        {[who ?? "Nobody yet", t.dueOn && niceDay(t.dueOn), t.milestone && "client sees this", t.status === "doing" && "in progress"].filter(Boolean).join(", ")}
                        {late && <strong className="text-[#b3321d]"> late</strong>}
                      </p>
                    </div>
                    {t.status !== "done" && (
                      <form action={setTask}>
                        <input type="hidden" name="id" value={t.id} />
                        <button name="status" value={t.status === "doing" ? "todo" : "doing"} className={SECONDARY}>{t.status === "doing" ? "Pause" : "Start"}</button>
                      </form>
                    )}
                  </div>
                  <details className="mt-1">
                    <summary className="inline-flex h-9 cursor-pointer items-center px-1 text-[14px] font-semibold underline underline-offset-4">Change</summary>
                    <form action={saveTask} className="mt-2 grid gap-3 sm:grid-cols-2">
                      <input type="hidden" name="id" value={t.id} />
                      <input name="title" aria-label="Task" required defaultValue={t.title} className={`${INPUT} sm:col-span-2`} />
                      {people(t.assigneeId)}
                      <input name="due_on" type="date" aria-label="Due" defaultValue={t.dueOn ?? ""} className={INPUT} />
                      <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="milestone" value="yes" defaultChecked={t.milestone} className={CHECK} />Client sees this</label>
                      <span className="flex gap-2"><button className={PRIMARY}>Save</button><button formAction={deleteTask} formNoValidate className={RED}>Delete</button></span>
                    </form>
                  </details>
                </li>
              );
            })}
          </ul>
          <form action={addTask} className={`${CARD} mt-5 grid gap-3 p-5 sm:grid-cols-2`}>
            <h2 className="text-xl font-semibold sm:col-span-2">Add a task</h2>
            <input type="hidden" name="project_id" value={id} />
            <input name="title" required maxLength={200} aria-label="New task" placeholder="What needs doing?" className={`${INPUT} sm:col-span-2`} />
            {people(member.id)}
            <input name="due_on" type="date" aria-label="Due" className={INPUT} />
            <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="milestone" value="yes" className={CHECK} />Client sees this</label>
            <button className={PRIMARY}>Add task</button>
          </form>
        </>
      )}

      {tab === "questions" && (
        <section className={`${CARD} mt-5 p-5 sm:p-7`}>
          <p className="text-[15px]">The client answers these in their portal.</p>
          <ul className="mt-4 divide-y divide-[var(--hairline)]">
            {questions.map((q) => (
              <li key={q.id} className="flex items-start justify-between gap-4 py-4">
                <div className="min-w-0">
                  <p className="text-[16px] font-semibold">{q.question}</p>
                  <p className="mt-1 whitespace-pre-line break-words text-[15px]">{q.answer || <span className="text-[var(--fg-muted)]">No answer yet</span>}</p>
                </div>
                <form action={deleteQuestion}><input type="hidden" name="id" value={q.id} /><button className={RED} aria-label={`Remove ${q.question}`}>Remove</button></form>
              </li>
            ))}
          </ul>
          <form action={addQuestion} className="mt-4 flex flex-wrap gap-2">
            <input type="hidden" name="project_id" value={id} />
            <input name="question" required maxLength={400} aria-label="New question" placeholder="Ask something else" className={`${INPUT} min-w-0 flex-1 basis-60`} />
            <button className={SECONDARY}>Add question</button>
          </form>
        </section>
      )}

      {tab === "files" && (
        <>
          {e && UPLOAD_ERROR[e] && <p role="alert" className="mt-5 rounded-xl bg-[#b3321d] px-4 py-3 text-[15px] font-semibold text-white">{UPLOAD_ERROR[e]}</p>}
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <form action={`${base}/upload`} method="post" encType="multipart/form-data" className={`${CARD} space-y-3 p-5`}>
              <h2 className="text-xl font-semibold">Upload a file</h2>
              <input type="hidden" name="project_id" value={id} />
              <input type="file" name="file" required aria-label="File" className="block w-full text-[15px] file:mr-3 file:h-11 file:cursor-pointer file:rounded-xl file:border-0 file:bg-[var(--bg-2)] file:px-4 file:font-semibold" />
              <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="shared" value="yes" className={CHECK} />Share with the client</label>
              <button className={PRIMARY}>Upload</button>
              <p className="text-[14px]">Up to 4 MB.</p>
            </form>
            <form action={addFileLink} className={`${CARD} space-y-3 p-5`}>
              <h2 className="text-xl font-semibold">Add a link</h2>
              <input type="hidden" name="project_id" value={id} />
              <input name="name" aria-label="Name" placeholder="Name, such as Homepage design" className={INPUT} />
              <input name="url" type="url" required aria-label="Link" placeholder="https://" className={INPUT} />
              <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="shared" value="yes" className={CHECK} />Share with the client</label>
              <button className={PRIMARY}>Add link</button>
            </form>
          </div>
          <ul className="mt-5 space-y-2">
            {docs.map((f) => (
              <li key={f.id} className={`${CARD} p-4`}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <a href={f.url ?? `${base}/files/${f.id}`} target="_blank" rel="noopener noreferrer" className="break-all text-[16px] font-semibold underline underline-offset-4">{f.name}</a>
                  {f.approval !== "none" && <strong className="text-[15px]" style={{ color: APPROVAL[f.approval].tint }}>{APPROVAL[f.approval].label}</strong>}
                </div>
                <p className="mt-1 text-[14px] text-[var(--fg-muted)]">{[f.addedBy, niceDay(f.createdAt), f.url ? "link" : fileSize(f.size), f.fromClient ? "from the client" : f.shared ? "client can see it" : "team only"].join(", ")}</p>
                {f.feedback && <p className="mt-2 whitespace-pre-line rounded-lg bg-[var(--bg-2)] p-3 text-[15px]">{f.feedback}</p>}
                <form action={setFile} className="mt-3 flex flex-wrap gap-2">
                  <input type="hidden" name="id" value={f.id} />
                  {!f.fromClient && f.approval !== "waiting" && <button name="do" value="ask" className={SECONDARY}>{f.approval === "changes" ? "Ask again" : "Ask for approval"}</button>}
                  {!f.fromClient && <button name="do" value={f.shared ? "hide" : "share"} className={SECONDARY}>{f.shared ? "Stop sharing" : "Share"}</button>}
                  <button formAction={deleteFile} className={RED}>Delete</button>
                </form>
              </li>
            ))}
            {docs.length === 0 && <li className="text-[15px]">No files yet.</li>}
          </ul>
        </>
      )}

      {tab === "time" && (
        <>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <form action={startTimer} className={`${CARD} space-y-3 p-5`}>
              <h2 className="text-xl font-semibold">Start the clock</h2>
              <input type="hidden" name="project_id" value={id} />
              <input name="note" aria-label="What are you working on?" placeholder="What are you working on?" className={INPUT} />
              <button className={PRIMARY}>{timer ? "Switch the clock to this" : "Start now"}</button>
              {timer && <p className="text-[14px]">Your clock is running. <Link href={`${base}/time`} className="font-semibold underline underline-offset-4">See it</Link></p>}
            </form>
            <form action={addTime} className={`${CARD} space-y-3 p-5`}>
              <h2 className="text-xl font-semibold">Add time by hand</h2>
              <input type="hidden" name="project_id" value={id} />
              <div className="grid grid-cols-2 gap-3">
                <input name="hours" required inputMode="decimal" aria-label="Hours" placeholder="Hours, such as 1.5" className={INPUT} />
                <input name="worked_on" type="date" required aria-label="Day" defaultValue={today()} className={INPUT} />
              </div>
              <input name="note" aria-label="What you did" placeholder="What did you do?" className={INPUT} />
              <button className={PRIMARY}>Add time</button>
            </form>
          </div>
          <h2 className="mt-6 text-xl font-semibold">{hours(minutes)} so far</h2>
          <ul className="mt-3 divide-y divide-[var(--hairline)] text-[15px]">
            {time.map(({ t, who }) => <li key={t.id} className="flex justify-between gap-4 py-3"><span>{who}, {niceDay(t.workedOn)}{t.note && `: ${t.note}`}</span><strong className="shrink-0">{hours(t.minutes)}</strong></li>)}
          </ul>
        </>
      )}

      {tab === "portal" && (
        <section className={`${CARD} mt-5 space-y-5 p-5 sm:p-7`}>
          {portal?.open ? (
            <>
              <p className="text-[16px]">
                One private page where {c.company || c.name} sees progress, answers questions, approves work, reads messages and finds invoices.{" "}
                {portal.lastSeenAt ? `Last opened ${niceDay(portal.lastSeenAt)}.` : "They have not opened it yet."}
              </p>
              <ShareLink path={`/portal/${portal.token}`} email={c.email} subject={`Your project page: ${p.name}`} />
              <p className="text-[14px]">Anyone with this link can open the page, so send it only to the client.</p>
            </>
          ) : <p className="text-[16px]">The portal is closed. The client cannot open it.</p>}
          <form action={setPortal} className="flex flex-wrap gap-2 border-t hairline pt-5">
            <input type="hidden" name="client_id" value={c.id} />
            <button name="do" value={portal?.open ? "close" : "open"} className={portal?.open ? SECONDARY : PRIMARY}>{portal?.open ? "Close portal" : "Open portal"}</button>
            {portal && <button name="do" value="replace" className={SECONDARY}>Make a new link</button>}
          </form>
        </section>
      )}

      {tab === "details" && (
        <div className="mt-5 space-y-5">
          <form key={`${p.name}${p.status}${p.dueOn}`} action={saveProject} className={`${CARD} grid gap-5 p-5 sm:grid-cols-2 sm:p-7`}>
            <input type="hidden" name="id" value={id} />
            <div className="sm:col-span-2"><label htmlFor="pname" className={LABEL}>Name</label><input id="pname" name="name" required defaultValue={p.name} className={INPUT} /></div>
            <div>
              <label htmlFor="pstatus" className={LABEL}>Status</label>
              <select id="pstatus" name="status" defaultValue={p.status} className={INPUT}>{Object.entries(PROJECT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </div>
            <div><label htmlFor="pdue" className={LABEL}>Due</label><input id="pdue" name="due_on" type="date" defaultValue={p.dueOn ?? ""} className={INPUT} /></div>
            <button className={`${PRIMARY} justify-self-start`}>Save</button>
          </form>
          {admin && (
            <>
              <section className={`${CARD} p-5 text-[16px] sm:p-7`}>
                <h2 className="text-xl font-semibold">Money</h2>
                <p className="mt-3">Price agreed: <strong>{p.budget ? money(p.budget, p.currency) : "not set"}</strong></p>
                <p className="mt-1">Spent on it: <strong>{spent.length ? spent.map((s) => money(s.total, s.currency)).join(" + ") : "nothing yet"}</strong></p>
                <p className="mt-1">Time on it: <strong>{hours(minutes)}</strong></p>
              </section>
              <details className={`${CARD} p-5`}>
                <summary className="cursor-pointer text-[15px] font-semibold">Delete this project</summary>
                <p className="mt-3 text-[15px]">This deletes its tasks, client answers and time records for good. Files stay with the client.</p>
                <form action={deleteProject} className="mt-4"><input type="hidden" name="id" value={id} /><button className="h-11 cursor-pointer rounded-xl bg-[#b3321d] px-5 text-[15px] font-semibold text-white">Delete project</button></form>
              </details>
            </>
          )}
        </div>
      )}
    </div>
  );
}
