"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { clients, contracts, deals, interactions, invoices } from "@/lib/db/schema";
import { requireAdmin, requireSession } from "@/lib/studio/session";
import { STUDIO_PATH } from "@/lib/studio/config";
import { isStatus } from "@/lib/studio/crm";

// Every action re-verifies the session server-side (defence in depth —
// the hidden path is layer one, this is layer two).

function str(fd: FormData, k: string): string {
  return String(fd.get(k) ?? "").trim();
}

function optional(fd: FormData, k: string): string | null {
  const v = str(fd, k);
  return v === "" ? null : v;
}

function money(fd: FormData, k: string): string | null {
  const v = str(fd, k).replace(/[$,\s]/g, "");
  if (v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n.toFixed(2) : null;
}

function dateOrNull(fd: FormData, k: string): Date | null {
  const v = str(fd, k);
  if (v === "") return null;
  const d = new Date(`${v}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function fields(fd: FormData) {
  const status = str(fd, "status");
  return {
    name: str(fd, "name"),
    company: optional(fd, "company"),
    email: optional(fd, "email"),
    phone: optional(fd, "phone"),
    source: str(fd, "source") || "direct",
    status: isStatus(status) ? status : "lead",
    service: optional(fd, "service"),
    projectSummary: optional(fd, "project_summary"),
    valueUsd: money(fd, "value_usd"),
    nextFollowUpAt: dateOrNull(fd, "next_follow_up_at"),
  };
}

export async function createClient(fd: FormData) {
  await requireSession();
  const f = fields(fd);
  if (!f.name) return;
  const db = getDb();
  const [row] = await db
    .insert(clients)
    .values({ ...f, updatedAt: new Date() })
    .returning({ id: clients.id });
  // First interaction preserves how the lead arrived.
  const note = optional(fd, "first_note");
  if (row && note) {
    await db.insert(interactions).values({
      clientId: row.id,
      type: "note",
      summary: note,
    });
  }
  revalidatePath("/[gate]", "layout");
  redirect(`/${STUDIO_PATH}/clients/${row.id}`);
}

export async function updateClient(fd: FormData) {
  await requireSession();
  const id = Number(str(fd, "id"));
  if (!Number.isSafeInteger(id)) return;
  const f = fields(fd);
  if (!f.name) return;
  const db = getDb();
  await db
    .update(clients)
    .set({ ...f, updatedAt: new Date() })
    .where(eq(clients.id, id));
  revalidatePath("/[gate]", "layout");
}

export async function setClientStatus(fd: FormData) {
  await requireSession();
  const id = Number(str(fd, "id"));
  const status = str(fd, "status");
  if (!Number.isSafeInteger(id) || !isStatus(status)) return;
  const db = getDb();
  await db
    .update(clients)
    .set({ status, updatedAt: new Date() })
    .where(eq(clients.id, id));
  revalidatePath("/[gate]", "layout");
}

export async function addInteraction(fd: FormData) {
  await requireSession();
  const clientId = Number(str(fd, "client_id"));
  const summary = str(fd, "summary");
  const type = str(fd, "type");
  if (!Number.isSafeInteger(clientId) || summary === "") return;
  const db = getDb();
  await db.insert(interactions).values({
    clientId,
    type: ["call", "email", "meeting", "note"].includes(type) ? type : "note",
    summary,
    happenedAt: dateOrNull(fd, "happened_at") ?? new Date(),
  });
  revalidatePath("/[gate]", "layout");
}

export async function deleteClient(fd: FormData) {
  await requireAdmin();
  const id = Number(str(fd, "id"));
  if (!Number.isSafeInteger(id)) return;
  const kept = await getDb().transaction(async (tx) => {
    // Invoices and signed agreements are records, so a client who has any stays.
    const mine = inArray(contracts.dealId, tx.select({ id: deals.id }).from(deals).where(eq(deals.clientId, id)));
    if (await tx.$count(invoices, eq(invoices.clientId, id))) return true;
    if (await tx.$count(contracts, and(mine, eq(contracts.status, "signed")))) return true;
    await tx.delete(contracts).where(mine);
    await tx.delete(clients).where(eq(clients.id, id));
    return false;
  });
  if (kept) redirect(`/${STUDIO_PATH}/clients/${id}?kept=1`);
  revalidatePath("/[gate]", "layout");
  redirect(`/${STUDIO_PATH}/clients`);
}
