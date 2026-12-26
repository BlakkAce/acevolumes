import { CATALOG } from "@/lib/content";
import { CURRENCY_CHOICES } from "@/lib/currency";
import type { deals } from "@/lib/db/schema";
import { INPUT, LABEL } from "../ui";

/** Inputs shared by "New deal" and "Edit deal". */
export function DealFields({ d }: { d?: typeof deals.$inferSelect }) {
  return (
    <>
      <div>
        <label htmlFor="title" className={LABEL}>What is the project?</label>
        <input id="title" name="title" required maxLength={160} defaultValue={d?.title} placeholder="For example, New website for Harris Capital" className={INPUT} />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="service" className={LABEL}>Service</label>
          <input id="service" name="service" list="services" defaultValue={d?.service ?? ""} className={INPUT} />
          <datalist id="services">
            {CATALOG.map((c) => <option key={c.id} value={c.title} />)}
          </datalist>
        </div>
        <div>
          <label htmlFor="value" className={LABEL}>Value</label>
          <div className="flex gap-2">
            <select name="currency" aria-label="Currency" defaultValue={d?.currency ?? "USD"} className={`${INPUT} !w-24`}>
              {CURRENCY_CHOICES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <input id="value" name="value" inputMode="decimal" defaultValue={d?.value ? Number(d.value) : ""} placeholder="5,000" className={INPUT} />
          </div>
        </div>
        <div>
          <label htmlFor="next_step" className={LABEL}>Next step</label>
          <input id="next_step" name="next_step" defaultValue={d?.nextStep ?? ""} placeholder="For example, Send the proposal" className={INPUT} />
        </div>
        <div>
          <label htmlFor="next_follow_up_at" className={LABEL}>Do it by</label>
          <input id="next_follow_up_at" name="next_follow_up_at" type="date" defaultValue={d?.nextFollowUpAt?.toISOString().slice(0, 10)} className={INPUT} />
        </div>
      </div>
      <div>
        <label htmlFor="notes" className={LABEL}>Notes</label>
        <textarea id="notes" name="notes" rows={4} defaultValue={d?.notes ?? ""} className={`${INPUT} h-auto py-3`} />
      </div>
    </>
  );
}
