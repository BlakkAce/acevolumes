import { and, eq, inArray } from "drizzle-orm";
import type { getDb } from "@/lib/db";
import { clients, deals, interactions, outreachSteps } from "@/lib/db/schema";
import { projectFromDeal } from "./projects";
import { STAGES, STAGE_LABEL, type Stage } from "./deals";

export type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

/** Moves a deal, logs it on the client's timeline and keeps the client's status in step. */
export async function moveDealIn(
  tx: Tx,
  dealId: number,
  stage: Stage,
  opts: { lostReason?: string; onlyForward?: boolean } = {},
): Promise<void> {
  const [deal] = await tx.select().from(deals).where(eq(deals.id, dealId)).for("update");
  if (!deal || deal.stage === stage) return;
  // Automatic moves never drag a deal back or reopen one that is closed.
  if (opts.onlyForward && STAGES.indexOf(deal.stage as Stage) > STAGES.indexOf(stage)) return;
  const now = new Date();
  const closed = stage === "won" || stage === "lost";
  await tx
    .update(deals)
    .set({
      stage,
      stageChangedAt: now,
      updatedAt: now,
      closedAt: closed ? now : null,
      lostReason: stage === "lost" ? opts.lostReason?.trim().slice(0, 300) || null : null,
      ...(closed ? { nextFollowUpAt: null, nextStep: null } : {}),
    })
    .where(eq(deals.id, dealId));
  await tx.insert(interactions).values({
    clientId: deal.clientId,
    type: "note",
    summary: `${deal.title}: moved to ${STAGE_LABEL[stage]}`,
  });
  if (closed) {
    await tx
      .update(outreachSteps)
      .set({ status: "stopped" })
      .where(and(eq(outreachSteps.dealId, dealId), eq(outreachSteps.status, "waiting")));
  }
  if (stage === "won") await projectFromDeal(tx, dealId);
  const next = stage === "won" ? "active" : stage === "proposal" ? "proposal" : null;
  if (!next) return;
  await tx
    .update(clients)
    .set({ status: next, updatedAt: now })
    .where(
      and(
        eq(clients.id, deal.clientId),
        inArray(clients.status, next === "active" ? ["lead", "proposal", "delivered", "archived"] : ["lead"]),
      ),
    );
}
