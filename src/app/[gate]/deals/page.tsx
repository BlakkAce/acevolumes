import Link from "next/link";
import { desc, eq, gte, inArray, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { clients, deals } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { OPEN_STAGES, dealTotals, isStage } from "@/lib/studio/deals";
import { startOfDay } from "@/lib/studio/invoices";
import { Blocked, PRIMARY } from "../ui";
import { Board } from "./board";

const CLOSED_FOR_DAYS = 90;

export default async function DealsPage({ params }: { params: Promise<{ gate: string }> }) {
  const { gate } = await params;
  const { blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;

  const now = new Date();
  const rows = await getDb()
    .select({ deal: deals, name: clients.name, company: clients.company })
    .from(deals)
    .innerJoin(clients, eq(clients.id, deals.clientId))
    .where(
      or(
        inArray(deals.stage, OPEN_STAGES),
        gte(deals.closedAt, new Date(now.getTime() - CLOSED_FOR_DAYS * 864e5)),
      ),
    )
    .orderBy(desc(deals.stageChangedAt));
  const open = rows.filter((r) => r.deal.stage !== "won" && r.deal.stage !== "lost");
  const total = dealTotals(open.map((r) => r.deal));

  return (
    <div className="px-4 py-8 lg:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Deals</h1>
          <p className="mt-2 text-[15px] text-[var(--fg-muted)]">
            {open.length} open{total && `, worth ${total}`}. Won and lost deals stay here for {CLOSED_FOR_DAYS} days.
          </p>
        </div>
        <Link href={`/${gate}/deals/new`} className={PRIMARY}>New deal</Link>
      </div>
      <Board
        base={`/${gate}`}
        deals={rows.map(({ deal: d, name, company }) => ({
          id: d.id,
          title: d.title,
          client: company || name,
          stage: isStage(d.stage) ? d.stage : "new",
          value: d.value,
          currency: d.currency,
          nextStep: d.nextStep,
          due: d.nextFollowUpAt?.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) ?? null,
          late: !!d.nextFollowUpAt && d.nextFollowUpAt.getTime() < startOfDay(now),
        }))}
      />
    </div>
  );
}
