"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { messages, portals } from "@/lib/db/schema";
import { newShareToken } from "@/lib/studio/documents";
import { idOf, text } from "@/lib/studio/form";
import { requireSession } from "@/lib/studio/session";

const waiting = (clientId: number) => and(eq(messages.clientId, clientId), eq(messages.fromClient, true), isNull(messages.answeredAt));

export async function reply(fd: FormData) {
  const me = await requireSession();
  const clientId = idOf(fd, "client_id");
  const body = text(fd, "body", 5000);
  if (!clientId || !body) return;
  await getDb().transaction(async (tx) => {
    await tx.insert(portals).values({ clientId, token: newShareToken() }).onConflictDoNothing();
    await tx.insert(messages).values({ clientId, fromClient: false, author: me.name, body });
    await tx.update(messages).set({ answeredAt: new Date() }).where(waiting(clientId));
  });
  revalidatePath("/[gate]", "layout");
  revalidatePath("/portal/[token]", "page");
}

export async function markAnswered(fd: FormData) {
  await requireSession();
  await getDb().update(messages).set({ answeredAt: new Date() }).where(waiting(idOf(fd, "client_id")));
  revalidatePath("/[gate]", "layout");
}
