import type { clients, outreachSteps } from "@/lib/db/schema";
import { niceDay, today } from "@/lib/studio/form";
import { CARD, INPUT, PRIMARY, SECONDARY } from "../styles";
import { markSent, planOutreach, saveStep, theyReplied } from "./outreach-actions";

const LABEL = { waiting: "", sent: "Sent", stopped: "Not needed" } as Record<string, string>;

/** Follow-up emails for a deal. Each opens in your own mail app; you confirm once it is sent. */
export function Outreach({ dealId, open, client, steps }: { dealId: number; open: boolean; client: typeof clients.$inferSelect; steps: (typeof outreachSteps.$inferSelect)[] }) {
  if (!steps.length && !open) return null;
  const phone = client.phone?.replace(/\D/g, "").replace(/^00/, "");
  const next = steps.find((s) => s.status === "waiting")?.id;
  return (
    <section className={`${CARD} p-5 sm:p-7`}>
      <h2 className="text-xl font-semibold">Follow-up emails</h2>
      {!steps.length ? (
        <form action={planOutreach} className="mt-3">
          <p className="text-[15px]">Four short emails over two weeks, written for you to check and send.</p>
          <input type="hidden" name="deal_id" value={dealId} />
          <button className={`${SECONDARY} mt-3`}>Plan emails</button>
        </form>
      ) : (
        <>
          {!client.email && next && <p className="mt-3 rounded-lg bg-[#f3e4c4] p-3 text-[15px]">There is no email address for this client yet. Add one on their page, or use WhatsApp.</p>}
          <ol className="mt-3 divide-y divide-[var(--hairline)]">
            {steps.map((s) => (
              <li key={s.id} className="py-3">
                <details open={s.id === next}>
                  <summary className="flex min-h-9 cursor-pointer items-center justify-between gap-4 text-[15px]">
                    <strong>{s.subject}</strong>
                    <span className={`shrink-0 text-[14px] ${s.status === "waiting" && s.dueOn < today() ? "font-semibold text-[#b3321d]" : ""}`}>{LABEL[s.status] || niceDay(s.dueOn)}</span>
                  </summary>
                  {s.status !== "waiting" ? <p className="mt-2 whitespace-pre-line text-[15px]">{s.body}</p> : (
                    <>
                      <form key={`${s.subject}${s.body}${s.dueOn}`} action={saveStep} className="mt-3 grid gap-3 sm:grid-cols-[1fr_11rem]">
                        <input type="hidden" name="id" value={s.id} />
                        <input name="subject" aria-label="Subject" required defaultValue={s.subject} className={INPUT} />
                        <input name="due_on" type="date" aria-label="Send on" required defaultValue={s.dueOn} className={INPUT} />
                        <textarea name="body" aria-label="Message" required rows={8} defaultValue={s.body} className={`${INPUT} !h-auto py-3 sm:col-span-2`} />
                        <button className={`${SECONDARY} justify-self-start`}>Save changes</button>
                      </form>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {client.email && <a href={`mailto:${client.email}?subject=${encodeURIComponent(s.subject)}&body=${encodeURIComponent(s.body)}`} className={PRIMARY}>Open in email</a>}
                        {phone && phone.length > 9 && !phone.startsWith("0") && <a href={`https://wa.me/${phone}?text=${encodeURIComponent(s.body)}`} target="_blank" rel="noopener noreferrer" className={SECONDARY}>Open in WhatsApp</a>}
                        <form action={markSent}><input type="hidden" name="id" value={s.id} /><button className={SECONDARY}>I sent it</button></form>
                      </div>
                    </>
                  )}
                </details>
              </li>
            ))}
          </ol>
          {next && <form action={theyReplied} className="mt-3"><input type="hidden" name="deal_id" value={dealId} /><button className={PRIMARY}>They replied</button></form>}
        </>
      )}
    </section>
  );
}
