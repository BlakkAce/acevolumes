import { asc } from "drizzle-orm";
import { CATALOG } from "@/lib/content";
import { CURRENCY_CHOICES } from "@/lib/currency";
import { getDb } from "@/lib/db";
import { clients } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { Blocked, CARD, INPUT, LABEL, PRIMARY } from "../../ui";
import { newProject } from "../actions";

export default async function NewProjectPage({ params, searchParams }: { params: Promise<{ gate: string }>; searchParams: Promise<{ client?: string }> }) {
  const { gate } = await params;
  const { blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;
  const { client } = await searchParams;
  const roster = await getDb().select({ id: clients.id, name: clients.name, company: clients.company }).from(clients).orderBy(asc(clients.name));
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">New project</h1>
      <p className="mt-2 text-[16px]">It starts with the usual tasks and client questions for the service you pick.</p>
      <form action={newProject} className={`${CARD} mt-6 space-y-5 p-5 sm:p-7`}>
        <div>
          <label htmlFor="client_id" className={LABEL}>Client</label>
          <select id="client_id" name="client_id" required defaultValue={client ?? ""} className={INPUT}>
            <option value="" disabled>Choose a client</option>
            {roster.map((c) => <option key={c.id} value={c.id}>{c.name}{c.company && c.company !== c.name ? `, ${c.company}` : ""}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="name" className={LABEL}>Project name</label>
          <input id="name" name="name" required maxLength={160} className={INPUT} />
        </div>
        <div>
          <label htmlFor="service" className={LABEL}>Service</label>
          <select id="service" name="service" className={INPUT}>
            <option value="">Something else</option>
            {CATALOG.map((c) => <option key={c.id}>{c.title}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="budget" className={LABEL}>Price agreed</label>
          <div className="flex gap-2">
            <select name="currency" aria-label="Currency" className={`${INPUT} !w-24`}>{CURRENCY_CHOICES.map((c) => <option key={c}>{c}</option>)}</select>
            <input id="budget" name="budget" inputMode="decimal" className={INPUT} />
          </div>
        </div>
        <button type="submit" className={PRIMARY}>Start project</button>
      </form>
    </div>
  );
}
