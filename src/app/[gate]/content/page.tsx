import { revalidatePath } from "next/cache";
import { asc, inArray } from "drizzle-orm";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { and, eq, gte, lte } from "drizzle-orm";
import { getDb, dbConfigured } from "@/lib/db";
import { posts, socialAccounts, agentRuns } from "@/lib/db/schema";
import { bufferProfileFor, bufferCreate, bufferTokenAny } from "@/lib/social/buffer";
import { ensureMediaUrl } from "@/lib/media/cards";
import { draftWeek, PLATFORMS } from "@/lib/agents/scribe";
import { STUDIO_PATH, studioConfigured } from "@/lib/studio/config";
import { currentMember, requireAdmin, requireSession } from "@/lib/studio/session";
import { LoginView } from "../login-view";
import { GateStream } from "../gate-stream";
import { SubmitButton } from "./submit-button";

// Auth-gated studio page: block instead of streaming a shell.

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10">
      {children}
    </div>
  );
}

const PLATFORM_LABEL: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  x: "X",
  linkedin: "LinkedIn",
  pinterest: "Pinterest",
  threads: "Threads",
};

const STATUS_TINT: Record<string, string> = {
  draft: "var(--fg-muted)",
  approved: "#1a7a4d",
  rejected: "#a33",
  posted: "var(--accent)",
  buffered: "#1a7a4d",
  failed: "#a33",
};

/** What a team member may still change: nothing already sent out. */
const EDITABLE = ["draft", "approved", "rejected", "failed"];

async function approve(formData: FormData) {
  "use server";
  await requireAdmin();
  const id = Number(formData.get("id"));
  if (!Number.isSafeInteger(id)) return;
  const db = getDb();
  await db.update(posts).set({ status: "approved", error: null }).where(inArray(posts.id, [id]));
  revalidatePath(`/${STUDIO_PATH}/content`);
}

async function reject(formData: FormData) {
  "use server";
  const { role } = await requireSession();
  const id = Number(formData.get("id"));
  if (!Number.isSafeInteger(id)) return;
  const db = getDb();
  await db.update(posts).set({ status: "rejected" }).where(and(eq(posts.id, id), role === "admin" ? undefined : inArray(posts.status, EDITABLE)));
  revalidatePath(`/${STUDIO_PATH}/content`);
}

async function remove(formData: FormData) {
  "use server";
  await requireAdmin();
  const id = Number(formData.get("id"));
  if (!Number.isSafeInteger(id)) return;
  const db = getDb();
  await db.delete(posts).where(inArray(posts.id, [id]));
  revalidatePath(`/${STUDIO_PATH}/content`);
}

async function saveEdit(formData: FormData) {
  "use server";
  const { role } = await requireSession();
  const id = Number(formData.get("id"));
  const content = String(formData.get("content") ?? "").trim();
  if (!Number.isSafeInteger(id) || content.length < 4) return;
  const db = getDb();
  // A team member's edit needs an admin's approval, even if the post had it before.
  const change = role === "admin" ? { content } : { content, status: "draft" };
  await db.update(posts).set(change).where(and(eq(posts.id, id), role === "admin" ? undefined : inArray(posts.status, EDITABLE)));
  revalidatePath(`/${STUDIO_PATH}/content`);
}

