"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { clients, contacts, contracts, deals } from "@/lib/db/schema";
import { requireAdmin, requireSession } from "@/lib/studio/session";
import { STUDIO_PATH } from "@/lib/studio/config";
import { isStage, type Stage } from "@/lib/studio/deals";
import { moveDealIn } from "@/lib/studio/move-deal";
import { CURRENCY_CHOICES } from "@/lib/currency";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opt = (fd: FormData, k: string) => str(fd, k) || null;

function id(fd: FormData, k = "id"): number | null {
  const n = Number(str(fd, k));
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function fields(fd: FormData) {
  const amount = Number(str(fd, "value").replace(/[^\d.]/g, ""));
  const date = new Date(`${str(fd, "next_follow_up_at")}T12:00:00Z`);
  const currency = str(fd, "currency").toUpperCase();
  return {
    title: str(fd, "title").slice(0, 160),
    service: opt(fd, "service"),
    value: amount > 0 && amount < 1e10 ? amount.toFixed(2) : null,
    currency: CURRENCY_CHOICES.includes(currency) ? currency : "USD",
    notes: opt(fd, "notes"),
    nextStep: opt(fd, "next_step"),
    nextFollowUpAt: Number.isNaN(date.getTime()) ? null : date,
  };
}

const refresh = () => revalidatePath("/[gate]", "layout");

export async function createDeal(fd: FormData) {
  await requireSession();
  const f = fields(fd);
  const newClient = str(fd, "new_client").slice(0, 160);
  const existing = id(fd, "client_id");
  if (!f.title || (!existing && !newClient)) return;
  const dealId = await getDb().transaction(async (tx) => {
    let clientId = existing;
    if (newClient) {
      const [c] = await tx
        .insert(clients)
        .values({ name: newClient, email: opt(fd, "new_email"), service: f.service })
        .returning({ id: clients.id });
      clientId = c.id;
    }
    const [d] = await tx.insert(deals).values({ ...f, clientId: clientId! }).returning({ id: deals.id });
    return d.id;
  });
  refresh();
  redirect(`/${STUDIO_PATH}/deals/${dealId}`);
}

export async function updateDeal(fd: FormData) {
  await requireSession();
  const dealId = id(fd);
  const f = fields(fd);
  if (!dealId || !f.title) return;
  await getDb().update(deals).set({ ...f, updatedAt: new Date() }).where(eq(deals.id, dealId));
  refresh();
}

export async function moveDeal(dealId: number, stage: Stage, lostReason?: string) {
  await requireSession();
  if (!Number.isSafeInteger(dealId) || !isStage(stage)) return;
  await getDb().transaction((tx) => moveDealIn(tx, dealId, stage, { lostReason }));
  refresh();
}

export async function moveDealForm(fd: FormData) {
  const dealId = id(fd);
  const stage = str(fd, "stage");
  if (dealId && isStage(stage)) await moveDeal(dealId, stage, str(fd, "lost_reason"));
}

export async function deleteDeal(fd: FormData) {
  await requireAdmin();
  const dealId = id(fd);
  if (!dealId) return;
  const kept = await getDb().transaction(async (tx) => {
    // Unsigned drafts go with the deal; a signed agreement keeps it.
    await tx.delete(contracts).where(and(eq(contracts.dealId, dealId), ne(contracts.status, "signed")));
    if (await tx.$count(contracts, eq(contracts.dealId, dealId))) return true;
    await tx.delete(deals).where(eq(deals.id, dealId));
    return false;
  });
  refresh();
  if (kept) redirect(`/${STUDIO_PATH}/deals/${dealId}?kept=1`);
  redirect(`/${STUDIO_PATH}/deals`);
}

export async function addContact(fd: FormData) {
  await requireSession();
  const clientId = id(fd, "client_id");
  const name = str(fd, "name").slice(0, 160);
  if (!clientId || !name) return;
  await getDb()
    .insert(contacts)
    .values({ clientId, name, role: opt(fd, "role"), email: opt(fd, "email"), phone: opt(fd, "phone") });
  refresh();
}

export async function deleteContact(fd: FormData) {
  await requireSession();
  const contactId = id(fd);
  if (!contactId) return;
  await getDb().delete(contacts).where(eq(contacts.id, contactId));
  refresh();
}
