import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { clients, projects, tasks } from "@/lib/db/schema";
import { studioAccess } from "@/lib/studio/access";
import { niceDay, today } from "@/lib/studio/form";
import { PROJECT_STATUS } from "@/lib/studio/projects";
import { Blocked, CARD, PRIMARY } from "../ui";

const ORDER = ["active", "paused", "done"] as const;

export default async function ProjectsPage({ params }: { params: Promise<{ gate: string }> }) {
  const { gate } = await params;
  const { blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;
  const rows = await getDb()
    .select({
      p: projects,
      client: sql<string>`coalesce(${clients.company}, ${clients.name})`,
      total: sql<number>`count(${tasks.id})::int`,
      done: sql<number>`(count(*) filter (where ${tasks.status} = 'done'))::int`,
      late: sql<number>`(count(*) filter (where ${tasks.status} <> 'done' and ${tasks.dueOn} < current_date))::int`,
    })
    .from(projects)
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .leftJoin(tasks, eq(tasks.projectId, projects.id))
    .groupBy(projects.id, clients.id)
    .orderBy(sql`${projects.dueOn} nulls last`, desc(projects.id));
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 lg:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Projects</h1>
        <Link href={`/${gate}/projects/new`} className={PRIMARY}>New project</Link>
      </div>
      {rows.length === 0 && <p className="mt-6 text-[16px]">No projects yet. Winning a deal starts one by itself.</p>}
      {ORDER.map((s) => {
        const list = rows.filter((r) => r.p.status === s);
        if (!list.length) return null;
        return (
          <section key={s} className="mt-8">
            <h2 className="text-xl font-semibold">{PROJECT_STATUS[s]}</h2>
            <ul className="mt-3 grid gap-3 md:grid-cols-2">
              {list.map(({ p, client, total, done, late }) => (
                <li key={p.id}>
                  <Link href={`/${gate}/projects/${p.id}`} className={`${CARD} block h-full p-5 hover:border-[var(--fg)]`}>
                    <p className="text-[17px] font-semibold">{p.name}</p>
                    <p className="text-[15px] text-[var(--fg-muted)]">{client}</p>
                    <progress value={done} max={total || 1} aria-label={`${done} of ${total} tasks done`} className="studio-progress mt-4" />
                    <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-[14px]">
                      <span>{done} of {total} tasks done{late > 0 && s === "active" && <strong className="text-[#b3321d]">, {late} late</strong>}</span>
                      {p.dueOn && s !== "done" && <span className={p.dueOn < today() ? "font-semibold text-[#b3321d]" : ""}>Due {niceDay(p.dueOn)}</span>}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
