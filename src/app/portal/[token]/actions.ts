"use server";

import { revalidatePath } from "next/cache";
import { and, eq, exists } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { contentItems, files, interactions, messages, onboardingItems, projects } from "@/lib/db/schema";
import { tooManyAttempts } from "@/lib/studio/accounts";
import { idOf, text } from "@/lib/studio/form";
import { portalClient } from "@/lib/studio/portal";

export type PortalState = { error?: string; done?: string } | null;

/** Every portal action starts here: the link decides which client's records can be touched. */
async function enter(fd: FormData) {
  const token = text(fd, "token", 100);
  const client = await portalClient(token);
  if (!client) return { error: "This link has closed. Ask us for a new one." } as const;
  if (await tooManyAttempts({ [`portal:${client.id}`]: 60 })) return { error: "Too many changes at once. Wait ten minutes." } as const;
  return { client, token } as const;
}

function refresh(token: string) {
  revalidatePath(`/portal/${token}`);
  revalidatePath("/[gate]", "layout");
}

export async function sendMessage(_: PortalState, fd: FormData): Promise<PortalState> {
  const at = await enter(fd);
  if (at.error !== undefined) return { error: at.error };
  const body = text(fd, "body", 5000);
  if (!body) return { error: "Write a message first." };
  await getDb().insert(messages).values({ clientId: at.client.id, fromClient: true, author: text(fd, "author", 120) || at.client.name, body });
  refresh(at.token);
  return { done: "Sent. We reply here." };
}

export async function saveAnswers(_: PortalState, fd: FormData): Promise<PortalState> {
  const at = await enter(fd);
  if (at.error !== undefined) return { error: at.error };
  const db = getDb();
  const answers = [...fd.keys()].filter((k) => /^q\d{1,9}$/.test(k)).slice(0, 60);
  await db.transaction(async (tx) => {
    for (const k of answers) {
      const answer = text(fd, k, 5000) || null;
      await tx
        .update(onboardingItems)
        .set({ answer, answeredAt: answer ? new Date() : null })
        .where(
          and(
            eq(onboardingItems.id, Number(k.slice(1))),
            exists(tx.select({ id: projects.id }).from(projects).where(and(eq(projects.id, onboardingItems.projectId), eq(projects.clientId, at.client.id)))),
          ),
        );
    }
    await tx.insert(interactions).values({ clientId: at.client.id, type: "note", summary: "Client updated their project answers" });
  });
  refresh(at.token);
  return { done: "Saved. You can come back and change these." };
}

export async function decide(_: PortalState, fd: FormData): Promise<PortalState> {
  const at = await enter(fd);
  if (at.error !== undefined) return { error: at.error };
  const answer = fd.get("answer") === "approve" ? "approved" : "changes";
  const feedback = text(fd, "feedback", 3000) || null;
  if (answer === "changes" && !feedback) return { error: "Tell us what to change." };
  const db = getDb();
  const id = idOf(fd);
  const [row] =
    fd.get("kind") === "content"
      ? await db
          .update(contentItems)
          .set({ status: answer, feedback })
          .where(and(eq(contentItems.id, id), eq(contentItems.clientId, at.client.id), eq(contentItems.status, "waiting")))
          .returning({ name: contentItems.channel })
      : await db
          .update(files)
          .set({ approval: answer, feedback, decidedAt: new Date() })
          .where(and(eq(files.id, id), eq(files.clientId, at.client.id), eq(files.approval, "waiting"), eq(files.shared, true)))
          .returning({ name: files.name });
  if (!row) return { error: "This was already answered or has changed. Refresh the page." };
  await db.insert(interactions).values({
    clientId: at.client.id,
    type: "note",
    summary: `Client ${answer === "approved" ? "approved" : "asked for changes to"} ${row.name}${feedback ? `\n${feedback}` : ""}`,
  });
  refresh(at.token);
  return { done: "Thank you, we have your answer." };
}
