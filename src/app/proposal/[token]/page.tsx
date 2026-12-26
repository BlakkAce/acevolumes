import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { ClientDocument } from "@/components/client-document";
import { money } from "@/lib/currency";
import { dbConfigured, getDb } from "@/lib/db";
import { clients, deals, proposals } from "@/lib/db/schema";
import { depositOf, isShareToken, itemsTotal } from "@/lib/studio/documents";
import { currentMember } from "@/lib/studio/session";
import { AnswerForm } from "./answer-form";

export const metadata: Metadata = {
  title: { absolute: "Proposal from AceVolumes" },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default async function PublicProposal({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  if (!dbConfigured() || !isShareToken(token)) notFound();
  const db = getDb();
  const [row] = await db
    .select({ p: proposals, name: clients.name, company: clients.company })
    .from(proposals)
    .innerJoin(deals, eq(deals.id, proposals.dealId))
    .innerJoin(clients, eq(clients.id, deals.clientId))
    .where(eq(proposals.shareToken, token));
  if (!row || row.p.status === "draft") notFound();
  const { p } = row;
  if (p.status === "sent" && !p.viewedAt && !(await currentMember())) {
    await db.update(proposals).set({ viewedAt: new Date() }).where(and(eq(proposals.id, p.id), isNull(proposals.viewedAt)));
  }
  const total = itemsTotal(p.items);
  const deposit = depositOf(total, p.depositPct);
  const expired = p.status === "sent" && !!p.validUntil && p.validUntil < new Date();
  return (
    <ClientDocument>
      <p className="mt-10 text-[16px]">Proposal for {row.company || row.name}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-5xl">{p.title}</h1>
      {p.intro && <p className="mt-6 whitespace-pre-line text-[17px] leading-relaxed">{p.intro}</p>}
      <h2 className="mt-10 text-xl font-semibold">What is included</h2>
      <ul className="mt-3">
        {p.items.map((i, n) => (
          <li key={n} className="flex items-start justify-between gap-6 border-t hairline py-4 text-[16px]">
            <span>
              <span className="font-semibold">{i.title}</span>
              {i.detail && <span className="mt-1 block whitespace-pre-line text-[var(--fg-muted)]">{i.detail}</span>}
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{money(i.price, p.currency)}</span>
          </li>
        ))}
        <li className="flex justify-between gap-6 border-t-2 border-[var(--fg)] py-4 text-xl font-semibold">
          <span>Total</span>
          <span className="tabular-nums">{money(total, p.currency)}</span>
        </li>
      </ul>
      {deposit > 0 && <p className="text-[16px]">Deposit to start: <strong>{money(deposit, p.currency)}</strong> ({p.depositPct}%)</p>}
      {p.terms && (
        <>
          <h2 className="mt-10 text-xl font-semibold">Terms</h2>
          <p className="mt-3 whitespace-pre-line text-[16px] leading-relaxed">{p.terms}</p>
        </>
      )}
      {p.status !== "sent" ? (
        <p role="status" className="mt-10 rounded-xl bg-[var(--bg-2)] p-5 text-[17px] font-semibold">
          {p.status === "accepted" ? "Accepted" : "Declined"} by {p.decidedBy} on {p.decidedAt && day(p.decidedAt)}.
          {p.status === "accepted" && " We will send the agreement next."}
        </p>
      ) : expired ? (
        <p className="mt-10 rounded-xl bg-[var(--bg-2)] p-5 text-[17px] font-semibold">This proposal closed on {day(p.validUntil!)}. Get in touch and we will refresh it.</p>
      ) : (
        <>
          {p.validUntil && <p className="mt-8 text-[16px]">Open until {day(p.validUntil)}.</p>}
          <AnswerForm token={token} version={p.sentAt!.getTime()} />
        </>
      )}
    </ClientDocument>
  );
}