async function pushToBuffer() {
  "use server";
  await requireAdmin();
  if (!dbConfigured()) {
    redirect(`/${STUDIO_PATH}/content?msg=${encodeURIComponent("Database not configured, so nothing can be pushed.")}`);
  }
  if (!bufferTokenAny()) {
    redirect(`/${STUDIO_PATH}/content?msg=${encodeURIComponent("No Buffer connection found. Open Connections and re-sync first.")}`);
  }
  const db = getDb();
  const now = new Date();
  const horizon = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000);
  const due = await db
    .select()
    .from(posts)
    .where(
      and(
        eq(posts.status, "approved"),
        gte(posts.scheduledFor, now),
        lte(posts.scheduledFor, horizon),
      ),
    );
  if (due.length === 0) {
    redirect(
      `/${STUDIO_PATH}/content?msg=${encodeURIComponent("Nothing to push yet: approve drafts below (tap Approve), then push again.")}`,
    );
  }
  let pushed = 0;
  const errors: string[] = [];
  for (const row of due) {
    const target = await bufferProfileFor(row.platform);
    if (!target) {
      errors.push(`${row.platform}: no Buffer channel connected`);
      continue;
    }
    const photoUrl = await ensureMediaUrl(row.mediaRef, row.id, row.platform, row.content);
    const outcome = await bufferCreate({
      profileId: target.profileId,
      accountKey: target.accountKey,
      text: row.content,
      scheduledAt: row.scheduledFor,
      photoUrl,
    });
    if (outcome.ok) {
      await db
        .update(posts)
        .set({ status: "buffered", postedUrl: `buffer:${outcome.updateId}`, error: null })
        .where(eq(posts.id, row.id));
      pushed += 1;
    } else {
      errors.push(`${row.platform}: ${outcome.error.slice(0, 80)}`);
    }
  }
  await db.insert(agentRuns).values({
    agent: "scribe",
    summary: `Manual Buffer push: ${pushed} sent${errors.length ? `, ${errors.length} failed` : ""}.`,
    status: errors.length > 0 && pushed === 0 ? "error" : "ok",
    meta: JSON.stringify({ pushed, errors }),
  });
  revalidatePath(`/${STUDIO_PATH}/content`);
  const summary = errors.length
    ? `Pushed ${pushed} to Buffer; ${errors.length} failed: ${errors.join(" · ").slice(0, 200)}`
    : `Pushed ${pushed} post${pushed === 1 ? "" : "s"} to Buffer. They publish at their scheduled hours.`;
  redirect(`/${STUDIO_PATH}/content?pushed=${pushed}&msg=${encodeURIComponent(summary)}`);
}

async function useHookVariant(formData: FormData) {
  "use server";
  const { role } = await requireSession();
  const id = Number(formData.get("id"));
  const idx = Number(formData.get("idx"));
  if (!Number.isSafeInteger(id) || !Number.isSafeInteger(idx)) return;
  const db = getDb();
  const [row] = await db.select().from(posts).where(eq(posts.id, id)).limit(1);
  if (!row || !row.hookVariants || row.status === "posted" || row.status === "buffered") return;
  let variants: string[] = [];
  try {
    variants = JSON.parse(row.hookVariants) as string[];
  } catch {
    return;
  }
  if (idx < 0 || idx >= variants.length) return;
  const chosen = variants[idx];
  variants[idx] = row.content;
  await db
    .update(posts)
    .set({ content: chosen, hookVariants: JSON.stringify(variants), ...(role === "admin" ? {} : { status: "draft" }) })
    .where(eq(posts.id, id));
  revalidatePath(`/${STUDIO_PATH}/content`);
}

async function generate() {
  "use server";
  await requireSession();
  if (!dbConfigured()) {
    redirect(`/${STUDIO_PATH}/content?msg=${encodeURIComponent("Database not configured, so nothing can be drafted.")}`);
  }
  const res = await draftWeek();
  revalidatePath(`/${STUDIO_PATH}/content`);
  redirect(
    `/${STUDIO_PATH}/content?drafted=${res.drafted}&skipped=${res.skipped}`,
  );
}

const btn =
  "rounded-lg border px-3 py-1.5 text-sm opacity-75 hover:opacity-100";

