"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomBytes } from "crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { interactions, invoiceItems, invoices, payments } from "@/lib/db/schema";
import { amountOf, dateOf, idOf, linkOf, text, today } from "@/lib/studio/form";
import { settle } from "@/lib/studio/money";
import { requireAdmin } from "@/lib/studio/session";
import { STUDIO_PATH } from "@/lib/studio/config";
import { computeTotals, nextInvoiceNumber, usd } from "@/lib/studio/invoices";

function str(fd: FormData, k: string): string {
  return String(fd.get(k) ?? "").trim();
}

function dateOrNull(fd: FormData, k: string): Date | null {
  const v = str(fd, k);
  if (!v) return null;
  const d = new Date(`${v}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseItems(fd: FormData) {
  const descs = fd.getAll("li_desc").map((v) => String(v).trim());
  const qtys = fd.getAll("li_qty").map((v) => String(v));
  const prices = fd.getAll("li_price").map((v) => String(v));
  const items = descs
    .map((description, i) => ({
      description,
      qty: Number(qtys[i] ?? "1") || 1,
      unitPrice: Number(prices[i] ?? "0") || 0,
    }))
    .filter((it) => it.description !== "");
  return items.map((it) => ({
    description: it.description,
    qty: it.qty.toFixed(2),
    unitPrice: it.unitPrice.toFixed(2),
  }));
}

function commonFields(fd: FormData) {
  const taxRate = Number(str(fd, "tax_rate").replace("%", "")) || 0;
  const cur = str(fd, "currency").toUpperCase();
  return {
    clientId: Number(str(fd, "client_id")),
    issuedAt: dateOrNull(fd, "issued_at"),
    dueAt: dateOrNull(fd, "due_at"),
    paymentInstructions: str(fd, "payment_instructions") || null,
    taxRatePct: Math.min(Math.max(taxRate, 0), 90),
    currency: /^[A-Z]{3}$/.test(cur) ? cur : "USD",
  };
}

export async function createInvoice(fd: FormData) {
  await requireAdmin();
  const f = commonFields(fd);
  if (!Number.isSafeInteger(f.clientId) || f.clientId <= 0) return;
  const items = parseItems(fd);
  if (items.length === 0) return;
  const db = getDb();

  const totals = computeTotals(items, f.taxRatePct / 100);
  const [row] = await db
    .insert(invoices)
    .values({
      clientId: f.clientId,
      number: await nextInvoiceNumber(),
      currency: f.currency,
      status: "draft",
      subtotal: totals.subtotal,
      tax: totals.tax,
      total: totals.total,
      paymentInstructions: f.paymentInstructions,
      shareToken: randomBytes(24).toString("hex"),
      issuedAt: f.issuedAt,
      dueAt: f.dueAt,
      payUrl: linkOf(fd, "pay_url"),
    })
    .returning({ id: invoices.id });
  if (!row) return;
  await db
    .insert(invoiceItems)
    .values(items.map((it, i) => ({ ...it, invoiceId: row.id, position: i })));

  revalidatePath("/[gate]", "layout");
  redirect(`/${STUDIO_PATH}/invoices/${row.id}`);
}

export async function updateInvoice(fd: FormData) {
  await requireAdmin();
  const id = Number(str(fd, "id"));
  if (!Number.isSafeInteger(id)) return;
  const f = commonFields(fd);
  const items = parseItems(fd);
  if (items.length === 0) return;
  const db = getDb();

  // Totals are always recomputed server-side; the stored status stays as-is
  // unless the status field explicitly says otherwise.
  const totals = computeTotals(items, f.taxRatePct / 100);
  await db.transaction(async (tx) => {
  const paidAlready = await tx.$count(payments, eq(payments.invoiceId, id));
  await tx
    .update(invoices)
    .set({
      clientId: f.clientId,
      // Payments were taken in the old currency, so it stays once there are any.
      ...(paidAlready ? {} : { currency: f.currency }),
      issuedAt: f.issuedAt,
      dueAt: f.dueAt,
      payUrl: linkOf(fd, "pay_url"),
      paymentInstructions: f.paymentInstructions,
      subtotal: totals.subtotal,
      tax: totals.tax,
      total: totals.total,
    })
    .where(eq(invoices.id, id));
  await tx.delete(invoiceItems).where(eq(invoiceItems.invoiceId, id));
  await tx
    .insert(invoiceItems)
    .values(items.map((it, i) => ({ ...it, invoiceId: id, position: i })));
  await settle(tx, id);
  });

  revalidatePath("/[gate]", "layout");
}

export async function setInvoiceStatus(fd: FormData) {
  await requireAdmin();
  const id = idOf(fd);
  const status = str(fd, "status");
  if (status !== "draft" && status !== "sent") return;
  await getDb().transaction(async (tx) => {
    await tx.update(invoices).set({ status }).where(eq(invoices.id, id));
    await settle(tx, id); // money already received decides the status
  });
  revalidatePath("/[gate]", "layout");
}

export async function addPayment(fd: FormData) {
  await requireAdmin();
  const id = idOf(fd);
  const amount = amountOf(fd);
  if (!id || !amount) return;
  await getDb().transaction(async (tx) => {
    const [inv] = await tx.select().from(invoices).where(eq(invoices.id, id)).for("update");
    if (!inv) return;
    await tx.insert(payments).values({
      invoiceId: id,
      amount: amount.toFixed(2),
      paidOn: dateOf(fd, "paid_on") ?? today(),
      method: text(fd, "method", 80) || null,
    });
    await settle(tx, id);
    await tx.insert(interactions).values({
      clientId: inv.clientId,
      type: "note",
      summary: `Payment received for ${inv.number}: ${usd(amount, inv.currency)}`,
    });
  });
  revalidatePath("/[gate]", "layout");
}

export async function removePayment(fd: FormData) {
  await requireAdmin();
  await getDb().transaction(async (tx) => {
    const [gone] = await tx.delete(payments).where(eq(payments.id, idOf(fd))).returning();
    if (gone) await settle(tx, gone.invoiceId);
  });
  revalidatePath("/[gate]", "layout");
}

/** Notes that a reminder email was opened, so nobody chases twice in a day. */
export async function markReminded(id: number) {
  await requireAdmin();
  if (!Number.isSafeInteger(id)) return;
  await getDb().update(invoices).set({ remindedAt: new Date() }).where(eq(invoices.id, id));
  revalidatePath("/[gate]", "layout");
}

export async function deleteInvoice(fd: FormData) {
  await requireAdmin();
  const id = Number(str(fd, "id"));
  if (!Number.isSafeInteger(id)) return;
  const db = getDb();
  // Money that came in stays on record: its payments must be removed first.
  if (await db.$count(payments, eq(payments.invoiceId, id))) return;
  await db.delete(invoices).where(eq(invoices.id, id));
  revalidatePath("/[gate]", "layout");
  redirect(`/${STUDIO_PATH}/invoices`);
}
