import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb, dbConfigured } from "@/lib/db";
import { clients, contacts, deals, interactions, invoices, projects } from "@/lib/db/schema";
import { STATUS_STYLE, displayStatus, usd as money } from "@/lib/studio/invoices";
import { STATUSES, STATUS_LABEL, isStatus, statusTint, usd } from "@/lib/studio/crm";
import {
  STUDIO_PATH,
  studioConfigured,
} from "@/lib/studio/config";
import { currentMember } from "@/lib/studio/session";
import { LoginView } from "../../login-view";
import { STAGE_LABEL, STAGE_TINT, dealMoney, isStage } from "@/lib/studio/deals";
import { PROJECT_STATUS } from "@/lib/studio/projects";
import { addContact, deleteContact } from "../../deals/actions";
import { CARD, INPUT as FIELD, SECONDARY } from "../../ui";
import { ClientFields } from "../../client-fields";
import { addInteraction, deleteClient, setClientStatus, updateClient } from "../actions";

const INPUT =
  "h-10 w-full rounded-lg border bg-transparent px-3 text-sm outline-none";
const BORDER = { borderColor: "color-mix(in oklab, var(--fg) 18%, transparent)" };

export default async function ClientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ gate: string; id: string }>;
  searchParams: Promise<{ kept?: string }>;
}) {
  // Slug guard BEFORE any await/stream: wrong-slug paths must return a real
  // 404 status, not a streamed 200 shell with not-found content.
  const { gate: __gate } = await params;
  if (__gate !== STUDIO_PATH) notFound();
  // Route is fully dynamic: no prerendered shell exists to be CDN-cached.
  await connection();
  // Doubly-dynamic route: params must be read inside the Suspense boundary.
  return (
    <Suspense fallback={<div className="mx-auto max-w-3xl px-4 py-10 opacity-30"><div className="h-64 rounded-2xl bg-current" /></div>}>
      <Detail p={params} sp={searchParams} />
    </Suspense>
  );
}

