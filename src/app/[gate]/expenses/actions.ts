"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { expenses } from "@/lib/db/schema";
import { amountOf, currencyOf, dateOf, idOf, text, today } from "@/lib/studio/form";
import { requireAdmin } from "@/lib/studio/session";

export async function addExpense(fd: FormData) {
  await requireAdmin();
  const what = text(fd, "what", 200);
  const amount = amountOf(fd);
  if (!what || !amount) return;
  await getDb().insert(expenses).values({
    what,
    amount: amount.toFixed(2),
    currency: currencyOf(fd),
    category: text(fd, "category", 40) || "Other",
    projectId: idOf(fd, "project_id") || null,
    spentOn: dateOf(fd, "spent_on") ?? today(),
  });
  revalidatePath("/[gate]", "layout");
}

export async function deleteExpense(fd: FormData) {
  await requireAdmin();
  await getDb().delete(expenses).where(eq(expenses.id, idOf(fd)));
  revalidatePath("/[gate]", "layout");
}
