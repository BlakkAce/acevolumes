"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne, notExists, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { clients, files, interactions, onboardingItems, portals, projects, tasks } from "@/lib/db/schema";
import { STUDIO_PATH } from "@/lib/studio/config";
import { newShareToken } from "@/lib/studio/documents";
import { projectClient } from "@/lib/studio/files";
import { amountOf, currencyOf, dateOf, idOf, linkOf, text } from "@/lib/studio/form";
import { createProject, projectFromDeal } from "@/lib/studio/projects";
import { requireAdmin, requireSession } from "@/lib/studio/session";

const refresh = () => revalidatePath("/[gate]", "layout");
const refreshPortal = () => revalidatePath("/portal/[token]", "page");
const go = (id: number, tab = "") => redirect(`/${STUDIO_PATH}/projects/${id}${tab ? `?tab=${tab}` : ""}`);

export async function newProject(fd: FormData) {
  await requireSession();
  const name = text(fd, "name", 160);
  const clientId = idOf(fd, "client_id");
  if (!name || !clientId) return;
  const id = await getDb().transaction((tx) =>
    createProject(tx, {
      clientId,
      name,
      service: text(fd, "service", 80) || null,
      budget: amountOf(fd, "budget") ? amountOf(fd, "budget").toFixed(2) : null,
      currency: currencyOf(fd),
    }),
  );
  refresh();
  if (id) go(id);
}

export async function startFromDeal(fd: FormData) {
  await requireSession();
  const dealId = idOf(fd, "deal_id");
  const id = await getDb().transaction((tx) => projectFromDeal(tx, dealId));
  refresh();
  if (id) go(id);
}

export async function saveProject(fd: FormData) {
  await requireSession();
  const id = idOf(fd);
  const name = text(fd, "name", 160);
  const status = text(fd, "status", 10);
  if (!id || !name || !["active", "paused", "done"].includes(status)) return;
  await getDb().transaction(async (tx) => {
    const [p] = await tx
      .update(projects)
      .set({
        name,
        status,
        dueOn: dateOf(fd, "due_on"),
        finishedAt: status === "done" ? sql`coalesce(${projects.finishedAt}, now())` : null,
      })
      .where(eq(projects.id, id))
      .returning();
    if (!p || status !== "done") return;
    // The client counts as delivered once nothing else is in progress for them.
    await tx
      .update(clients)
      .set({ status: "delivered", updatedAt: new Date() })
      .where(
        and(
          eq(clients.id, p.clientId),
          eq(clients.status, "active"),
          notExists(tx.select({ id: projects.id }).from(projects).where(and(eq(projects.clientId, p.clientId), ne(projects.status, "done")))),
        ),
      );
  });
  refresh();
  refreshPortal();
}

export async function deleteProject(fd: FormData) {
  await requireAdmin();
  await getDb().delete(projects).where(eq(projects.id, idOf(fd)));
  refresh();
  redirect(`/${STUDIO_PATH}/projects`);
}

export async function addTask(fd: FormData) {
  await requireSession();
  const title = text(fd, "title", 200);
  const projectId = idOf(fd, "project_id");
  if (!title || !projectId) return;
  await getDb().insert(tasks).values({
    projectId,
    title,
    assigneeId: idOf(fd, "assignee") || null,
    dueOn: dateOf(fd, "due_on"),
    milestone: fd.get("milestone") === "yes",
  });
  refresh();
  refreshPortal();
}

export async function setTask(fd: FormData) {
  await requireSession();
  const status = text(fd, "status", 10);
  if (!["todo", "doing", "done"].includes(status)) return;
  await getDb().update(tasks).set({ status, doneAt: status === "done" ? new Date() : null }).where(eq(tasks.id, idOf(fd)));
  refresh();
  refreshPortal();
}

export async function saveTask(fd: FormData) {
  await requireSession();
  const title = text(fd, "title", 200);
  if (!title) return;
  await getDb()
    .update(tasks)
    .set({ title, assigneeId: idOf(fd, "assignee") || null, dueOn: dateOf(fd, "due_on"), milestone: fd.get("milestone") === "yes" })
    .where(eq(tasks.id, idOf(fd)));
  refresh();
  refreshPortal();
}

export async function deleteTask(fd: FormData) {
  await requireSession();
  await getDb().delete(tasks).where(eq(tasks.id, idOf(fd)));
  refresh();
  refreshPortal();
}

export async function addQuestion(fd: FormData) {
  await requireSession();
  const question = text(fd, "question", 400);
  const projectId = idOf(fd, "project_id");
  if (!question || !projectId) return;
  await getDb().insert(onboardingItems).values({ projectId, question });
  refresh();
  refreshPortal();
}

export async function deleteQuestion(fd: FormData) {
  await requireSession();
  await getDb().delete(onboardingItems).where(eq(onboardingItems.id, idOf(fd)));
  refresh();
  refreshPortal();
}

export async function addFileLink(fd: FormData) {
  const me = await requireSession();
  const projectId = idOf(fd, "project_id");
  const clientId = await projectClient(projectId);
  const url = linkOf(fd);
  if (!clientId || !url) return;
  await getDb().insert(files).values({
    clientId,
    projectId,
    name: text(fd, "name", 160) || new URL(url).hostname,
    url,
    addedBy: me.name,
    shared: fd.get("shared") === "yes",
  });
  refresh();
  refreshPortal();
}

/** Shares a file, asks for approval, or takes it back. */
export async function setFile(fd: FormData) {
  await requireSession();
  const change = {
    share: { shared: true },
    hide: { shared: false, approval: "none" },
    ask: { shared: true, approval: "waiting", feedback: null, decidedAt: null },
  }[text(fd, "do", 10)];
  if (!change) return;
  await getDb().update(files).set(change).where(eq(files.id, idOf(fd)));
  refresh();
  refreshPortal();
}

export async function deleteFile(fd: FormData) {
  await requireSession();
  await getDb().delete(files).where(eq(files.id, idOf(fd)));
  refresh();
  refreshPortal();
}

/** Opens, closes or replaces a client's private link. Replacing it stops the old one at once. */
export async function setPortal(fd: FormData) {
  await requireSession();
  const clientId = idOf(fd, "client_id");
  const what = text(fd, "do", 10);
  if (!clientId || !["open", "close", "replace"].includes(what)) return;
  const token = newShareToken();
  await getDb().transaction(async (tx) => {
    await tx
      .insert(portals)
      .values({ clientId, token })
      .onConflictDoUpdate({
        target: portals.clientId,
        set: what === "replace" ? { token, open: true, lastSeenAt: null } : { open: what === "open" },
      });
    await tx.insert(interactions).values({ clientId, type: "note", summary: { open: "Client portal opened", close: "Client portal closed", replace: "Client portal link replaced" }[what]! });
  });
  refresh();
  refreshPortal();
}
