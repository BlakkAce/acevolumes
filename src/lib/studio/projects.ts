import { eq } from "drizzle-orm";
import { CATALOG } from "@/lib/content";
import { deals, onboardingItems, portals, projects, tasks } from "@/lib/db/schema";
import { newShareToken } from "./documents";
import { addDays, today } from "./form";
import type { Tx } from "./move-deal";
import { questionsFor, stepsFor } from "./templates";

export const PROJECT_STATUS = { active: "Active", paused: "Paused", done: "Finished" } as const;

type NewProject = {
  clientId: number;
  dealId?: number | null;
  name: string;
  service?: string | null;
  budget?: string | null;
  currency?: string;
};

/** Creates a project with its usual tasks, the client's questions and their portal. */
export async function createProject(tx: Tx, p: NewProject): Promise<number | null> {
  const serviceId = CATALOG.find((c) => c.title.toLowerCase() === p.service?.trim().toLowerCase())?.id;
  const steps = stepsFor(serviceId);
  const start = today();
  const [row] = await tx
    .insert(projects)
    .values({ ...p, dueOn: addDays(start, Math.max(...steps.map((s) => s[1]))) })
    .onConflictDoNothing() // the deal already has its project
    .returning({ id: projects.id });
  if (!row) return null;
  await tx.insert(tasks).values(
    steps.map(([title, day, milestone]) => ({ projectId: row.id, title, dueOn: addDays(start, day), milestone: Boolean(milestone) })),
  );
  await tx.insert(onboardingItems).values(questionsFor(serviceId).map((question) => ({ projectId: row.id, question })));
  await tx.insert(portals).values({ clientId: p.clientId, token: newShareToken() }).onConflictDoNothing();
  return row.id;
}

export async function projectFromDeal(tx: Tx, dealId: number): Promise<number | null> {
  const [d] = await tx.select().from(deals).where(eq(deals.id, dealId));
  if (!d) return null;
  return createProject(tx, { clientId: d.clientId, dealId: d.id, name: d.title, service: d.service, budget: d.value, currency: d.currency });
}
