import Link from "next/link";
import { asc, desc, eq, sql } from "drizzle-orm";
import { CURRENCY_CHOICES, money } from "@/lib/currency";
import { getDb } from "@/lib/db";
import { clients, retainers } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { niceDay, today } from "@/lib/studio/form";
import { Blocked, CARD, INPUT, LABEL, PRIMARY, SECONDARY } from "../ui";
import { addPlan, deletePlan, makeDueInvoices, togglePlan } from "./actions";

export default async function MonthlyPage({ params, searchParams }: { params: Promise<{ gate: string }>; searchParams: Promise<{ made?: string }> }) {
  const { gate } = await params;
  const { blocked } = await studioAccess(gate, "admin");
  if (blocked) return <Blocked state={blocked} />;
  const { made } = await searchParams;
  const db = getDb();
  const who = sql<string>`coalesce(${clients.company}, ${clients.name})`;
  const [plans, roster] = await Promise.all([
    db.select({ r: retainers, client: who }).from(retainers).innerJoin(clients, eq(clients.id, retainers.clientId)).orderBy(desc(retainers.active), asc(retainers.nextOn)),
    db.select({ id: clients.id, client: who }).from(clients).orderBy(asc(who)),
  ]);
  const income = new Map<string, number>();
  for (const { r } of plans) if (r.active) income.set(r.currency, (income.get(r.currency) ?? 0) + Number(r.amount));
  const due = plans.filter(({ r }) => r.active && r.nextOn <= today()).length;
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 lg:px-6">
      <Link href={`/${gate}/invoices`} className="text-[15px] font-semibold underline underline-offset-4">Invoices</Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">Monthly plans</h1>
      <p className="mt-2 max-w-2xl text-[16px]">For clients who pay the same fee each month. A draft invoice is made on the day, ready for you to check and send.</p>
      {income.size > 0 && <p className="mt-4 text-[16px]">Coming in each month: <strong>{[...income].map(([c, n]) => money(n, c)).join(" + ")}</strong></p>}
      {made !== undefined && <p role="status" className="mt-4 rounded-xl bg-[#d9ead9] px-4 py-3 text-[15px] font-semibold">{Number(made) ? <>{Number(made)} draft {made === "1" ? "invoice" : "invoices"} made. <Link href={`/${gate}/invoices`} className="underline">See invoices</Link></> : "Nothing is due today."}</p>}
      {due > 0 && <form action={makeDueInvoices} className="mt-4"><button className={PRIMARY}>Make {due} due {due === 1 ? "invoice" : "invoices"} now</button></form>}
      <ul className="mt-6 space-y-3">
        {plans.map(({ r, client }) => (
          <li key={r.id} className={`${CARD} flex flex-wrap items-center gap-x-5 gap-y-2 p-4 text-[15px]`}>
            <span className="min-w-0 flex-1 basis-52"><strong className="text-[16px]">{r.title}</strong><span className="block text-[var(--fg-muted)]">{client}</span></span>
            <span><strong>{money(r.amount, r.currency)}</strong><span className="block text-[14px]">{r.active ? `Next on ${niceDay(r.nextOn)}` : "Paused"}</span></span>
            <form action={togglePlan} className="flex gap-2">
              <input type="hidden" name="id" value={r.id} />
              <button className={SECONDARY}>{r.active ? "Pause" : "Start again"}</button>
              <button formAction={deletePlan} aria-label={`Delete ${r.title}`} className="h-11 cursor-pointer px-2 text-[14px] font-semibold text-[#b3321d]">Delete</button>
            </form>
          </li>
        ))}
        {plans.length === 0 && <li className="text-[15px]">No monthly plans yet.</li>}
      </ul>
      <form action={addPlan} className={`${CARD} mt-6 grid gap-4 p-5 sm:grid-cols-2 sm:p-7`}>
        <h2 className="text-xl font-semibold sm:col-span-2">New monthly plan</h2>
        <div><label htmlFor="client_id" className={LABEL}>Client</label><select id="client_id" name="client_id" required defaultValue="" className={INPUT}><option value="" disabled>Choose a client</option>{roster.map((c) => <option key={c.id} value={c.id}>{c.client}</option>)}</select></div>
        <div><label htmlFor="title" className={LABEL}>What it covers</label><input id="title" name="title" required maxLength={160} placeholder="Website care" className={INPUT} /></div>
        <div>
          <label htmlFor="amount" className={LABEL}>Each month</label>
          <div className="flex gap-2"><select name="currency" aria-label="Currency" className={`${INPUT} !w-24`}>{CURRENCY_CHOICES.map((c) => <option key={c}>{c}</option>)}</select><input id="amount" name="amount" required inputMode="decimal" className={INPUT} /></div>
        </div>
        <div><label htmlFor="first_on" className={LABEL}>First invoice on</label><input id="first_on" name="first_on" type="date" required min={today()} defaultValue={today()} className={INPUT} /></div>
        <button className={`${PRIMARY} justify-self-start`}>Add plan</button>
      </form>
    </div>
  );
}