async function Detail({
  p,
  sp,
}: {
  p: Promise<{ gate: string; id: string }>;
  sp: Promise<{ kept?: string }>;
}) {
  await connection(); // dynamic boundary — everything below is request-time
  const { gate, id: idRaw } = await p;
  if (!studioConfigured() || gate !== STUDIO_PATH) notFound();
  const member = await currentMember();
  if (!member) return <LoginView error="expired" />;
  if (!dbConfigured()) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-10">
        <p className="text-sm opacity-70">Database not connected yet.</p>
      </div>
    );
  }
  const id = Number(idRaw);
  if (!Number.isSafeInteger(id)) notFound();
  const db = getDb();

  const [c] = await db.select().from(clients).where(eq(clients.id, id)).limit(1);
  if (!c) notFound();

  const timeline = await db
    .select()
    .from(interactions)
    .where(eq(interactions.clientId, id))
    .orderBy(desc(interactions.happenedAt));

  const admin = member.role === "admin";
  const clientInvoices = !admin ? [] : await db
    .select({
      id: invoices.id,
      number: invoices.number,
      status: invoices.status,
      dueAt: invoices.dueAt,
      total: invoices.total,
      currency: invoices.currency,
    })
    .from(invoices)
    .where(eq(invoices.clientId, id))
    .orderBy(desc(invoices.id));

  const [clientDeals, people, work] = await Promise.all([
    db.select().from(deals).where(eq(deals.clientId, id)).orderBy(desc(deals.id)),
    db.select().from(contacts).where(eq(contacts.clientId, id)).orderBy(contacts.id),
    db.select().from(projects).where(eq(projects.clientId, id)).orderBy(desc(projects.id)),
  ]);

  const base = `/${STUDIO_PATH}`;
  const status = isStatus(c.status) ? c.status : "lead";
  const tint = statusTint(status);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <a href={`${base}/clients`} className="font-mono text-[12px] opacity-80 hover:opacity-100">
        ← Clients
      </a>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{c.name}</h1>
          <p className="mt-1 text-sm opacity-80">
            {c.company ?? "—"} · {c.email ?? "no email"} · {c.phone ?? "no phone"}
          </p>
        </div>
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px]"
          style={{ background: `color-mix(in oklab, ${tint} 16%, transparent)`, color: tint }}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: tint }} />
          {STATUS_LABEL[status]}
        </span>
      </div>

      {(await sp).kept && (
        <p role="alert" className="mt-5 rounded-xl bg-[#f3e4c4] px-4 py-3 text-[15px] font-semibold">
          This client has invoices or a signed contract, so they cannot be deleted. Set them to Archived instead.
        </p>
      )}

      {/* quick status moves */}
      <div className="mt-4 flex flex-wrap gap-2">
        {STATUSES.filter((s) => s !== c.status).map((s) => (
          <form key={s} action={setClientStatus}>
            <input type="hidden" name="id" value={c.id} />
            <input type="hidden" name="status" value={s} />
            <button
              type="submit"
              className="rounded-full border px-3 py-1 text-[12px] opacity-70 hover:opacity-100"
              style={{ borderColor: `color-mix(in oklab, ${statusTint(s)} 40%, transparent)` }}
            >
              → {STATUS_LABEL[s]}
            </button>
          </form>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border p-3" style={BORDER}>
          <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">Value</p>
          <p className="mt-1 font-semibold tabular-nums">{usd(c.valueUsd)}</p>
        </div>
        <div className="rounded-xl border p-3" style={BORDER}>
          <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">Source</p>
          <p className="mt-1 font-semibold capitalize">{c.source}</p>
        </div>
        <div className="rounded-xl border p-3" style={BORDER}>
          <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">Next follow-up</p>
          <p className="mt-1 font-semibold font-mono text-[13px]">
            {c.nextFollowUpAt ? c.nextFollowUpAt.toISOString().slice(0, 10) : "—"}
          </p>
        </div>
      </div>

      <section className="mt-10">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Deals</h2>
          <Link href={`${base}/deals/new?client=${c.id}`} className="text-[15px] font-semibold underline underline-offset-4">
            New deal
          </Link>
        </div>
        <ul className="mt-3 space-y-2">
          {clientDeals.map((d) => {
            const st = isStage(d.stage) ? d.stage : "new";
            return (
              <li key={d.id}>
                <Link href={`${base}/deals/${d.id}`} className={`${CARD} flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-[15px] hover:border-[var(--fg)]`}>
                  <span className="mr-auto font-semibold">{d.title}</span>
                  <span className="tabular-nums">{dealMoney(d.value, d.currency)}</span>
                  <span className="font-semibold" style={{ color: STAGE_TINT[st] }}>{STAGE_LABEL[st]}</span>
                </Link>
              </li>
            );
          })}
          {clientDeals.length === 0 && <li className="text-[15px]">No deals yet.</li>}
        </ul>
      </section>

      <section className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Projects</h2>
          <span className="flex gap-5">
            <Link href={`${base}/inbox?client=${c.id}`} className="text-[15px] font-semibold underline underline-offset-4">Message them</Link>
            <Link href={`${base}/projects/new?client=${c.id}`} className="text-[15px] font-semibold underline underline-offset-4">New project</Link>
          </span>
        </div>
        <ul className="mt-3 space-y-2">
          {work.map((w) => (
            <li key={w.id}>
              <Link href={`${base}/projects/${w.id}`} className={`${CARD} flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-[15px] hover:border-[var(--fg)]`}>
                <span className="mr-auto font-semibold">{w.name}</span>
                <span>{PROJECT_STATUS[w.status as "active"]}</span>
              </Link>
            </li>
          ))}
          {work.length === 0 && <li className="text-[15px]">No projects yet.</li>}
        </ul>
      </section>

      <section id="people" className="mt-10 scroll-mt-24">
        <h2 className="text-xl font-semibold">People</h2>
        <ul className="mt-3 space-y-2">
          {people.map((p) => (
            <li key={p.id} className={`${CARD} flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-[15px]`}>
              <span className="mr-auto">
                <span className="font-semibold">{p.name}</span>
                {p.role && `, ${p.role}`}
              </span>
              {p.email && <a href={`mailto:${p.email}`} className="underline underline-offset-4">{p.email}</a>}
              {p.phone && <a href={`tel:${p.phone}`} className="underline underline-offset-4">{p.phone}</a>}
              <form action={deleteContact}>
                <input type="hidden" name="id" value={p.id} />
                <button type="submit" aria-label={`Remove ${p.name}`} className="h-9 cursor-pointer px-2 text-[14px] font-semibold text-[#b3321d]">
                  Remove
                </button>
              </form>
            </li>
          ))}
        </ul>
        <form action={addContact} className="mt-3 grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="client_id" value={c.id} />
          <input name="name" required aria-label="Person's name" placeholder="Name" className={FIELD} />
          <input name="role" aria-label="Person's role" placeholder="Role, such as Marketing lead" className={FIELD} />
          <input name="email" type="email" aria-label="Person's email" placeholder="Email" className={FIELD} />
          <input name="phone" aria-label="Person's phone" placeholder="Phone" className={FIELD} />
          <button type="submit" className={SECONDARY}>Add person</button>
        </form>
      </section>

      {/* timeline */}
      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wider opacity-80">
          Timeline
        </h2>
        <form action={addInteraction} className="mt-3 grid gap-2 sm:grid-cols-[9rem_1fr_7rem_auto]">
          <input type="hidden" name="client_id" value={c.id} />
          <select name="type" defaultValue="note" aria-label="Interaction type" className={INPUT} style={BORDER}>
            <option value="call">Call</option>
            <option value="email">Email</option>
            <option value="meeting">Meeting</option>
            <option value="note">Note</option>
          </select>
          <input
            name="summary"
            required
            placeholder="What happened? e.g. Called, asked for proposal by Friday"
            className={INPUT}
            style={BORDER}
          />
          <input type="date" name="happened_at" aria-label="When" className={INPUT} style={BORDER} />
          <button
            type="submit"
            className="h-10 rounded-lg px-4 text-sm font-semibold"
            style={{ background: "var(--accent)", color: "var(--accent-fg)" }}
          >
            Log
          </button>
        </form>
        <ol className="mt-5 space-y-3">
          {timeline.length === 0 ? (
            <li className="text-sm opacity-80">No interactions yet.</li>
          ) : (
            timeline.map((t) => (
              <li key={t.id} className="flex gap-3">
                <div className="flex w-20 shrink-0 flex-col items-end pt-1">
                  <span className="font-mono text-[13px] uppercase tracking-wider opacity-80">
                    {t.type}
                  </span>
                  <span className="font-mono text-[13px] opacity-80">
                    {t.happenedAt.toISOString().slice(0, 10)}
                  </span>
                </div>
                <div
                  className="flex-1 rounded-xl border px-4 py-3 text-sm"
                  style={{ borderColor: "color-mix(in oklab, var(--fg) 10%, transparent)" }}
                >
                  {t.summary}
                </div>
              </li>
            ))
          )}
        </ol>
      </section>

      {/* invoices */}
      {admin && <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wider opacity-80">
          Invoices
        </h2>
        <ul className="mt-3 space-y-2">
          {clientInvoices.length === 0 ? (
            <li className="text-sm opacity-80">
              No invoices yet.{" "}
              <a href={`${base}/invoices/new`} className="underline">
                Create one →
              </a>
            </li>
          ) : (
            clientInvoices.map((iv) => {
              const st = STATUS_STYLE[displayStatus(iv)];
              return (
                <li key={iv.id}>
                  <a
                    href={`${base}/invoices/${iv.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm hover:opacity-90"
                    style={{ borderColor: "color-mix(in oklab, var(--fg) 12%, transparent)" }}
                  >
                    <span className="font-mono text-[13px] font-medium">{iv.number}</span>
                    <span className="font-mono text-[12px] opacity-80">
                      {iv.dueAt ? iv.dueAt.toISOString().slice(0, 10) : "—"}
                    </span>
                    <span className="tabular-nums">{money(iv.total, iv.currency)}</span>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[12px]"
                      style={{ background: `color-mix(in oklab, ${st.tint} 16%, transparent)`, color: st.tint }}
                    >
                      {st.label}
                    </span>
                  </a>
                </li>
              );
            })
          )}
        </ul>
      </section>}

      {/* edit */}
      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wider opacity-80">
          Edit details
        </h2>
        <form action={updateClient} className="mt-3 space-y-4">
          <input type="hidden" name="id" value={c.id} />
          <ClientFields
            c={{
              name: c.name,
              company: c.company,
              email: c.email,
              phone: c.phone,
              source: c.source,
              status: c.status,
              service: c.service,
              projectSummary: c.projectSummary,
              valueUsd: c.valueUsd,
              nextFollowUpAt: c.nextFollowUpAt,
            }}
          />
          <button
            type="submit"
            className="h-11 rounded-lg px-6 text-sm font-semibold"
            style={{ background: "var(--accent)", color: "var(--accent-fg)" }}
          >
            Save changes
          </button>
        </form>
      </section>

      {/* delete */}
      {admin && <section className="mt-12 rounded-2xl border p-5" style={{ borderColor: "rgba(220,60,60,0.35)" }}>
        <h2 className="text-sm font-semibold" style={{ color: "#b3321d" }}>
          Delete this client
        </h2>
        <p className="mt-1 text-[13px] opacity-80">
          This removes the client with their deals, projects, files, messages and timeline, and it cannot
          be undone. Export the client list first if you are unsure.
        </p>
        <form action={deleteClient} className="mt-3">
          <input type="hidden" name="id" value={c.id} />
          <button
            type="submit"
            className="rounded-lg border px-4 py-2 text-[13px]"
            style={{ borderColor: "rgba(220,60,60,0.5)", color: "#b3321d" }}
          >
            Delete client permanently
          </button>
        </form>
      </section>}
    </div>
  );
}
