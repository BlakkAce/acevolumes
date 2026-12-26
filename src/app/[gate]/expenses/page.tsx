import { asc, desc, eq, gte, sql } from "drizzle-orm";
import { CURRENCY_CHOICES, money } from "@/lib/currency";
import { getDb } from "@/lib/db";
import { expenses, projects } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { niceDay, today } from "@/lib/studio/form";
import { Blocked, CARD, INPUT, LABEL, PRIMARY } from "../ui";
import { addExpense, deleteExpense } from "./actions";

const KINDS = ["Software", "Freelancers", "Advertising", "Hosting and domains", "Equipment", "Fees and tax", "Travel", "Other"];

export default async function ExpensesPage({ params }: { params: Promise<{ gate: string }> }) {
  const { gate } = await params;
  const { blocked } = await studioAccess(gate, "admin");
  if (blocked) return <Blocked state={blocked} />;
  const db = getDb();
  const [list, month, work] = await Promise.all([
    db.select({ e: expenses, project: projects.name }).from(expenses).leftJoin(projects, eq(projects.id, expenses.projectId)).orderBy(desc(expenses.spentOn), desc(expenses.id)).limit(200),
    db.select({ currency: expenses.currency, total: sql<string>`sum(${expenses.amount})` }).from(expenses).where(gte(expenses.spentOn, `${today().slice(0, 7)}-01`)).groupBy(expenses.currency),
    db.select({ id: projects.id, name: projects.name }).from(projects).orderBy(asc(projects.name)),
  ]);
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 lg:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Expenses</h1>
      <p className="mt-2 text-[16px]">Spent this month: <strong>{month.map((m) => money(m.total, m.currency)).join(" + ") || "nothing yet"}</strong></p>
      <form action={addExpense} className={`${CARD} mt-6 grid gap-4 p-5 sm:grid-cols-2 sm:p-7`}>
        <div className="sm:col-span-2"><label htmlFor="what" className={LABEL}>What was it for?</label><input id="what" name="what" required maxLength={200} className={INPUT} /></div>
        <div>
          <label htmlFor="amount" className={LABEL}>Amount</label>
          <div className="flex gap-2">
            <select name="currency" aria-label="Currency" className={`${INPUT} !w-24`}>{CURRENCY_CHOICES.map((c) => <option key={c}>{c}</option>)}</select>
            <input id="amount" name="amount" required inputMode="decimal" className={INPUT} />
          </div>
        </div>
        <div><label htmlFor="spent_on" className={LABEL}>Date</label><input id="spent_on" name="spent_on" type="date" defaultValue={today()} className={INPUT} /></div>
        <div><label htmlFor="category" className={LABEL}>Kind</label><select id="category" name="category" className={INPUT}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></div>
        <div>
          <label htmlFor="project_id" className={LABEL}>For a project?</label>
          <select id="project_id" name="project_id" className={INPUT}><option value="">No, general</option>{work.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </div>
        <button className={`${PRIMARY} justify-self-start`}>Add expense</button>
      </form>
      <ul className="mt-6 divide-y divide-[var(--hairline)]">
        {list.map(({ e, project }) => (
          <li key={e.id} className="flex items-center justify-between gap-4 py-2.5 text-[15px]">
            <span className="min-w-0"><strong>{e.what}</strong><span className="block text-[14px] text-[var(--fg-muted)]">{[e.category, project, niceDay(e.spentOn)].filter(Boolean).join(", ")}</span></span>
            <span className="flex shrink-0 items-center gap-2"><strong className="tabular-nums">{money(e.amount, e.currency)}</strong><form action={deleteExpense}><input type="hidden" name="id" value={e.id} /><button aria-label={`Delete ${e.what}`} className="h-11 cursor-pointer px-2 text-[14px] font-semibold text-[#b3321d]">Delete</button></form></span>
          </li>
        ))}
        {list.length === 0 && <li className="py-3 text-[15px]">No expenses yet.</li>}
      </ul>
    </div>
  );
}
