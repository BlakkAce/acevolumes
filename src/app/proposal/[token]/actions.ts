"use server";

import { revalidatePath } from "next/cache";
import { and, eq, gte, isNull, or } from "drizzle-orm";
import { dbConfigured, getDb } from "@/lib/db";
import { deals, interactions, proposals } from "@/lib/db/schema";
import { isShareToken } from "@/lib/studio/documents";
import { moveDealIn } from "@/lib/studio/move-deal";

export type AnswerState = { error?: string } | null;

/** The client's answer. Only counts for the version they were shown. */
export async function answerProposal(_: AnswerState, fd: FormData): Promise<AnswerState> {
  const token = String(fd.get("token") ?? "");
  const name = String(fd.get("name") ?? "").trim().slice(0, 160);
  const shown = new Date(Number(fd.get("version")) || 0);
  const answer = fd.get("answer") === "accept" ? "accepted" : "declined";
  if (!dbConfigured() || !isShareToken(token)) return { error: "This link does not work." };
  if (name.length < 2) return { error: "Please enter your full name." };
  const done = await getDb().transaction(async (tx) => {
    const now = new Date();
    const [p] = await tx
      .update(proposals)
      .set({ status: answer, decidedAt: now, decidedBy: name })
      .where(
        and(
          eq(proposals.shareToken, token),
          eq(proposals.status, "sent"),
          eq(proposals.sentAt, shown),
          or(isNull(proposals.validUntil), gte(proposals.validUntil, now)),
        ),
      )
      .returning();
    if (!p) return false;
    const accepted = answer === "accepted";
    const [d] = await tx
      .update(deals)
      .set({ nextStep: accepted ? "Send the contract" : "Ask why they declined", nextFollowUpAt: now, updatedAt: now })
      .where(eq(deals.id, p.dealId))
      .returning();
    if (accepted) await moveDealIn(tx, d.id, "negotiation", { onlyForward: true });
    await tx.insert(interactions).values({ clientId: d.clientId, type: "note", summary: `${name} ${answer} the proposal: ${p.title}` });
    return true;
  });
  if (!done) return { error: "This proposal has changed or closed since you opened it. Refresh the page to see the latest." };
  revalidatePath(`/proposal/${token}`);
  revalidatePath("/[gate]", "layout");
  return null;
}
