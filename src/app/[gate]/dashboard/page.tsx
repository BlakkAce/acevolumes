import Link from "next/link";
import { Suspense } from "react";
import { and, desc, eq, gte, inArray, isNull, lte, ne, sql } from "drizzle-orm";
import { connection } from "next/server";
import { getDb } from "@/lib/db";
import { bookings, clients, contentItems, deals, files, interactions, invoices, messages, pageviews, projects, tasks } from "@/lib/db/schema";
import { leftSql } from "@/lib/studio/money";
import { OPEN_STAGES, STAGE_LABEL, STAGE_TINT, dealTotals } from "@/lib/studio/deals";
import { CALL_STEP } from "@/lib/studio/open-deal";
import { startOfDay, usd as usdMoney } from "@/lib/studio/invoices";
import { STUDIO_PATH, studioConfigured } from "@/lib/studio/config";
import { currentMember } from "@/lib/studio/session";
import { notFound } from "next/navigation";
import { LoginView } from "../login-view";
import { CARD } from "../ui";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10">
      {children}
    </div>
  );
}

function ago(d: Date | string): string {
  const ms = Date.now() - new Date(d).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

async function TrafficSection({ base }: { base: string }) {
  const db = getDb();
  const since = sql`now() - interval '7 days'`;
  const [totals] = await db
    .select({
      humans: sql<number>`count(*) filter (where ${pageviews.isBot} = false)`,
      bots: sql<number>`count(*) filter (where ${pageviews.isBot} = true)`,
    })
    .from(pageviews)
    .where(gte(pageviews.createdAt, since));
  const topPaths = await db
    .select({ path: pageviews.path, n: sql<number>`count(*)` })
    .from(pageviews)
    .where(and(gte(pageviews.createdAt, since), eq(pageviews.isBot, false)))
    .groupBy(pageviews.path)
    .orderBy(desc(sql`count(*)`))
    .limit(5);
  const topRefs = await db
    .select({ referrer: pageviews.referrer, n: sql<number>`count(*)` })
    .from(pageviews)
    .where(and(gte(pageviews.createdAt, since), eq(pageviews.isBot, false), ne(pageviews.referrer, "")))
    .groupBy(pageviews.referrer)
    .orderBy(desc(sql`count(*)`))
    .limit(5);
  const topCountries = await db
    .select({ country: pageviews.country, n: sql<number>`count(*)` })
    .from(pageviews)
    .where(and(gte(pageviews.createdAt, since), eq(pageviews.isBot, false), ne(pageviews.country, "")))
    .groupBy(pageviews.country)
    .orderBy(desc(sql`count(*)`))
    .limit(5);
  const topCities = await db
    .select({ city: pageviews.city, country: pageviews.country, n: sql<number>`count(*)` })
    .from(pageviews)
    .where(and(gte(pageviews.createdAt, since), eq(pageviews.isBot, false), ne(pageviews.city, "")))
    .groupBy(pageviews.city, pageviews.country)
    .orderBy(desc(sql`count(*)`))
    .limit(6);
  const latest = await db
    .select({
      path: pageviews.path,
      city: pageviews.city,
      country: pageviews.country,
      referrer: pageviews.referrer,
      device: pageviews.device,
      at: pageviews.createdAt,
    })
    .from(pageviews)
    .where(eq(pageviews.isBot, false))
    .orderBy(desc(pageviews.createdAt))
    .limit(8);

  return (
    <section
      className="mt-6 rounded-2xl border p-5"
      style={{ borderColor: "color-mix(in oklab, var(--fg) 12%, transparent)" }}
    >
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider opacity-80">
          Traffic, last 7 days
        </h2>
        <a href={`${base}/clients`} className="text-xs opacity-80">
          first-party, cookieless
        </a>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div>
          <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">Visits</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{Number(totals?.humans ?? 0)}</p>
        </div>
        <div>
          <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">Search crawler hits</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{Number(totals?.bots ?? 0)}</p>
        </div>
        <div>
          <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">Referrer sources</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{topRefs.length}</p>
        </div>
      </div>
      <div className="mt-5 border-t pt-4" style={{ borderColor: "color-mix(in oklab, var(--fg) 10%, transparent)" }}>
        <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">Who and where, last 7 days</p>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <div>
            <p className="text-xs opacity-80">Top countries</p>
            <ul className="mt-2 space-y-1 text-sm tabular-nums">
              {topCountries.length === 0 && <li className="opacity-80">No located visits yet</li>}
              {topCountries.map((r) => (
                <li key={r.country} className="flex justify-between gap-4">
                  <span className="opacity-80">{r.country}</span>
                  <span>{Number(r.n)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs opacity-80">Top cities</p>
            <ul className="mt-2 space-y-1 text-sm tabular-nums">
              {topCities.length === 0 && <li className="opacity-80">No located visits yet</li>}
              {topCities.map((r) => (
                <li key={`${r.city}-${r.country}`} className="flex justify-between gap-4">
                  <span className="truncate opacity-80">{r.city}, {r.country}</span>
                  <span>{Number(r.n)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs opacity-80">Latest visits</p>
            <ul className="mt-2 space-y-1 text-[13px]">
              {latest.map((r, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="truncate opacity-80">
                    {r.city || r.country ? `${r.city || r.country}` : "Unknown"}
                    <span className="opacity-80"> · {r.path}</span>
                  </span>
                  <span className="shrink-0 opacity-80">{ago(r.at)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      {topPaths.length > 0 ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">Top pages</p>
            <ul className="mt-2 space-y-1 text-sm tabular-nums">
              {topPaths.map((r) => (
                <li key={r.path} className="flex justify-between gap-4">
                  <span className="truncate opacity-80">{r.path}</span>
                  <span>{Number(r.n)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">Top referrers</p>
            {topRefs.length === 0 ? (
              <p className="mt-2 text-sm opacity-80">None yet: shares and links will appear here.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm tabular-nums">
                {topRefs.map((r) => (
                  <li key={r.referrer} className="flex justify-between gap-4">
                    <span className="truncate opacity-80">{r.referrer}</span>
                    <span>{Number(r.n)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-3 text-sm opacity-80">
          No visits logged yet. Share the site: every view lands here.
        </p>
      )}
    </section>
  );
}

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ gate: string }>;
}) {
  // Slug guard BEFORE any await/stream: wrong-slug paths must return a real
  // 404 status, not a streamed 200 shell with not-found content.
  const { gate: __gate } = await params;
  if (__gate !== STUDIO_PATH) notFound();
  // Route is fully dynamic: no prerendered shell exists to be CDN-cached.
  await connection();
  // No awaits in the shell — dynamic reads happen inside Suspense only.
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview p={params} />
    </Suspense>
  );
}

function OverviewSkeleton() {
  return (
    <Shell>
      <div className="mt-6 h-8 w-48 rounded bg-current opacity-20" />
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-24 rounded-2xl bg-current opacity-10" />
        ))}
      </div>
    </Shell>
  );
}

async function Overview({ p }: { p: Promise<{ gate: string }> }) {
  await connection(); // dynamic boundary — everything below is request-time
  const { gate } = await p;
  if (!studioConfigured() || gate !== STUDIO_PATH) notFound();
  const member = await currentMember();
  if (!member) return <LoginView error="expired" />;
  const db = getDb();

  const openDeals = await db
    .select({
      id: deals.id,
      clientId: deals.clientId,
      title: deals.title,
      stage: deals.stage,
      value: deals.value,
      currency: deals.currency,
      nextStep: deals.nextStep,
      nextFollowUpAt: deals.nextFollowUpAt,
      client: sql<string>`coalesce(${clients.company}, ${clients.name})`,
    })
    .from(deals)
    .innerJoin(clients, eq(clients.id, deals.clientId))
    .where(inArray(deals.stage, OPEN_STAGES));

  const admin = member.role === "admin";
  const invAggs = !admin ? [] : await db
    .select({
      currency: invoices.currency,
      outstanding: sql<string>`coalesce(sum(${leftSql}), 0)::text`,
      overdue: sql<string>`coalesce(sum(case when ${invoices.dueAt} < current_date then ${leftSql} else 0 end), 0)::text`,
    })
    .from(invoices)
    .groupBy(invoices.currency);
  const invActive = invAggs.filter(
    (a) => Number(a.outstanding) > 0 || Number(a.overdue) > 0,
  );
  const invLines = (pick: (a: (typeof invAggs)[number]) => string) =>
    invActive.length === 0
      ? usdMoney(0, "USD")
      : invActive.map((a) => usdMoney(pick(a), a.currency)).join("  ·  ");

  const soon = new Date();
  soon.setDate(soon.getDate() + 7);
  const clientFollowUps = await db
    .select({ id: clients.id, name: clients.name, company: clients.company, due: clients.nextFollowUpAt })
    .from(clients)
    .where(and(lte(clients.nextFollowUpAt, soon), ne(clients.status, "archived")))
    .orderBy(clients.nextFollowUpAt)
    .limit(10);
  const calls = await db
    .select()
    .from(bookings)
    .where(and(eq(bookings.status, "booked"), lte(bookings.startsAt, soon)));
  const firm = sql<string>`coalesce(${clients.company}, ${clients.name})`;
  const day = (d: string) => new Date(`${d}T12:00:00Z`);
  const [myTasks, changes, contentChanges, lateBills, unanswered] = await Promise.all([
    db.select({ id: tasks.id, title: tasks.title, due: tasks.dueOn, projectId: projects.id, project: projects.name }).from(tasks).innerJoin(projects, eq(projects.id, tasks.projectId)).where(and(eq(tasks.assigneeId, member.id), ne(tasks.status, "done"), eq(projects.status, "active"), lte(tasks.dueOn, soon.toISOString().slice(0, 10)))).orderBy(tasks.dueOn).limit(15),
    db.select({ id: files.id, name: files.name, at: files.decidedAt, projectId: files.projectId, who: firm }).from(files).innerJoin(clients, eq(clients.id, files.clientId)).where(eq(files.approval, "changes")).limit(10),
    db.select({ id: contentItems.id, on: contentItems.goesOutOn, channel: contentItems.channel, clientId: contentItems.clientId, who: firm }).from(contentItems).innerJoin(clients, eq(clients.id, contentItems.clientId)).where(eq(contentItems.status, "changes")).limit(10),
    admin ? db.select({ id: invoices.id, number: invoices.number, due: invoices.dueAt, who: firm }).from(invoices).innerJoin(clients, eq(clients.id, invoices.clientId)).where(and(eq(invoices.status, "sent"), sql`${invoices.dueAt} < current_date`, sql`(${invoices.remindedAt} is null or ${invoices.remindedAt} < now() - interval '5 days')`)).limit(10) : [],
    db.select({ clientId: messages.clientId, who: firm, at: sql<string>`min(${messages.createdAt})` }).from(messages).innerJoin(clients, eq(clients.id, messages.clientId)).where(and(eq(messages.fromClient, true), isNull(messages.answeredAt))).groupBy(messages.clientId, clients.id).limit(10),
  ]);
  const booked = new Set(calls.map((b) => b.clientId));
  const followUps = [
    ...unanswered.map((m) => ({ key: `msg-${m.clientId}`, href: `/inbox?client=${m.clientId}`, what: "Reply to a message", who: m.who, due: new Date(m.at) })),
    ...myTasks.map((t) => ({ key: `task-${t.id}`, href: `/projects/${t.projectId}`, what: t.title, who: t.project, due: day(t.due!) })),
    ...changes.map((f) => ({ key: `file-${f.id}`, href: f.projectId ? `/projects/${f.projectId}?tab=files` : "/projects", what: `Change ${f.name}`, who: `${f.who} asked for changes`, due: f.at ?? new Date() })),
    ...contentChanges.map((i) => ({ key: `post-${i.id}`, href: `/client-content?month=${i.on.slice(0, 7)}&client=${i.clientId}`, what: `Change the ${i.channel} post`, who: `${i.who} asked for changes`, due: day(i.on) })),
    ...lateBills.map((b) => ({ key: `bill-${b.id}`, href: `/invoices/${b.id}`, what: `Chase invoice ${b.number}`, who: b.who, due: b.due! })),
    ...calls.map((b) => ({ key: `call-${b.id}`, href: "/bookings", what: `Call with ${b.name}`, who: b.topic || b.email, due: b.startsAt })),
    ...openDeals
      .filter((d) => d.nextFollowUpAt && d.nextFollowUpAt <= soon && !(d.nextStep === CALL_STEP && booked.has(d.clientId)))
      .map((d) => ({ key: `deal-${d.id}`, href: `/deals/${d.id}`, what: d.nextStep || "Follow up", who: `${d.client}, ${d.title}`, due: d.nextFollowUpAt! })),
    ...clientFollowUps.map((c) => ({ key: `client-${c.id}`, href: `/clients/${c.id}`, what: "Follow up", who: c.company || c.name, due: c.due! })),
  ]
    .sort((a, b) => a.due.getTime() - b.due.getTime())
    .slice(0, 20);

  const recent = await db
    .select({
      id: interactions.id,
      clientId: interactions.clientId,
      type: interactions.type,
      summary: interactions.summary,
      happenedAt: interactions.happenedAt,
      clientName: clients.name,
    })
    .from(interactions)
    .innerJoin(clients, eq(clients.id, interactions.clientId))
    .orderBy(desc(interactions.happenedAt))
    .limit(6);

  const base = `/${STUDIO_PATH}`;

  return (
    <Shell>
      <div className="mt-2 flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className={`${CARD} p-5 sm:p-7`}>
          <h2 className="text-xl font-semibold">To do this week</h2>
          <ul className="mt-3 divide-y divide-[var(--hairline)]">
            {followUps.map((f) => {
              const late = f.due.getTime() < startOfDay(new Date());
              return (
                <li key={f.key}>
                  <Link href={base + f.href} className="flex items-center justify-between gap-4 py-3.5 text-[15px] hover:underline">
                    <span>
                      <span className="font-semibold">{f.what}</span>
                      <span className="block text-[14px] text-[var(--fg-muted)]">{f.who}</span>
                    </span>
                    <span className={`shrink-0 text-[14px] font-semibold ${late ? "text-[#b3321d]" : ""}`}>
                      {late ? "Late, " : ""}
                      {f.due.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}
                    </span>
                  </Link>
                </li>
              );
            })}
            {followUps.length === 0 && <li className="py-3.5 text-[15px]">Nothing due this week.</li>}
          </ul>
        </section>
        <section className={`${CARD} p-5 sm:p-7`}>
          <h2 className="text-xl font-semibold">Open deals</h2>
          <p className="mt-2 text-3xl font-semibold tabular-nums">{dealTotals(openDeals) || openDeals.length}</p>
          <ul className="mt-4 space-y-1">
            {OPEN_STAGES.map((s) => (
              <li key={s}>
                <Link href={`${base}/deals`} className="flex items-center gap-3 py-1.5 text-[15px] hover:underline">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: STAGE_TINT[s] }} />
                  {STAGE_LABEL[s]}
                  <span className="ml-auto font-semibold tabular-nums">{openDeals.filter((d) => d.stage === s).length}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* money row */}
      {admin && (
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <a
          href={`${base}/invoices`}
          className="rounded-2xl border p-5 transition-transform hover:-translate-y-0.5"
          style={{ borderColor: "color-mix(in oklab, #4f4bc4 30%, transparent)" }}
        >
          <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">
            Outstanding invoices (sent)
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums leading-snug">
            {invLines((a) => a.outstanding)}
          </p>
        </a>
        <a
          href={`${base}/invoices`}
          className="rounded-2xl border p-5 transition-transform hover:-translate-y-0.5"
          style={{ borderColor: "color-mix(in oklab, #b3321d 30%, transparent)" }}
        >
          <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">
            Overdue
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums leading-snug">
            {invLines((a) => a.overdue)}
          </p>
        </a>
      </div>
      )}

      <Suspense fallback={null}>
        <TrafficSection base={base} />
      </Suspense>

      <div className="mt-6">
        <section>
          <h2 className="text-sm font-semibold uppercase tracking-wider opacity-80">
            Latest activity
          </h2>
          <ul className="mt-3 space-y-2">
            {recent.length === 0 ? (
              <li className="text-sm opacity-80">No interactions logged yet.</li>
            ) : (
              recent.map((r) => (
                <li key={r.id}>
                  <a
                    href={`${base}/clients/${r.clientId}`}
                    className="block rounded-xl border px-4 py-3 text-sm hover:opacity-90"
                    style={{ borderColor: "color-mix(in oklab, var(--fg) 12%, transparent)" }}
                  >
                    <span className="font-mono text-[13px] uppercase tracking-wider opacity-80">
                      {r.type} · {r.happenedAt.toISOString().slice(0, 10)}
                    </span>
                    <p className="mt-1 line-clamp-2 opacity-90">{r.summary}</p>
                    <p className="mt-1 text-[12px] opacity-80">{r.clientName}</p>
                  </a>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>
    </Shell>
  );
}
