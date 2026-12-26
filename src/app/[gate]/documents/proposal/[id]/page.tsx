import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { CURRENCY_CHOICES, money } from "@/lib/currency";
import { getDb } from "@/lib/db";
import { clients, deals, proposals } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { DOC_LABEL, DOC_TINT, itemsTotal } from "@/lib/studio/documents";
import { Blocked, CARD, INPUT, LABEL, PRIMARY, SECONDARY } from "../../../ui";
import { deleteProposal, newContract, reopenProposal, saveProposal } from "../../actions";
import { ItemsEditor } from "../../items-editor";
import { ShareLink } from "../../share-link";

const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export default async function ProposalPage({ params }: { params: Promise<{ gate: string; id: string }> }) {
  const { gate, id } = await params;
  const { blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;
  const [row] = await getDb()
    .select({ p: proposals, d: deals, c: clients })
    .from(proposals)
    .innerJoin(deals, eq(deals.id, proposals.dealId))
    .innerJoin(clients, eq(clients.id, deals.clientId))
    .where(eq(proposals.id, Number(id) || 0));
  if (!row) notFound();
  const { p, d, c } = row;
  const draft = p.status === "draft";
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <Link href={`/${gate}/documents`} className="text-[15px] font-semibold underline underline-offset-4">Proposals and contracts</Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">{p.title}</h1>
      <p className="mt-2 text-[16px]">
        For <Link href={`/${gate}/deals/${d.id}`} className="font-semibold underline underline-offset-4">{c.company || c.name}</Link>,{" "}
        <strong style={{ color: DOC_TINT[p.status] }}>{DOC_LABEL[p.status]}</strong>
        {p.decidedAt && ` by ${p.decidedBy} on ${day(p.decidedAt)}`}
      </p>
      {draft ? (
        <>
          <form action={saveProposal} className={`${CARD} mt-6 space-y-6 p-5 sm:p-7`}>
            <input type="hidden" name="id" value={p.id} />
            <div>
              <label htmlFor="title" className={LABEL}>Title</label>
              <input id="title" name="title" required maxLength={200} defaultValue={p.title} className={INPUT} />
            </div>
            <div>
              <label htmlFor="intro" className={LABEL}>Opening message</label>
              <textarea id="intro" name="intro" rows={5} defaultValue={p.intro ?? ""} placeholder="What they told you, and what this will change for them" className={`${INPUT} h-auto py-3`} />
            </div>
            <ItemsEditor items={p.items} currency={p.currency} currencies={CURRENCY_CHOICES} deposit={p.depositPct} />
            <div>
              <label htmlFor="terms" className={LABEL}>Terms</label>
              <textarea id="terms" name="terms" rows={4} defaultValue={p.terms ?? ""} className={`${INPUT} h-auto py-3`} />
            </div>
            <div className="sm:max-w-56">
              <label htmlFor="valid_until" className={LABEL}>Open until</label>
              <input id="valid_until" name="valid_until" type="date" defaultValue={p.validUntil?.toISOString().slice(0, 10)} className={INPUT} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" name="then" value="share" className={PRIMARY}>Save and get client link</button>
              <button type="submit" name="then" value="save" className={SECONDARY}>Save draft</button>
            </div>
          </form>
          <form action={deleteProposal} className="mt-4">
            <input type="hidden" name="id" value={p.id} />
            <button type="submit" className="h-11 cursor-pointer text-[15px] font-semibold text-[#b3321d]">Delete draft</button>
          </form>
        </>
      ) : (
        <div className={`${CARD} mt-6 space-y-6 p-5 sm:p-7`}>
          <p className="text-[17px]">
            Total <strong>{money(itemsTotal(p.items), p.currency)}</strong>.{" "}
            {p.viewedAt ? `The client opened it on ${day(p.viewedAt)}.` : "The client has not opened it yet."}
          </p>
          <ShareLink path={`/proposal/${p.shareToken}`} email={c.email} subject={`Proposal: ${p.title}`} />
          <div className="flex flex-wrap gap-2 border-t hairline pt-5">
            <form action={newContract}>
              <input type="hidden" name="proposal_id" value={p.id} />
              <button type="submit" className={p.status === "accepted" ? PRIMARY : SECONDARY}>Write the contract</button>
            </form>
            {p.status !== "accepted" && (
              <form action={reopenProposal}>
                <input type="hidden" name="id" value={p.id} />
                <button type="submit" className={SECONDARY}>Close link and edit</button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
