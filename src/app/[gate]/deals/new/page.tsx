import { asc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { clients } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { Blocked, CARD, INPUT, LABEL, PRIMARY } from "../../ui";
import { createDeal } from "../actions";
import { DealFields } from "../deal-fields";

export default async function NewDealPage({
  params,
  searchParams,
}: {
  params: Promise<{ gate: string }>;
  searchParams: Promise<{ client?: string }>;
}) {
  const { gate } = await params;
  const { blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;
  const { client } = await searchParams;
  const roster = await getDb()
    .select({ id: clients.id, name: clients.name, company: clients.company })
    .from(clients)
    .orderBy(asc(clients.name));

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">New deal</h1>
      <form action={createDeal} className={`${CARD} mt-6 space-y-5 p-5 sm:p-7`}>
        <div>
          <label htmlFor="client_id" className={LABEL}>Client</label>
          <select id="client_id" name="client_id" defaultValue={client ?? ""} className={INPUT}>
            <option value="">Someone new</option>
            {roster.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}{c.company && c.company !== c.name ? `, ${c.company}` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="new_client" className={LABEL}>New client&apos;s name</label>
            <input id="new_client" name="new_client" placeholder="Only if they are not in the list" className={INPUT} />
          </div>
          <div>
            <label htmlFor="new_email" className={LABEL}>New client&apos;s email</label>
            <input id="new_email" name="new_email" type="email" className={INPUT} />
          </div>
        </div>
        <DealFields />
        <button type="submit" className={PRIMARY}>Create deal</button>
      </form>
    </div>
  );
}