export default async function ContentPage({
  params,
  searchParams,
}: {
  params: Promise<{ gate: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Slug guard BEFORE any await/stream: wrong-slug paths must return a real
  // 404 status, not a streamed 200 shell with not-found content.
  const { gate: __gate } = await params;
  if (__gate !== STUDIO_PATH) notFound();
  // Route is fully dynamic: no prerendered shell exists to be CDN-cached.
  await connection();
  return (
    <GateStream title="Content">
      <Content p={params} sp={searchParams} />
    </GateStream>
  );
}

async function Content({
  p,
  sp,
}: {
  p: Promise<{ gate: string }>;
  sp: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { gate } = await p;
  if (!studioConfigured() || gate !== STUDIO_PATH) notFound();
  // Runtime data: session + DB reads, never prerendered.
  await connection();
  const member = await currentMember();
  if (!member) return <LoginView error="expired" />;
  const base = `/${STUDIO_PATH}`;
  const admin = member.role === "admin";

  // Action feedback (set by the Draft/Push actions via redirect params).
  const q = await sp;
  const one = (k: string): string => {
    const v = q[k];
    return typeof v === "string" ? v : "";
  };
  const drafted = one("drafted");
  const skipped = one("skipped");
  const pushed = one("pushed");
  let msg = one("msg");
  try {
    msg = msg ? decodeURIComponent(msg) : "";
  } catch {
    // keep raw
  }
  let bannerText = msg;
  let bannerOk = pushed !== "" && Number(pushed) > 0;
  if (drafted !== "") {
    bannerText = `Scribe drafted ${drafted} post${drafted === "1" ? "" : "s"}${
      Number(skipped) > 0 ? ` (${skipped} slots already filled)` : ""
    }. Approve below, then push to Buffer.`;
    bannerOk = Number(drafted) > 0;
  }
  if (pushed !== "" && msg) {
    bannerOk = Number(pushed) > 0;
    bannerText = msg;
  }

  if (!dbConfigured()) {
    return (
      <Shell>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Content planner</h1>
        <p className="mt-4 text-sm opacity-80">Database not configured.</p>
      </Shell>
    );
  }

  const db = getDb();
  const rows = await db
    .select()
    .from(posts)
    .orderBy(asc(posts.scheduledFor))
    .limit(200);

  const accounts = await db.select().from(socialAccounts);
  const connected = new Set(
    accounts.filter((a) => a.status === "connected").map((a) => a.platform),
  );

  const byDay = new Map<string, typeof rows>();
  for (const r of rows) {
    const key = r.scheduledFor.toISOString().slice(0, 10);
    const list = byDay.get(key) ?? [];
    list.push(r);
    byDay.set(key, list);
  }

  return (
    <Shell>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Content planner</h1>
        <div className="flex flex-wrap gap-2">
          {admin && (
            <>
              <a href={`${base}/settings`} className={btn}>
                Connections
              </a>
              <form action={pushToBuffer}>
                <SubmitButton pending="Pushing...">Push week to Buffer</SubmitButton>
              </form>
            </>
          )}
          <form action={generate}>
            <SubmitButton pending="Drafting..." primary>
              Draft this week
            </SubmitButton>
          </form>
        </div>
      </div>

      {bannerText ? (
        <p
          className="mt-4 rounded-xl border px-4 py-3 text-sm"
          style={{
            borderColor: bannerOk ? "#1a7a4d55" : "#a33355",
            color: bannerOk ? "#1a7a4d" : "#a33",
            background: bannerOk ? "#1a7a4d0d" : "#a33308",
          }}
        >
          {bannerText}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2 text-xs">
        {PLATFORMS.map((p) => (
          <span
            key={p}
            className="rounded-full border px-3 py-1 font-mono uppercase tracking-wider"
            style={{
              borderColor: "color-mix(in oklab, var(--fg) 18%, transparent)",
              color: connected.has(p) ? "#1a7a4d" : "var(--fg-muted)",
            }}
          >
            {PLATFORM_LABEL[p]} {connected.has(p) ? "connected" : "not connected"}
          </span>
        ))}
      </div>

      <p className="mt-4 max-w-2xl text-sm opacity-80">
        Scribe drafts a week of posts from verified studio facts. Approve what
        you like; the scheduler posts approved items at their scheduled hour.
        Platforms that are not connected keep their posts queued here.
      </p>

      {rows.length === 0 ? (
        <p className="mt-8 text-sm opacity-80">
          No posts yet. Tap Draft this week to fill the queue.
        </p>
      ) : (
        <div className="mt-8 space-y-8">
          {[...byDay.entries()].map(([day, list]) => (
            <section key={day}>
              <h2 className="font-mono text-[13px] uppercase tracking-[0.2em] opacity-80">
                {new Date(`${day}T12:00:00Z`).toUTCString().slice(0, 11)}
              </h2>
              <div className="mt-3 grid gap-3">
                {list.map((r) => (
                  <article
                    key={r.id}
                    className="rounded-2xl border p-4"
                    style={{
                      borderColor: "color-mix(in oklab, var(--fg) 12%, transparent)",
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono uppercase tracking-wider opacity-80">
                        {PLATFORM_LABEL[r.platform] ?? r.platform} ·{" "}
                        {r.scheduledFor.toISOString().slice(11, 16)} UTC
                      </span>
                      <span
                        className="rounded-full px-2.5 py-0.5 font-mono uppercase tracking-wider"
                        style={{ color: STATUS_TINT[r.status] ?? "var(--fg-muted)" }}
                      >
                        {r.status}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-sm">{r.content}</p>
                    {r.status !== "posted" ? (
                      // eslint-disable-next-line @next/next/no-img-element -- tiny admin-queue preview, not user-facing LCP
                      <img
                        src={`/api/social/preview?ref=${encodeURIComponent(r.mediaRef ?? "")}&id=${r.id}&platform=${r.platform}`}
                        alt=""
                        width={88}
                        height={88}
                        className="mt-2 rounded-lg border"
                        style={{ borderColor: "color-mix(in oklab, var(--fg) 12%, transparent)" }}
                      />
                    ) : null}
                    <div className="mt-2 text-xs opacity-80">
                      {r.mediaRef ? `media: ${r.mediaRef}` : "no media"}
                      {r.postedUrl ? ` · ${r.postedUrl}` : ""}
                      {r.error ? ` · ${r.error}` : ""}
                    </div>
                    {r.hookVariants && r.status !== "posted" && r.status !== "buffered" ? (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs opacity-80">
                            Hook variants ({(() => { try { return (JSON.parse(r.hookVariants) as string[]).length; } catch { return 0; } })()}) — swap the opening line
                          </summary>
                          <div className="mt-2 grid gap-2">
                            {(() => {
                              try {
                                return (JSON.parse(r.hookVariants) as string[]).map((v, i) => (
                                  <form key={i} action={useHookVariant} className="flex items-start gap-2">
                                    <input type="hidden" name="id" value={r.id} />
                                    <input type="hidden" name="idx" value={i} />
                                    <span className="rounded border p-2 text-xs opacity-80" style={{ borderColor: "color-mix(in oklab, var(--fg) 12%, transparent)", whiteSpace: "pre-line" }}>
                                      {v.length > 160 ? `${v.slice(0, 160)}…` : v}
                                    </span>
                                    <button type="submit" className="rounded-lg border px-2.5 py-1 text-xs opacity-75 hover:opacity-100">
                                      Use
                                    </button>
                                  </form>
                                ));
                              } catch {
                                return null;
                              }
                            })()}
                          </div>
                        </details>
                      ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {admin && r.status !== "approved" && r.status !== "posted" ? (
                        <form action={approve}>
                          <input type="hidden" name="id" value={r.id} />
                          <button
                            type="submit"
                            className="rounded-lg px-3 py-1.5 text-sm font-semibold"
                            style={{
                              background: "var(--accent)",
                              color: "var(--accent-fg)",
                            }}
                          >
                            Approve
                          </button>
                        </form>
                      ) : null}
                      {r.status !== "rejected" && r.status !== "posted" ? (
                        <form action={reject}>
                          <input type="hidden" name="id" value={r.id} />
                          <button type="submit" className={btn}>
                            Reject
                          </button>
                        </form>
                      ) : null}
                      {r.status !== "posted" ? (
                        <details className="contents">
                          <summary className={`${btn} inline-flex cursor-pointer items-center`}>
                            Edit
                          </summary>
                          <form action={saveEdit} className="mt-2 block">
                            <input type="hidden" name="id" value={r.id} />
                            <textarea
                              name="content"
                              defaultValue={r.content}
                              rows={5}
                              className="w-full rounded-xl border p-3 text-sm"
                              style={{
                                borderColor:
                                  "color-mix(in oklab, var(--fg) 18%, transparent)",
                              }}
                            />
                            <button
                              type="submit"
                              className={`${btn} mt-2`}
                            >
                              Save
                            </button>
                          </form>
                        </details>
                      ) : null}
                      {admin && r.status !== "posted" ? (
                        <form action={remove}>
                          <input type="hidden" name="id" value={r.id} />
                          <button type="submit" className={btn}>
                            Delete
                          </button>
                        </form>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </Shell>
  );
}
