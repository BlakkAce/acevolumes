import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { clients, contacts, contracts, deals, interactions, outreachSteps, projects, proposals } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { OPEN_STAGES, STAGES, STAGE_LABEL, STAGE_TINT, dealMoney, isStage } from "@/lib/studio/deals";
import { DOC_LABEL, DOC_TINT } from "@/lib/studio/documents";
import { addInteraction } from "../../clients/actions";
import { newContract, newProposal } from "../../documents/actions";
import { Blocked, CARD, INPUT, LABEL, PRIMARY, SECONDARY } from "../../ui";
import { deleteDeal, moveDealForm, updateDeal } from "../actions";
import { startFromDeal } from "../../projects/actions";
import { DealFields } from "../deal-fields";
import { Outreach } from "../outreach";

export default async function DealPage({
  params,
  searchParams,
}: {
  params: Promise<{ gate: string; id: string }>;
  searchParams: Promise<{ kept?: string }>;
}) {
  const { gate, id: raw } = await params;
  const { member, blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;
  const id = Number(raw);
  if (!Number.isSafeInteger(id)) notFound();

  const db = getDb();
  const [row] = await db
    .select({ d: deals, c: clients })
    .from(deals)
    .innerJoin(clients, eq(clients.id, deals.clientId))
    .where(eq(deals.id, id));
  if (!row) notFound();
  const { d, c } = row;
  const { kept } = await searchParams;
  const [people, timeline, offers, agreements, steps, [project]] = await Promise.all([
    db.select().from(contacts).where(eq(contacts.clientId, c.id)).orderBy(asc(contacts.id)),
    db.select().from(interactions).where(eq(interactions.clientId, c.id)).orderBy(desc(interactions.happenedAt)).limit(30),
    db.select().from(proposals).where(eq(proposals.dealId, id)).orderBy(desc(proposals.id)),
    db.select().from(contracts).where(eq(contracts.dealId, id)).orderBy(desc(contracts.id)),
    db.select().from(outreachSteps).where(eq(outreachSteps.dealId, id)).orderBy(asc(outreachSteps.dueOn), asc(outreachSteps.id)),
    db.select({ id: projects.id }).from(projects).where(eq(projects.dealId, id)),
  ]);
  const stage = isStage(d.stage) ? d.stage : "new";
  const base = `/${gate}`;
  const papers = [
    ...offers.map((p) => ({ href: `proposal/${p.id}`, kind: "Proposal", title: p.title, status: p.status })),
    ...agreements.map((k) => ({ href: `contract/${k.id}`, kind: "Contract", title: k.title, status: k.status })),
  ];
  const everyone = [{ id: 0, name: c.name, role: "Main contact", email: c.email, phone: c.phone }, ...people];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 lg:px-6">
      <Link href={`${base}/deals`} className="text-[15px] font-semibold underline underline-offset-4">All deals</Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">{d.title}</h1>
      <p className="mt-2 text-[16px]">
        <Link href={`${base}/clients/${c.id}`} className="font-semibold underline underline-offset-4">{c.company || c.name}</Link>
        , {dealMoney(d.value, d.currency)},{" "}
        <strong style={{ color: STAGE_TINT[stage] }}>{STAGE_LABEL[stage]}</strong>
        {d.lostReason && `: ${d.lostReason}`}
      </p>

      {project ? (
        <Link href={`${base}/projects/${project.id}`} className={`${PRIMARY} mt-5`}>Open the project</Link>
      ) : stage === "won" && (
        <form action={startFromDeal} className="mt-5"><input type="hidden" name="deal_id" value={d.id} /><button className={PRIMARY}>Start the project</button></form>
      )}

      {kept && (
        <p role="alert" className="mt-5 rounded-xl bg-[#f3e4c4] px-4 py-3 text-[15px] font-semibold">
          This deal has a signed contract, so it cannot be deleted.
        </p>
      )}

      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-5">
          <form key={d.updatedAt.getTime()} action={updateDeal} className={`${CARD} space-y-5 p-5 sm:p-7`}>
            <input type="hidden" name="id" value={d.id} />
            <DealFields d={d} />
            <button type="submit" className={PRIMARY}>Save changes</button>
          </form>

          <Outreach dealId={d.id} open={(OPEN_STAGES as string[]).includes(stage)} client={c} steps={steps} />

          <section className={`${CARD} p-5 sm:p-7`}>
            <h2 className="text-xl font-semibold">Activity</h2>
            <form action={addInteraction} className="mt-4 grid gap-3 sm:grid-cols-[8rem_1fr_auto]">
              <input type="hidden" name="client_id" value={c.id} />
              <select name="type" aria-label="Kind of activity" defaultValue="call" className={INPUT}>
                <option value="call">Call</option>
                <option value="email">Email</option>
                <option value="meeting">Meeting</option>
                <option value="note">Note</option>
              </select>
              <input name="summary" required aria-label="What happened" placeholder="What happened?" className={INPUT} />
              <button type="submit" className={SECONDARY}>Add</button>
            </form>
            <ol className="mt-6 space-y-4">
              {timeline.map((t) => (
                <li key={t.id} className="border-t hairline pt-4">
                  <p className="text-[14px] capitalize text-[var(--fg-muted)]">
                    {t.type}, {t.happenedAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-[15px]">{t.summary}</p>
                </li>
              ))}
              {timeline.length === 0 && <li className="text-[15px] text-[var(--fg-muted)]">Nothing logged yet.</li>}
            </ol>
          </section>
        </div>

        <div className="space-y-5">
          <form key={stage} action={moveDealForm} className={`${CARD} space-y-4 p-5`}>
            <input type="hidden" name="id" value={d.id} />
            <div>
              <label htmlFor="stage" className={LABEL}>Move this deal</label>
              <select id="stage" name="stage" defaultValue={stage} className={INPUT}>
                {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="lost_reason" className={LABEL}>If lost, why?</label>
              <input id="lost_reason" name="lost_reason" placeholder="Optional" className={INPUT} />
            </div>
            <button type="submit" className={PRIMARY}>Move deal</button>
          </form>

          <section className={`${CARD} p-5`}>
            <h2 className="text-xl font-semibold">Proposals and contracts</h2>
            <ul className="mt-3 space-y-3">
              {papers.map((p) => (
                <li key={p.href} className="text-[15px]">
                  <Link href={`${base}/documents/${p.href}`} className="font-semibold underline underline-offset-4">{p.title}</Link>
                  <p>{p.kind}, <span className="font-semibold" style={{ color: DOC_TINT[p.status] }}>{DOC_LABEL[p.status]}</span></p>
                </li>
              ))}
              {papers.length === 0 && <li className="text-[15px]">None yet.</li>}
            </ul>
            <form className="mt-4 flex flex-wrap gap-2">
              <input type="hidden" name="deal_id" value={d.id} />
              <button formAction={newProposal} className={SECONDARY}>New proposal</button>
              <button formAction={newContract} className={SECONDARY}>New contract</button>
            </form>
          </section>

          <section className={`${CARD} p-5`}>
            <h2 className="text-xl font-semibold">People</h2>
            <ul className="mt-3 space-y-4">
              {everyone.map((p) => (
                <li key={p.id} className="text-[15px]">
                  <p className="font-semibold">{p.name}</p>
                  {p.role && <p className="text-[var(--fg-muted)]">{p.role}</p>}
                  {p.email && <a href={`mailto:${p.email}`} className="block break-all underline underline-offset-4">{p.email}</a>}
                  {p.phone && <a href={`tel:${p.phone}`} className="block underline underline-offset-4">{p.phone}</a>}
                </li>
              ))}
            </ul>
            <Link href={`${base}/clients/${c.id}#people`} className="mt-4 inline-block text-[15px] font-semibold underline underline-offset-4">
              Add a person
            </Link>
          </section>

          {member.role === "admin" && <details className={`${CARD} p-5`}>
            <summary className="cursor-pointer text-[15px] font-semibold">Delete this deal</summary>
            <p className="mt-3 text-[15px]">The client and their history stay. The deal cannot be brought back.</p>
            <form action={deleteDeal} className="mt-4">
              <input type="hidden" name="id" value={d.id} />
              <button type="submit" className="h-11 cursor-pointer rounded-xl bg-[#b3321d] px-5 text-[15px] font-semibold text-white">
                Delete deal
              </button>
            </form>
          </details>}
        </div>
      </div>
    </div>
  );
}
