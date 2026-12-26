"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { dbConfigured, getDb } from "@/lib/db";
import { contracts, deals, interactions, invoiceItems, invoices } from "@/lib/db/schema";
import { cleanEmail, isEmail } from "@/lib/studio/accounts";
import { contractHash, depositOf, isShareToken } from "@/lib/studio/documents";
import { nextInvoiceNumber } from "@/lib/studio/invoices";
import { moveDealIn } from "@/lib/studio/move-deal";

export type SignState = { error?: string } | null;

/** Records who signed, when, from where, and a fingerprint of the exact text they saw. */
export async function signContract(_: SignState, fd: FormData): Promise<SignState> {
  const token = String(fd.get("token") ?? "");
  const name = String(fd.get("name") ?? "").trim().slice(0, 160);
  const email = cleanEmail(String(fd.get("email") ?? ""));
  if (!dbConfigured() || !isShareToken(token)) return { error: "This link does not work." };
  if (name.length < 2 || !isEmail(email)) return { error: "Please enter your full name and a valid email." };
  if (fd.get("agree") !== "yes") return { error: "Please tick the box to agree before signing." };
  const h = await headers();

  const signed = await getDb().transaction(async (tx) => {
    const [k] = await tx.select().from(contracts).where(eq(contracts.shareToken, token)).for("update");
    if (!k || k.status !== "sent") return null;
    const hash = contractHash(k.title, k.body);
    if (hash !== fd.get("hash")) return null;
    await tx
      .update(contracts)
      .set({
        status: "signed",
        signedName: name,
        signedEmail: email,
        signedAt: new Date(),
        signedIp: h.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 60) || null,
        signedAgent: h.get("user-agent")?.slice(0, 300) || null,
        signedHash: hash,
      })
      .where(eq(contracts.id, k.id));
    const [d] = await tx.select().from(deals).where(eq(deals.id, k.dealId));
    await tx.insert(interactions).values({ clientId: d.clientId, type: "note", summary: `${name} signed: ${k.title}` });
    await moveDealIn(tx, d.id, "won");
    return { k, clientId: d.clientId };
  });
  if (!signed) return { error: "This agreement has changed or closed since you opened it. Refresh the page to see the latest." };

  // The signature stands even if this fails; the invoice can be made by hand.
  await draftDepositInvoice(signed.k, signed.clientId).catch((err) =>
    console.error("deposit invoice failed", err instanceof Error ? err.message : err),
  );
  revalidatePath(`/contract/${token}`);
  revalidatePath("/[gate]", "layout");
  return null;
}

async function draftDepositInvoice(k: typeof contracts.$inferSelect, clientId: number) {
  const deposit = depositOf(Number(k.total), k.depositPct);
  if (deposit <= 0) return;
  const amount = deposit.toFixed(2);
  const number = await nextInvoiceNumber();
  await getDb().transaction(async (tx) => {
    const [inv] = await tx
      .insert(invoices)
      .values({
        clientId,
        number,
        currency: k.currency,
        status: "draft",
        subtotal: amount,
        tax: "0.00",
        total: amount,
        shareToken: randomBytes(24).toString("hex"),
        issuedAt: new Date(),
        dueAt: new Date(Date.now() + 7 * 864e5),
      })
      .returning({ id: invoices.id });
    await tx.insert(invoiceItems).values({
      invoiceId: inv.id,
      description: `Deposit (${k.depositPct}%): ${k.title}`,
      qty: "1",
      unitPrice: amount,
      position: 0,
    });
  });
}
