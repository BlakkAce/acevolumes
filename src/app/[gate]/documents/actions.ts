"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { CURRENCY_CHOICES } from "@/lib/currency";
import { getDb } from "@/lib/db";
import { clients, contracts, deals, interactions, proposals, type ProposalItem } from "@/lib/db/schema";
import { STUDIO_PATH } from "@/lib/studio/config";
import { DEFAULT_TERMS, draftContract, itemsTotal, newShareToken } from "@/lib/studio/documents";
import { moveDealIn } from "@/lib/studio/move-deal";
import { requireAdmin, requireSession } from "@/lib/studio/session";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (fd: FormData, k = "id") => {
  const n = Number(str(fd, k));
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
};
const pct = (fd: FormData) => Math.min(Math.max(Math.round(Number(str(fd, "deposit_pct")) || 0), 0), 100);
const amount = (v: string) => {
  const n = Number(v.replace(/[^\d.]/g, ""));
  return n > 0 && n < 1e10 ? Math.round(n * 100) / 100 : 0;
};
const refresh = () => revalidatePath("/[gate]", "layout");
const at = (kind: "proposal" | "contract", id: number) => `/${STUDIO_PATH}/documents/${kind}/${id}`;

async function dealWithClient(id: number) {
  const [row] = await getDb()
    .select({ d: deals, name: clients.name, company: clients.company })
    .from(deals)
    .innerJoin(clients, eq(clients.id, deals.clientId))
    .where(eq(deals.id, id));
  return row;
}

export async function newProposal(fd: FormData) {
  await requireSession();
  const row = await dealWithClient(num(fd, "deal_id"));
  if (!row) return;
  const { d } = row;
  const [p] = await getDb()
    .insert(proposals)
    .values({
      dealId: d.id,
      title: d.title,
      terms: DEFAULT_TERMS,
      items: [{ title: d.service || d.title, detail: "", price: Number(d.value ?? 0) }],
      currency: d.currency,
      shareToken: newShareToken(),
      validUntil: new Date(Date.now() + 14 * 864e5),
    })
    .returning({ id: proposals.id });
  refresh();
  redirect(at("proposal", p.id));
}

/** Saves a draft. A shared proposal cannot change under the client while they read it. */
export async function saveProposal(fd: FormData) {
  await requireSession();
  const id = num(fd);
  const title = str(fd, "title").slice(0, 200);
  const details = fd.getAll("item_detail").map(String);
  const prices = fd.getAll("item_price").map(String);
  const items: ProposalItem[] = fd
    .getAll("item_title")
    .map((t, i) => ({
      title: String(t).trim().slice(0, 200),
      detail: (details[i] ?? "").trim().slice(0, 1000),
      price: amount(prices[i] ?? ""),
    }))
    .filter((i) => i.title)
    .slice(0, 50);
  if (!id || !title || !items.length) return;
  const until = new Date(`${str(fd, "valid_until")}T23:59:59Z`);
  const currency = str(fd, "currency").toUpperCase();
  const [saved] = await getDb()
    .update(proposals)
    .set({
      title,
      items,
      intro: str(fd, "intro").slice(0, 5000) || null,
      terms: str(fd, "terms").slice(0, 5000) || null,
      depositPct: pct(fd),
      currency: CURRENCY_CHOICES.includes(currency) ? currency : "USD",
      validUntil: Number.isNaN(until.getTime()) ? null : until,
    })
    .where(and(eq(proposals.id, id), eq(proposals.status, "draft")))
    .returning({ id: proposals.id });
  if (saved && str(fd, "then") === "share") await shareProposal(id);
  refresh();
}

async function shareProposal(id: number) {
  await getDb().transaction(async (tx) => {
    const [p] = await tx
      .update(proposals)
      .set({ status: "sent", sentAt: new Date(), viewedAt: null })
      .where(and(eq(proposals.id, id), eq(proposals.status, "draft")))
      .returning();
    if (!p) return;
    const [d] = await tx
      .update(deals)
      .set({ value: itemsTotal(p.items).toFixed(2), currency: p.currency, updatedAt: new Date() })
      .where(eq(deals.id, p.dealId))
      .returning();
    await moveDealIn(tx, d.id, "proposal", { onlyForward: true });
    await tx.insert(interactions).values({ clientId: d.clientId, type: "note", summary: `Proposal ready to send: ${p.title}` });
  });
}

/** Closes the client's link so the proposal can be edited again. */
export async function reopenProposal(fd: FormData) {
  await requireSession();
  await getDb()
    .update(proposals)
    .set({ status: "draft", sentAt: null, decidedAt: null, decidedBy: null })
    .where(and(eq(proposals.id, num(fd)), ne(proposals.status, "accepted")));
  refresh();
}

export async function deleteProposal(fd: FormData) {
  await requireSession();
  await getDb().delete(proposals).where(and(eq(proposals.id, num(fd)), eq(proposals.status, "draft")));
  refresh();
  redirect(`/${STUDIO_PATH}/documents`);
}

/** Drafts a contract from a deal, using its accepted or chosen proposal when there is one. */
export async function newContract(fd: FormData) {
  await requireSession();
  const proposalId = num(fd, "proposal_id");
  const [p] = proposalId ? await getDb().select().from(proposals).where(eq(proposals.id, proposalId)) : [];
  const row = await dealWithClient(p?.dealId ?? num(fd, "deal_id"));
  if (!row) return;
  const { d } = row;
  const items = p?.items ?? [];
  const total = p ? itemsTotal(items) : Number(d.value ?? 0);
  const currency = p?.currency ?? d.currency;
  const depositPct = p?.depositPct ?? 50;
  const [c] = await getDb()
    .insert(contracts)
    .values({
      dealId: d.id,
      proposalId: p?.id ?? null,
      title: `Service agreement: ${p?.title ?? d.title}`,
      body: draftContract({
        client: row.company || row.name,
        project: p?.title ?? d.title,
        items,
        total,
        currency,
        depositPct,
        terms: p?.terms,
      }),
      total: total.toFixed(2),
      currency,
      depositPct,
      shareToken: newShareToken(),
    })
    .returning({ id: contracts.id });
  refresh();
  redirect(at("contract", c.id));
}

export async function saveContract(fd: FormData) {
  const me = await requireSession();
  const share = str(fd, "then") === "share";
  // Sharing makes an offer the company is bound by once signed.
  if (share) await requireAdmin();
  const title = str(fd, "title").slice(0, 200);
  const body = str(fd, "body").replace(/\r\n/g, "\n").slice(0, 60000);
  if (!title || body.length < 50) return;
  const currency = str(fd, "currency").toUpperCase();
  await getDb()
    .update(contracts)
    .set({
      title,
      body,
      total: amount(str(fd, "total")).toFixed(2),
      depositPct: pct(fd),
      currency: CURRENCY_CHOICES.includes(currency) ? currency : "USD",
      ...(share ? { status: "sent", sentAt: new Date(), sentBy: me.name, viewedAt: null } : {}),
    })
    .where(and(eq(contracts.id, num(fd)), eq(contracts.status, "draft")));
  refresh();
}

export async function reopenContract(fd: FormData) {
  await requireAdmin();
  await getDb()
    .update(contracts)
    .set({ status: "draft", sentAt: null, sentBy: null })
    .where(and(eq(contracts.id, num(fd)), eq(contracts.status, "sent")));
  refresh();
}

export async function deleteContract(fd: FormData) {
  await requireSession();
  await getDb().delete(contracts).where(and(eq(contracts.id, num(fd)), eq(contracts.status, "draft")));
  refresh();
  redirect(`/${STUDIO_PATH}/documents`);
}
