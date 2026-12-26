import Link from "next/link";
import { desc, eq, notInArray } from "drizzle-orm";
import { money } from "@/lib/currency";
import { getDb } from "@/lib/db";
import { clients, contracts, deals, proposals } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { DOC_LABEL, DOC_TINT, itemsTotal } from "@/lib/studio/documents";
import { Blocked, CARD, INPUT, PRIMARY, SECONDARY } from "../ui";
import { newContract, newProposal } from "./actions";

export default async function DocumentsPage({ params }: { params: Promise<{ gate: string }> }) {
  const { gate } = await params;
  const { blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;
  const db = getDb();
  const [ps, cs, open] = await Promise.all([
    db.select({ p: proposals, name: clients.name, company: clients.company }).from(proposals).innerJoin(deals, eq(deals.id, proposals.dealId)).innerJoin(clients, eq(clients.id, deals.clientId)).orderBy(desc(proposals.id)).limit(200),
    db.select({ c: contracts, name: clients.name, company: clients.company }).from(contracts).innerJoin(deals, eq(deals.id, contracts.dealId)).innerJoin(clients, eq(clients.id, deals.clientId)).orderBy(desc(contracts.id)).limit(200),
    db.select({ id: deals.id, title: deals.title, name: clients.name, company: clients.company }).from(deals).innerJoin(clients, eq(clients.id, deals.clientId)).where(notInArray(deals.stage, ["lost"])).orderBy(desc(deals.id)),
  ]);
  const lists = [
    { title: "Proposals", none: "No proposals yet.", rows: ps.map(({ p, name, company }) => ({ href: `proposal/${p.id}`, title: p.title, who: company || name, status: p.status, seen: p.status === "sent" && !!p.viewedAt, amount: money(itemsTotal(p.items), p.currency) })) },
    { title: "Contracts", none: "No contracts yet.", rows: cs.map(({ c, name, company }) => ({ href: `contract/${c.id}`, title: c.title, who: company || name, status: c.status, seen: c.status === "sent" && !!c.viewedAt, amount: money(c.total, c.currency) })) },
  ];
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 lg:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h1 className="text-3xl font-semibold tracking-tight">Proposals and contracts</h1>
        <Link href={`/${gate}/offer`} className="flex h-11 items-center text-[15px] font-semibold underline underline-offset-4">Offer writer</Link>
      </div>
      <form className={`${CARD} mt-6 grid gap-3 p-5 sm:grid-cols-[1fr_auto_auto] sm:items-end`}>
        <label className="text-[14px] font-semibold">
          Start one for this deal
          <select name="deal_id" required className={`${INPUT} mt-1.5`}>
            {open.map((d) => <option key={d.id} value={d.id}>{d.company || d.name}: {d.title}</option>)}
          </select>
        </label>
        <button formAction={newProposal} disabled={!open.length} className={PRIMARY}>New proposal</button>
        <button formAction={newContract} disabled={!open.length} className={SECONDARY}>New contract</button>
      </form>
      {lists.map((l) => (
        <section key={l.title} className="mt-8">
          <h2 className="text-xl font-semibold">{l.title}</h2>
          <ul className="mt-3 space-y-2">
            {l.rows.map((r) => (
              <li key={r.href}>
                <Link href={`/${gate}/documents/${r.href}`} className={`${CARD} flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3.5 text-[15px] hover:border-[var(--fg)]`}>
                  <span className="mr-auto min-w-0">
                    <span className="block font-semibold">{r.title}</span>
                    <span className="text-[14px] text-[var(--fg-muted)]">{r.who}</span>
                  </span>
                  <span className="tabular-nums">{r.amount}</span>
                  <span className="font-semibold" style={{ color: DOC_TINT[r.status] }}>{r.seen ? "Opened by client" : DOC_LABEL[r.status]}</span>
                </Link>
              </li>
            ))}
            {l.rows.length === 0 && <li className="text-[15px]">{l.none}</li>}
          </ul>
        </section>
      ))}
    </div>
  );
}
