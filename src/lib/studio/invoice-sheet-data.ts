import { asc, eq } from "drizzle-orm";
import type { SheetData } from "@/components/invoice-sheet";
import { getDb } from "@/lib/db";
import { clients, invoiceItems, invoices, payments } from "@/lib/db/schema";
import { displayStatus } from "./invoices";

/** Everything the printed and client versions of an invoice show. */
export async function sheetData(inv: typeof invoices.$inferSelect): Promise<SheetData> {
  const db = getDb();
  const [[client], items, paid] = await Promise.all([
    db.select().from(clients).where(eq(clients.id, inv.clientId)),
    db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, inv.id)).orderBy(asc(invoiceItems.position)),
    db.select({ amount: payments.amount }).from(payments).where(eq(payments.invoiceId, inv.id)),
  ]);
  return {
    number: inv.number,
    currency: inv.currency,
    status: displayStatus(inv),
    issuedAt: inv.issuedAt,
    dueAt: inv.dueAt,
    subtotal: inv.subtotal,
    tax: inv.tax,
    total: inv.total,
    paid: paid.reduce((n, p) => n + Number(p.amount), 0),
    payUrl: inv.payUrl,
    paymentInstructions: inv.paymentInstructions,
    clientName: client?.name ?? "",
    clientCompany: client?.company ?? null,
    clientEmail: client?.email ?? null,
    items: items.map((it) => ({ description: it.description, qty: it.qty, unitPrice: it.unitPrice })),
  };
}
