import { randomBytes } from "crypto";
import { and, eq, lte, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { invoiceItems, invoices, retainers } from "@/lib/db/schema";
import { today } from "./form";
import { nextInvoiceNumber } from "./invoices";
import type { Tx } from "./move-deal";

/** What has come in for an invoice, for use inside a query on invoices. Names are spelled out because
 * Drizzle drops the table name in single-table queries, which would match the wrong id column. */
export const paidSql = sql<string>`coalesce((select sum(p.amount) from payments p where p.invoice_id = "invoices"."id"), 0)`;
/** What is still to come in for a sent invoice. */
export const leftSql = sql<string>`case when ${invoices.status} = 'sent' then greatest(${invoices.total} - ${paidSql}, 0) else 0 end`;

/** Money received decides the status: paid once it covers the total, otherwise sent. */
export async function settle(tx: Tx, invoiceId: number): Promise<void> {
  await tx
    .update(invoices)
    .set({
      status: sql`case
        when ${paidSql} > 0 and ${paidSql} >= ${invoices.total} then 'paid'
        when ${paidSql} > 0 or ${invoices.status} = 'paid' then 'sent'
        else ${invoices.status} end`,
    })
    .where(eq(invoices.id, invoiceId));
}

/** The next time a day of the month comes round after `after`. Day 31 becomes the last day of a short month. */
export function nextMonthly(after: string, day: number): string {
  const [y, m] = after.split("-").map(Number);
  for (let i = 0; ; i++) {
    const last = new Date(Date.UTC(y, m + i, 0)).getUTCDate();
    const date = new Date(Date.UTC(y, m - 1 + i, Math.min(day, last))).toISOString().slice(0, 10);
    if (date > after) return date;
  }
}

/** Drafts an invoice for every monthly plan that is due. Safe to run twice: the date moves on in the same step. */
export async function runRetainers(): Promise<number> {
  const db = getDb();
  const due = await db.select({ id: retainers.id }).from(retainers).where(and(eq(retainers.active, true), lte(retainers.nextOn, today())));
  let made = 0;
  for (const { id } of due) {
    await db.transaction(async (tx) => {
      const [r] = await tx.select().from(retainers).where(eq(retainers.id, id)).for("update");
      if (!r?.active || r.nextOn > today()) return;
      const month = new Date(r.nextOn).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
      const [inv] = await tx
        .insert(invoices)
        .values({
          clientId: r.clientId,
          number: await nextInvoiceNumber(tx),
          currency: r.currency,
          status: "draft",
          subtotal: r.amount,
          total: r.amount,
          shareToken: randomBytes(24).toString("hex"),
          issuedAt: new Date(),
          dueAt: new Date(Date.now() + 14 * 864e5),
        })
        .returning({ id: invoices.id });
      await tx.insert(invoiceItems).values({ invoiceId: inv.id, description: `${r.title}, ${month}`, qty: "1", unitPrice: r.amount, position: 0 });
      await tx.update(retainers).set({ nextOn: nextMonthly(r.nextOn, r.dayOfMonth) }).where(eq(retainers.id, id));
      made++;
    });
  }
  return made;
}
