import { Suspense } from "react";
import { connection } from "next/server";
import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb, dbConfigured } from "@/lib/db";
import { clients, invoiceItems, invoices, payments } from "@/lib/db/schema";
import { STATUS_STYLE, displayStatus, usd as money } from "@/lib/studio/invoices";
import {
  STUDIO_PATH,
  studioConfigured,
} from "@/lib/studio/config";
import { currentMember } from "@/lib/studio/session";
import { LoginView } from "../../login-view";
import { niceDay, today } from "@/lib/studio/form";
import { CARD, INPUT, NoAccess, PRIMARY } from "../../ui";
import { ItemsEditor } from "../items-editor";
import { ShareBar } from "../share-bar";
import { addPayment, deleteInvoice, removePayment, setInvoiceStatus, updateInvoice } from "../actions";
import { CURRENCY_CHOICES } from "@/lib/currency";

const input =
  "h-10 w-full rounded-lg border bg-transparent px-3 text-sm outline-none";
const border = { borderColor: "color-mix(in oklab, var(--fg) 18%, transparent)" };
const label = "mb-1 block font-mono text-[13px] uppercase tracking-wider opacity-80";

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ gate: string; id: string }>;
}) {
  // Slug guard BEFORE any await/stream: wrong-slug paths must return a real
  // 404 status, not a streamed 200 shell with not-found content.
  const { gate: __gate } = await params;
  if (__gate !== STUDIO_PATH) notFound();
  // Route is fully dynamic: no prerendered shell exists to be CDN-cached.
  await connection();
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl px-4 py-10 opacity-30">
          <div className="h-64 rounded-2xl bg-current" />
        </div>
      }
    >
      <Detail p={params} />
    </Suspense>
  );
}

