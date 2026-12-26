import Link from "next/link";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { money } from "@/lib/currency";
import { getDb } from "@/lib/db";
import { deals, expenses, invoices, payments, projects, teamMembers, timeEntries } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { addDays, today } from "@/lib/studio/form";
import { leftSql } from "@/lib/studio/money";
import { hours } from "@/lib/studio/time";
import { Blocked, CARD } from "../ui";

const SPANS = { month: "This month", quarter: "Last 90 days", year: "This year", all: "All time" } as const;
type Span = keyof typeof SPANS;
const SOURCE: Record<string, string> = { website: "Website", scout: "Lead finder", clientscout: "Lead finder (pasted list)", referral: "Referral", direct: "Direct", booking: "Booked a call" };

export default async function ReportsPage({ params, searchParams }: { params: Promise<{ gate: string }>; searchParams: Promise<{ span?: string }> }) {
  const { gate } = await params;
  const { blocked } = await studioAccess(gate, "admin");
  if (blocked) return <Blocked state={blocked} />;
  const asked = (await searchParams).span ?? "";
  const span: Span = asked in SPANS ? (asked as Span) : "month";
  const now = today();
  const from = { month: `${now.slice(0, 7)}-01`, quarter: addDays(now, -90), year: `${now.slice(0, 4)}-01-01`, all: "2000-01-01" }[span];
  const db = getDb();
  const [came, spent, owed, closed, sources, people, work] = await Promise.all([
    db.select({ currency: invoices.currency, n: sql<string>`sum(${payments.amount})` }).from(payments).innerJoin(invoices, eq(invoices.id, payments.invoiceId)).where(gte(payments.paidOn, from)).groupBy(invoices.currency),
    db.select({ currency: expenses.currency, n: sql<string>`sum(${expenses.amount})` }).from(expenses).where(gte(expenses.spentOn, from)).groupBy(expenses.currency),
    db.select({ currency: invoices.currency, n: sql<string>`sum(${leftSql})` }).from(invoices).groupBy(invoices.currency),
    db.select({ stage: deals.stage, n: sql<number>`count(*)::int` }).from(deals).where(and(inArray(deals.stage, ["won", "lost"]), gte(deals.closedAt, new Date(from)))).groupBy(deals.stage),
    db.select({ source: deals.source, leads: sql<number>`count(*)::int`, won: sql<number>`(count(*) filter (where ${deals.stage} = 'won'))::int` }).from(deals).where(gte(deals.createdAt, new Date(from))).groupBy(deals.source).orderBy(desc(sql`count(*)`)),
    db.select({ who: teamMembers.name, minutes: sql<number>`sum(${timeEntries.minutes})::int` }).from(timeEntries).innerJoin(teamMembers, eq(teamMembers.id, timeEntries.memberId)).where(gte(timeEntries.workedOn, from)).groupBy(teamMembers.id).orderBy(desc(sql`sum(${timeEntries.minutes})`)),
    db.select({
      id: projects.id,
      name: projects.name,
      budget: projects.budget,
      currency: projects.currency,
      minutes: sql<number>`coalesce((select sum(t.minutes) from time_entries t where t.project_id = "projects"."id"), 0)::int`,
      spent: sql<string>`coalesce((select sum(e.amount) from expenses e where e.project_id = "projects"."id" and e.currency = "projects"."currency"), 0)`,
      other: sql<boolean>`exists (select 1 from expenses e where e.project_id = "projects"."id" and e.currency <> "projects"."currency")`,
    }).from(projects).orderBy(desc(projects.id)).limit(50),
  ]);
  const of = (rows: { currency: string; n: string }[], c: string) => Number(rows.find((r) => r.currency === c)?.n ?? 0);
  const currencies = [...new Set([...came, ...spent, ...owed].filter((r) => Number(r.n) > 0).map((r) => r.currency))];
  const won = closed.find((c) => c.stage === "won")?.n ?? 0;
  const lost = closed.find((c) => c.stage === "lost")?.n ?? 0;
  const TH = "py-2 pr-4 text-left font-semibold last:pr-0 last:text-right";
  const TD = "border-t hairline py-2.5 pr-4 last:pr-0 last:text-right";
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 lg:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Reports</h1>
      <nav aria-label="Dates" className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1">
        {(Object.keys(SPANS) as Span[]).map((s) => <Link key={s} href={`/${gate}/reports?span=${s}`} aria-current={s === span ? "page" : undefined} className={`flex h-11 shrink-0 items-center rounded-xl px-4 text-[15px] font-semibold ${s === span ? "bg-[var(--fg)] text-[var(--bg)]" : "bg-[var(--bg-2)]"}`}>{SPANS[s]}</Link>)}
      </nav>
      <section className="mt-6">
        <h2 className="text-xl font-semibold">Money</h2>
        {currencies.length === 0 && <p className="mt-3 text-[16px]">No money in or out in these dates.</p>}
        <div className="mt-3 space-y-3">
          {currencies.map((c) => {
            const profit = of(came, c) - of(spent, c);
            return (
              <dl key={c} className={`${CARD} grid grid-cols-2 gap-5 p-5 lg:grid-cols-4`}>
                {([["Received", of(came, c), ""], ["Spent", of(spent, c), ""], [profit < 0 ? "Loss" : "Profit", profit, profit < 0 ? "text-[#b3321d]" : "text-[#1a7044]"], ["Still owed to you now", of(owed, c), ""]] as const).map(([label, n, tint]) => (
                  <div key={label}><dt className="text-[15px]">{label}</dt><dd className={`mt-1 text-2xl font-semibold tabular-nums ${tint}`}>{money(n, c)}</dd></div>
                ))}
              </dl>
            );
          })}
        </div>
        <p className="mt-3 text-[14px]">Each currency is counted on its own. Profit is payments received less the expenses you recorded.</p>
      </section>
      <div className="mt-6 grid items-start gap-5 md:grid-cols-2">
        <section className={`${CARD} p-5`}>
          <h2 className="text-xl font-semibold">Deals closed</h2>
          <p className="mt-3 text-[16px]"><strong className="text-3xl">{won}</strong> won, {lost} lost</p>
          {won + lost > 0 && <p className="mt-1 text-[16px]">You win {Math.round((won / (won + lost)) * 100)}% of the deals that finish.</p>}
        </section>
        <section className={`${CARD} p-5`}>
          <h2 className="text-xl font-semibold">Hours worked</h2>
          <ul className="mt-3 space-y-2 text-[16px]">{people.map((p) => <li key={p.who} className="flex justify-between gap-4"><span>{p.who}</span><strong>{hours(p.minutes)}</strong></li>)}{people.length === 0 && <li>No time added.</li>}</ul>
        </section>
      </div>
      <section className={`${CARD} mt-5 p-5`}>
        <h2 className="text-xl font-semibold">Where new deals come from</h2>
        {sources.length === 0 ? <p className="mt-3 text-[16px]">No new deals in these dates.</p> : (
          <table className="mt-3 w-full text-[15px]">
            <thead><tr><th className={TH}>Source</th><th className={TH}>Deals</th><th className={TH}>Won so far</th></tr></thead>
            <tbody>{sources.map((s) => <tr key={s.source}><td className={TD}>{SOURCE[s.source] ?? s.source}</td><td className={TD}>{s.leads}</td><td className={TD}>{s.won}</td></tr>)}</tbody>
          </table>
        )}
      </section>
      <section className={`${CARD} mt-5 overflow-x-auto p-5`} tabIndex={0} aria-label="Projects">
        <h2 className="text-xl font-semibold">Projects, all time</h2>
        {work.length === 0 ? <p className="mt-3 text-[16px]">No projects yet.</p> : (
          <table className="mt-3 w-full min-w-[34rem] text-[15px]">
            <thead><tr><th className={TH}>Project</th><th className={TH}>Price</th><th className={TH}>Spent</th><th className={TH}>Time</th><th className={TH}>Left after costs</th></tr></thead>
            <tbody>
              {work.map((p) => (
                <tr key={p.id}>
                  <td className={TD}><Link href={`/${gate}/projects/${p.id}`} className="font-semibold underline underline-offset-4">{p.name}</Link></td>
                  <td className={TD}>{p.budget ? money(p.budget, p.currency) : "Not set"}</td>
                  <td className={TD}>{money(p.spent, p.currency)}{p.other && " and other currencies"}</td>
                  <td className={TD}>{hours(p.minutes)}</td>
                  <td className={TD}>{p.budget ? money(Number(p.budget) - Number(p.spent), p.currency) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
