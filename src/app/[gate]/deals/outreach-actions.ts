"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { clients, deals, interactions, outreachSteps } from "@/lib/db/schema";
import { dateOf, idOf, text } from "@/lib/studio/form";
import { moveDealIn } from "@/lib/studio/move-deal";
import { planNextStep, startOutreach } from "@/lib/studio/outreach";
import { requireSession } from "@/lib/studio/session";

const refresh = () => revalidatePath("/[gate]", "layout");

export async function planOutreach(fd: FormData) {
  await requireSession();
  const id = idOf(fd, "deal_id");
  await getDb().transaction(async (tx) => {
    const [d] = await tx.select({ who: clients.company, name: clients.name }).from(deals).innerJoin(clients, eq(clients.id, deals.clientId)).where(eq(deals.id, id));
    if (d) await startOutreach(tx, id, d.who || d.name);
  });
  refresh();
}

export async function saveStep(fd: FormData) {
  await requireSession();
  const subject = text(fd, "subject", 200);
  const body = text(fd, "body", 3000);
  const dueOn = dateOf(fd, "due_on");
  if (!subject || !body || !dueOn) return;
  await getDb().transaction(async (tx) => {
    const [s] = await tx.update(outreachSteps).set({ subject, body, dueOn }).where(and(eq(outreachSteps.id, idOf(fd)), eq(outreachSteps.status, "waiting"))).returning();
    if (s) await planNextStep(tx, s.dealId);
  });
  refresh();
}

export async function markSent(fd: FormData) {
  await requireSession();
  await getDb().transaction(async (tx) => {
    const [s] = await tx.update(outreachSteps).set({ status: "sent", sentAt: new Date() }).where(and(eq(outreachSteps.id, idOf(fd)), eq(outreachSteps.status, "waiting"))).returning();
    if (!s) return;
    const [d] = await tx.select().from(deals).where(eq(deals.id, s.dealId));
    await tx.insert(interactions).values({ clientId: d.clientId, type: "email", summary: `Sent: ${s.subject}` });
    await planNextStep(tx, s.dealId);
  });
  refresh();
}

/** Stops the remaining emails, so nobody who answered is chased again. */
export async function theyReplied(fd: FormData) {
  await requireSession();
  const id = idOf(fd, "deal_id");
  await getDb().transaction(async (tx) => {
    await moveDealIn(tx, id, "contacted", { onlyForward: true });
    await tx.update(outreachSteps).set({ status: "stopped" }).where(and(eq(outreachSteps.dealId, id), eq(outreachSteps.status, "waiting")));
    const [d] = await tx.update(deals).set({ nextStep: "Answer their reply", nextFollowUpAt: new Date(), updatedAt: new Date() }).where(eq(deals.id, id)).returning();
    if (d) await tx.insert(interactions).values({ clientId: d.clientId, type: "email", summary: "They replied to our emails" });
  });
  refresh();
}
