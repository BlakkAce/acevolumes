"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { timeEntries, timers } from "@/lib/db/schema";
import { dateOf, idOf, text, today } from "@/lib/studio/form";
import type { Tx } from "@/lib/studio/move-deal";
import { requireSession } from "@/lib/studio/session";

const DAY = 24 * 60;
const refresh = () => revalidatePath("/[gate]", "layout");

/** Turns a running clock into a time entry. A clock left on overnight counts for one day at most. */
async function finish(tx: Tx, memberId: number) {
  const [t] = await tx.delete(timers).where(eq(timers.memberId, memberId)).returning();
  if (!t) return;
  const minutes = Math.min(DAY, Math.max(1, Math.round((Date.now() - t.startedAt.getTime()) / 60000)));
  await tx.insert(timeEntries).values({ projectId: t.projectId, memberId, minutes, workedOn: t.startedAt.toISOString().slice(0, 10), note: t.note });
}

export async function startTimer(fd: FormData) {
  const me = await requireSession();
  const projectId = idOf(fd, "project_id");
  if (!projectId) return;
  await getDb().transaction(async (tx) => {
    await finish(tx, me.id);
    await tx.insert(timers).values({ memberId: me.id, projectId, note: text(fd, "note", 200) || null }).onConflictDoNothing();
  });
  refresh();
}

export async function stopTimer() {
  const me = await requireSession();
  await getDb().transaction((tx) => finish(tx, me.id));
  refresh();
}

export async function addTime(fd: FormData) {
  const me = await requireSession();
  const projectId = idOf(fd, "project_id");
  const minutes = Math.round(Number(text(fd, "hours", 10).replace(",", ".")) * 60);
  if (!projectId || !(minutes > 0) || minutes > DAY) return;
  await getDb().insert(timeEntries).values({ projectId, memberId: me.id, minutes, workedOn: dateOf(fd, "worked_on") ?? today(), note: text(fd, "note", 200) || null });
  refresh();
}

export async function deleteTime(fd: FormData) {
  const me = await requireSession();
  const mine = eq(timeEntries.memberId, me.id);
  await getDb().delete(timeEntries).where(and(eq(timeEntries.id, idOf(fd)), me.role === "admin" ? undefined : mine));
  refresh();
}
