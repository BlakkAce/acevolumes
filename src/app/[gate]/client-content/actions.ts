"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { contentItems, portals } from "@/lib/db/schema";
import { newShareToken } from "@/lib/studio/documents";
import { dateOf, idOf, linkOf, text } from "@/lib/studio/form";
import { requireSession } from "@/lib/studio/session";

function refresh() {
  revalidatePath("/[gate]", "layout");
  revalidatePath("/portal/[token]", "page");
}

export async function saveItem(fd: FormData) {
  await requireSession();
  const id = idOf(fd);
  const goesOutOn = dateOf(fd, "goes_out_on");
  const caption = text(fd, "caption", 5000);
  if (!goesOutOn || !caption) return;
  const values = { goesOutOn, caption, channel: text(fd, "channel", 40) || "Post", link: linkOf(fd, "link") };
  const db = getDb();
  if (id) {
    // Changed words need a fresh yes from the client.
    await db.update(contentItems).set({ ...values, status: "draft" }).where(and(eq(contentItems.id, id), ne(contentItems.status, "posted")));
  } else {
    const clientId = idOf(fd, "client_id");
    if (!clientId) return;
    await db.insert(contentItems).values({ ...values, clientId });
  }
  refresh();
}

export async function setItem(fd: FormData) {
  await requireSession();
  const id = idOf(fd);
  const what = text(fd, "do", 10);
  const db = getDb();
  if (what === "ask") {
    const [row] = await db.update(contentItems).set({ status: "waiting", feedback: null }).where(eq(contentItems.id, id)).returning();
    if (row) await db.insert(portals).values({ clientId: row.clientId, token: newShareToken() }).onConflictDoNothing();
  } else if (what === "posted") {
    await db.update(contentItems).set({ status: "posted" }).where(and(eq(contentItems.id, id), eq(contentItems.status, "approved")));
  } else if (what === "delete") {
    await db.delete(contentItems).where(eq(contentItems.id, id));
  }
  refresh();
}
