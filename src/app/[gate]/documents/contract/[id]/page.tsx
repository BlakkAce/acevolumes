import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { CURRENCY_CHOICES } from "@/lib/currency";
import { getDb } from "@/lib/db";
import { clients, contracts, deals } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { DOC_LABEL, DOC_TINT, contractHash } from "@/lib/studio/documents";
import { Blocked, CARD, INPUT, LABEL, PRIMARY, SECONDARY } from "../../../ui";
import { deleteContract, reopenContract, saveContract } from "../../actions";
import { ShareLink } from "../../share-link";

export default async function ContractPage({ params }: { params: Promise<{ gate: string; id: string }> }) {
  const { gate, id } = await params;
  const { member, blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;
  const [row] = await getDb()
    .select({ k: contracts, d: deals, c: clients })
    .from(contracts)
    .innerJoin(deals, eq(deals.id, contracts.dealId))
    .innerJoin(clients, eq(clients.id, deals.clientId))
    .where(eq(contracts.id, Number(id) || 0));
  if (!row) notFound();
  const { k, d, c } = row;
  const admin = member.role === "admin";
  const record: [string, string][] = k.signedAt
    ? [
        ["Signed by", `${k.signedName}, ${k.signedEmail}`],
        ["When", `${k.signedAt.toLocaleString("en-GB", { dateStyle: "long", timeStyle: "long", timeZone: "UTC" })}`],
        ["Shared by", k.sentBy ?? ""],
        ["Internet address", k.signedIp ?? "Unknown"],
        ["Device", k.signedAgent ?? "Unknown"],
        ["Text check", contractHash(k.title, k.body) === k.signedHash ? "The text is exactly as signed" : "WARNING: the text differs from what was signed"],
      ]
    : [];
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <Link href={`/${gate}/documents`} className="text-[15px] font-semibold underline underline-offset-4">Proposals and contracts</Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">{k.title}</h1>
      <p className="mt-2 text-[16px]">
        For <Link href={`/${gate}/deals/${d.id}`} className="font-semibold underline underline-offset-4">{c.company || c.name}</Link>,{" "}
        <strong style={{ color: DOC_TINT[k.status] }}>{DOC_LABEL[k.status]}</strong>
      </p>
      {k.status === "draft" ? (
        <>
          <p className="mt-5 rounded-xl bg-[#f3e4c4] px-4 py-3 text-[15px]">
            This text is a starting draft, not legal advice. Have a lawyer check it before you rely on it.
          </p>
          <form action={saveContract} className={`${CARD} mt-4 space-y-5 p-5 sm:p-7`}>
            <input type="hidden" name="id" value={k.id} />
            <div>
              <label htmlFor="title" className={LABEL}>Title</label>
              <input id="title" name="title" required maxLength={200} defaultValue={k.title} className={INPUT} />
            </div>
            <div>
              <label htmlFor="body" className={LABEL}>Agreement</label>
              <textarea id="body" name="body" required minLength={50} rows={24} defaultValue={k.body} className={`${INPUT} h-auto py-3 leading-relaxed`} />
            </div>
            <fieldset>
              <legend className="mb-3 text-[15px]">When it is signed, a draft deposit invoice is made from these. Keep them the same as the text above.</legend>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="total" className={LABEL}>Total</label>
                  <input id="total" name="total" inputMode="decimal" defaultValue={Number(k.total)} className={INPUT} />
                </div>
                <div>
                  <label htmlFor="currency" className={LABEL}>Currency</label>
                  <select id="currency" name="currency" defaultValue={k.currency} className={INPUT}>
                    {CURRENCY_CHOICES.map((x) => <option key={x}>{x}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="deposit_pct" className={LABEL}>Deposit %</label>
                  <input id="deposit_pct" name="deposit_pct" type="number" min={0} max={100} defaultValue={k.depositPct} className={INPUT} />
                </div>
              </div>
            </fieldset>
            <div className="flex flex-wrap items-center gap-2">
              {admin && <button type="submit" name="then" value="share" className={PRIMARY}>Save and get signing link</button>}
              <button type="submit" name="then" value="save" className={admin ? SECONDARY : PRIMARY}>Save draft</button>
              {!admin && <p className="text-[15px]">An admin shares it for signing.</p>}
            </div>
          </form>
          <form action={deleteContract} className="mt-4">
            <input type="hidden" name="id" value={k.id} />
            <button type="submit" className="h-11 cursor-pointer text-[15px] font-semibold text-[#b3321d]">Delete draft</button>
          </form>
        </>
      ) : (
        <div className={`${CARD} mt-6 space-y-6 p-5 sm:p-7`}>
          {record.length > 0 && (
            <dl className="space-y-3 text-[15px]">
              {record.map(([a, b]) => (
                <div key={a} className="grid gap-x-4 sm:grid-cols-[9rem_1fr]">
                  <dt className="font-semibold">{a}</dt>
                  <dd className="break-words">{b}</dd>
                </div>
              ))}
            </dl>
          )}
          <ShareLink path={`/contract/${k.shareToken}`} email={c.email} subject={k.title} />
          {k.status === "sent" && admin && (
            <form action={reopenContract} className="border-t hairline pt-5">
              <input type="hidden" name="id" value={k.id} />
              <button type="submit" className={SECONDARY}>Close link and edit</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
