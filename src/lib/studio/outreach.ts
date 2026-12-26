import { and, asc, eq } from "drizzle-orm";
import { deals, outreachSteps } from "@/lib/db/schema";
import { addDays, today } from "./form";
import type { Tx } from "./move-deal";

/** Four short emails over two weeks. Wording is a starting point to edit before sending. */
function emails(who: string, findings?: string[]) {
  const seen = findings?.length
    ? `I looked at your website and noticed a few things that may be costing you customers:\n${findings.slice(0, 3).map((f) => `- ${f}`).join("\n")}`
    : "I looked at your business online and saw a few things that could bring you more customers.";
  return [
    { day: 0, subject: `A quick idea for ${who}`, body: `Hello,\n\n${seen}\n\nWe are AceVolumes. We build and fix websites and the systems behind them. Would a short call this week be useful?` },
    { day: 3, subject: `Re: A quick idea for ${who}`, body: "Hello,\n\nFollowing up on my last note. I can show you exactly what I would change first, at no cost. Shall I send it over?" },
    { day: 7, subject: `One thing to fix first at ${who}`, body: "Hello,\n\nIf you only fix one thing this month, I would start with how quickly a new visitor can see what you do and contact you. Happy to explain how. Is that worth ten minutes?" },
    { day: 14, subject: "Should I close this?", body: "Hello,\n\nI have not heard back, so I will stop here. If the timing changes, just reply to this email and we will pick it up." },
  ];
}

export async function startOutreach(tx: Tx, dealId: number, who: string, findings?: string[]): Promise<void> {
  if (await tx.$count(outreachSteps, eq(outreachSteps.dealId, dealId))) return;
  const start = today();
  await tx.insert(outreachSteps).values(
    emails(who, findings).map(({ day, ...e }) => ({ dealId, ...e, dueOn: addDays(start, day) })),
  );
  await planNextStep(tx, dealId);
}

/** Keeps the deal's to-do in step with its next unsent email. */
export async function planNextStep(tx: Tx, dealId: number): Promise<void> {
  const [next] = await tx
    .select()
    .from(outreachSteps)
    .where(and(eq(outreachSteps.dealId, dealId), eq(outreachSteps.status, "waiting")))
    .orderBy(asc(outreachSteps.dueOn), asc(outreachSteps.id))
    .limit(1);
  await tx
    .update(deals)
    .set({
      nextStep: next ? `Send: ${next.subject}` : "Decide what to do next",
      nextFollowUpAt: new Date(`${next?.dueOn ?? addDays(today(), 7)}T12:00:00Z`),
      updatedAt: new Date(),
    })
    .where(eq(deals.id, dealId));
}