async function Detail({ p }: { p: Promise<{ gate: string; id: string }> }) {
  await connection(); // dynamic boundary
  const { gate, id: idRaw } = await p;
  if (!studioConfigured() || gate !== STUDIO_PATH) notFound();
  const member = await currentMember();
  if (!member) return <LoginView error="expired" />;
  if (member.role !== "admin") return <NoAccess />;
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

  const [inv] = await db.select().from(invoices).where(eq(invoices.id, id)).limit(1);
  if (!inv) notFound();
  const [client] = await db
    .select()
    .from(clients)
    .where(eq(clients.id, inv.clientId))
    .limit(1);
  const items = await db
    .select()
    .from(invoiceItems)
    .where(eq(invoiceItems.invoiceId, id))
    .orderBy(asc(invoiceItems.position));

  const got = await db.select().from(payments).where(eq(payments.invoiceId, id)).orderBy(asc(payments.paidOn), asc(payments.id));
  const paid = got.reduce((n, g) => n + Number(g.amount), 0);
  const left = Math.max(0, Math.round((Number(inv.total) - paid) * 100) / 100);
  const st = STATUS_STYLE[displayStatus(inv)];
  const base = `/${STUDIO_PATH}`;
  const dv = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
  const roster = await db
    .select({ id: clients.id, name: clients.name, company: clients.company })
    .from(clients)
    .orderBy(asc(clients.name));

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <a href={`${base}/invoices`} className="font-mono text-[12px] opacity-80 hover:opacity-100">
        ← Invoices
      </a>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-mono text-3xl font-semibold tracking-tight">{inv.number}</h1>
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px]"
          style={{ background: `color-mix(in oklab, ${st.tint} 16%, transparent)`, color: st.tint }}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: st.tint }} />
          {st.label}
        </span>
      </div>
      <p className="mt-1 text-sm opacity-80">
        {client?.name}
        {client?.company ? ` · ${client.company}` : ""}
      </p>

      <div
        className="mt-4 flex flex-wrap items-center gap-6 rounded-2xl border p-5"
        style={{ borderColor: "color-mix(in oklab, var(--fg) 12%, transparent)" }}
      >
        <div>
          <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">Total</p>
          <p className="text-2xl font-semibold tabular-nums">{money(inv.total, inv.currency)}</p>
        </div>
        <div>
          <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">Left to pay</p>
          <p className="text-2xl font-semibold tabular-nums">{money(left, inv.currency)}</p>
        </div>
        <div>
          <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">Subtotal</p>
          <p className="text-sm tabular-nums opacity-70">{money(inv.subtotal, inv.currency)}</p>
        </div>
        <div>
          <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">Tax</p>
          <p className="text-sm tabular-nums opacity-70">{money(inv.tax, inv.currency)}</p>
        </div>
        <div>
          <p className="font-mono text-[13px] uppercase tracking-wider opacity-80">Due</p>
          <p className="text-sm font-mono opacity-70">{dv(inv.dueAt) || "—"}</p>
        </div>
      </div>

      {/* status quick actions */}
      <div className="mt-4 flex flex-wrap gap-2">
        {(paid > 0 || inv.status === "paid" ? [] : (["draft", "sent"] as const))
          .filter((s) => s !== inv.status)
          .map((s) => (
            <form key={s} action={setInvoiceStatus}>
              <input type="hidden" name="id" value={inv.id} />
              <input type="hidden" name="status" value={s} />
              <button
                type="submit"
                className="rounded-full border px-3 py-1 text-[12px] opacity-70 hover:opacity-100"
                style={{ borderColor: `color-mix(in oklab, ${STATUS_STYLE[s].tint} 45%, transparent)` }}
              >
                Mark {s}
              </button>
            </form>
          ))}
      </div>

      <section className={`${CARD} mt-6 p-5`}>
        <h2 className="text-xl font-semibold">Payments</h2>
        <ul className="mt-2 divide-y divide-[var(--hairline)]">
          {got.map((g) => (
            <li key={g.id} className="flex items-center justify-between gap-4 py-2 text-[15px]">
              <span><strong className="tabular-nums">{money(g.amount, inv.currency)}</strong> on {niceDay(g.paidOn)}{g.method && `, ${g.method}`}</span>
              <form action={removePayment}><input type="hidden" name="id" value={g.id} /><button className="h-11 cursor-pointer px-2 text-[14px] font-semibold text-[#b3321d]">Remove</button></form>
            </li>
          ))}
          {got.length === 0 && <li className="py-2 text-[15px]">Nothing received yet.</li>}
        </ul>
        {left > 0 && (
          <form key={left} action={addPayment} className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <input type="hidden" name="id" value={inv.id} />
            <input name="amount" required inputMode="decimal" defaultValue={left.toFixed(2)} aria-label="Amount received" className={INPUT} />
            <input name="paid_on" type="date" required defaultValue={today()} aria-label="Date received" className={INPUT} />
            <input name="method" placeholder="Bank transfer, card" aria-label="How it was paid" className={INPUT} />
            <button className={PRIMARY}>Record payment</button>
          </form>
        )}
        {inv.remindedAt && left > 0 && <p className="mt-3 text-[14px]">Last reminder prepared {niceDay(inv.remindedAt)}.</p>}
      </section>

      <div className="mt-6">
        <ShareBar
          token={inv.shareToken}
          number={inv.number}
          total={money(left, inv.currency)}
          id={inv.id}
          base={base}
          overdue={displayStatus(inv) === "overdue"}
          payUrl={inv.payUrl}
          dueDate={dv(inv.dueAt)}
          clientEmail={client?.email ?? null}
          clientName={client?.name ?? "there"}
          paymentInstructions={inv.paymentInstructions}
          status={inv.status}
        />
      </div>

      {/* edit */}
      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wider opacity-80">Edit</h2>
        <form action={updateInvoice} className="mt-3 space-y-5">
          <input type="hidden" name="id" value={inv.id} />
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-1">
              <label htmlFor="client_id" className={label}>Client</label>
              <select id="client_id" name="client_id" defaultValue={String(inv.clientId)} className={input} style={border}>
                {roster.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}{c.company ? ` — ${c.company}` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="issued_at" className={label}>Issue date</label>
              <input id="issued_at" name="issued_at" type="date" defaultValue={dv(inv.issuedAt)} className={input} style={border} />
            </div>
            <div>
              <label htmlFor="due_at" className={label}>Due date</label>
              <input id="due_at" name="due_at" type="date" defaultValue={dv(inv.dueAt)} className={input} style={border} />
            </div>
            <div>
              <label htmlFor="currency" className={label}>Currency</label>
              <input id="currency" name="currency" list="currency-list" defaultValue={inv.currency} maxLength={3} className={input} style={border} />
              <datalist id="currency-list">
                {CURRENCY_CHOICES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>
          <ItemsEditor
            key={`${inv.subtotal}/${inv.tax}`}
            tax={Number(inv.subtotal) ? String(Number(((Number(inv.tax) / Number(inv.subtotal)) * 100).toFixed(4))) : "0"}
            initial={items.map((it) => ({
              description: it.description,
              qty: String(Number(it.qty)),
              unitPrice: String(Number(it.unitPrice)),
            }))}
          />
          <div>
            <label htmlFor="pay_url" className={label}>Online payment link</label>
            <input id="pay_url" name="pay_url" type="url" placeholder="https://" defaultValue={inv.payUrl ?? ""} className={input} style={border} />
            <p className="mt-1 text-[14px]">Paste a link from Paystack, Stripe, Flutterwave or PayPal and the client sees a Pay button.</p>
          </div>
          <div>
            <label htmlFor="payment_instructions" className={label}>Payment instructions</label>
            <textarea
              id="payment_instructions"
              name="payment_instructions"
              rows={3}
              defaultValue={inv.paymentInstructions ?? ""}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
              style={border}
            />
          </div>
          <button
            type="submit"
            className="h-11 rounded-lg px-6 text-sm font-semibold"
            style={{ background: "var(--accent)", color: "var(--accent-fg)" }}
          >
            Save changes
          </button>
        </form>
      </section>

      {/* danger zone */}
      <section
        className="mt-12 rounded-2xl border p-5"
        style={{ borderColor: "rgba(220,60,60,0.35)" }}
      >
        <h2 className="text-sm font-semibold" style={{ color: "#b3321d" }}>
          Danger zone
        </h2>
        <p className="mt-1 text-[13px] opacity-80">
          {got.length > 0
            ? "This invoice has payments, so it cannot be deleted. Remove the payments first if they were a mistake."
            : "Deleting this invoice also removes its line items and disables the client view link. There is no undo."}
        </p>
        {got.length === 0 && (<form action={deleteInvoice} className="mt-3">
          <input type="hidden" name="id" value={inv.id} />
          <button
            type="submit"
            className="rounded-lg border px-4 py-2 text-[13px]"
            style={{ borderColor: "rgba(220,60,60,0.5)", color: "#b3321d" }}
          >
            Delete invoice permanently
          </button>
        </form>)}
      </section>
    </div>
  );
}
