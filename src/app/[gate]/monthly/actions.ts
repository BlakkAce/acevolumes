"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { retainers } from "@/lib/db/schema";
import { STUDIO_PATH } from "@/lib/studio/config";
import { addDays, amountOf, currencyOf, dateOf, idOf, text, today } from "@/lib/studio/form";
import { nextMonthly, runRetainers } from "@/lib/studio/money";
import { requireAdmin } from "@/lib/studio/session";

const refresh = () => revalidatePath("/[gate]", "layout");

export async function addPlan(fd: FormData) {
  await requireAdmin();
  const clientId = idOf(fd, "client_id");
  const title = text(fd, "title", 160);
  const amount = amountOf(fd);
  const first = dateOf(fd, "first_on");
  if (!clientId || !title || !amount || !first || first < today()) return;
  await getDb().insert(retainers).values({ clientId, title, amount: amount.toFixed(2), currency: currencyOf(fd), dayOfMonth: Number(first.slice(8)), nextOn: first });
  refresh();
}

/** Pausing skips months. Starting again picks up from the next date, with nothing billed for the gap. */
export async function togglePlan(fd: FormData) {
  await requireAdmin();
  const id = idOf(fd);
  await getDb().transaction(async (tx) => {
    const [r] = await tx.select().from(retainers).where(eq(retainers.id, id)).for("update");
    if (!r) return;
    const nextOn = !r.active && r.nextOn < today() ? nextMonthly(addDays(today(), -1), r.dayOfMonth) : r.nextOn;
    await tx.update(retainers).set({ active: !r.active, nextOn }).where(eq(retainers.id, id));
  });
  refresh();
}

export async function deletePlan(fd: FormData) {
  await requireAdmin();
  await getDb().delete(retainers).where(eq(retainers.id, idOf(fd)));
  refresh();
}

export async function makeDueInvoices() {
  await requireAdmin();
  const made = await runRetainers();
  refresh();
  redirect(`/${STUDIO_PATH}/monthly?made=${made}`);
}
