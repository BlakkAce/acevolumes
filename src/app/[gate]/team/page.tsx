import { asc, desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { teamMembers } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { Blocked, CARD, SECONDARY } from "../ui";
import { updateMember } from "./actions";
import { AddMemberForm, NewLinkForm } from "./link-forms";

export default async function TeamPage({ params }: { params: Promise<{ gate: string }> }) {
  const { gate } = await params;
  const { member: me, blocked } = await studioAccess(gate, "admin");
  if (blocked) return <Blocked state={blocked} />;
  const team = await getDb().select().from(teamMembers).orderBy(desc(teamMembers.active), asc(teamMembers.id));

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Team</h1>
      <ul className="mt-6 space-y-3">
        {team.map((m) => {
          const admin = m.role === "admin";
          const state = !m.active
            ? "Access switched off"
            : !m.passwordHash
              ? "Invited, has not joined yet"
              : m.lastLoginAt
                ? `Last signed in ${m.lastLoginAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
                : "Active";
          return (
            <li key={m.id} className={`${CARD} p-5`}>
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1">
                <div className="min-w-0">
                  <p className="text-[17px] font-semibold">{m.name}{m.id === me.id && " (you)"}</p>
                  <p className="break-all text-[15px]">{m.email}</p>
                </div>
                <div className="sm:text-right">
                  <p className="text-[15px] font-semibold">{admin ? "Admin" : "Team member"}</p>
                  <p className="text-[14px] text-[var(--fg-muted)]">{state}</p>
                </div>
              </div>
              {m.id !== me.id && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {m.active && (
                    <>
                      <form action={updateMember}>
                        <input type="hidden" name="id" value={m.id} />
                        <input type="hidden" name="do" value="role" />
                        <input type="hidden" name="role" value={admin ? "member" : "admin"} />
                        <button type="submit" className={SECONDARY}>{admin ? "Make team member" : "Make admin"}</button>
                      </form>
                      <NewLinkForm id={m.id} label={m.passwordHash ? "New password link" : "New invite link"} />
                    </>
                  )}
                  <form action={updateMember}>
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="do" value={m.active ? "off" : "on"} />
                    <button type="submit" className={`${SECONDARY} ${m.active ? "text-[#b3321d]" : ""}`}>
                      {m.active ? "Switch off access" : "Switch access back on"}
                    </button>
                  </form>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <section className={`${CARD} mt-8 p-5 sm:p-7`}>
        <h2 className="mb-5 text-xl font-semibold">Add someone</h2>
        <AddMemberForm />
      </section>
    </div>
  );
}
