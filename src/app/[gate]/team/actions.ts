"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { teamMembers } from "@/lib/db/schema";
import { cleanEmail, isEmail, newInvite } from "@/lib/studio/accounts";
import { STUDIO_PATH } from "@/lib/studio/config";
import { requireAdmin } from "@/lib/studio/session";

export type LinkState = { error?: string; path?: string; name?: string } | null;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const asRole = (v: string) => (v === "admin" ? "admin" : "member");
const refresh = () => revalidatePath("/[gate]", "layout");
const joinPath = (token: string) => `/${STUDIO_PATH}/join/${token}`;

export async function addMember(_: LinkState, fd: FormData): Promise<LinkState> {
  await requireAdmin();
  const name = str(fd, "name").slice(0, 120);
  const email = cleanEmail(str(fd, "email"));
  if (!name || !isEmail(email)) return { error: "Enter a name and a valid email." };
  const { token, ...invite } = newInvite();
  const [row] = await getDb()
    .insert(teamMembers)
    .values({ name, email, role: asRole(str(fd, "role")), ...invite })
    .onConflictDoNothing()
    .returning({ id: teamMembers.id });
  if (!row) return { error: "Someone with that email is already on the team." };
  refresh();
  return { path: joinPath(token), name };
}

/** New link for an unanswered invite or a forgotten password. The old password works until it is used. */
export async function newLink(_: LinkState, fd: FormData): Promise<LinkState> {
  await requireAdmin();
  const { token, ...invite } = newInvite();
  const [row] = await getDb()
    .update(teamMembers)
    .set(invite)
    .where(and(eq(teamMembers.id, Number(str(fd, "id")) || 0), eq(teamMembers.active, true)))
    .returning({ name: teamMembers.name });
  if (!row) return { error: "That person is not active." };
  refresh();
  return { path: joinPath(token), name: row.name };
}

/** Changes someone's role or switches their access off and on. You cannot change your own. */
export async function updateMember(fd: FormData) {
  const me = await requireAdmin();
  const id = Number(str(fd, "id"));
  if (!Number.isSafeInteger(id) || id === me.id) return;
  const change =
    str(fd, "do") === "role"
      ? { role: asRole(str(fd, "role")) }
      : str(fd, "do") === "off"
        ? { active: false, inviteHash: null, inviteExpiresAt: null, sessionVersion: sql`${teamMembers.sessionVersion} + 1` }
        : str(fd, "do") === "on"
          ? { active: true }
          : null;
  if (!change) return;
  await getDb().transaction(async (tx) => {
    // Locked and re-checked, so two admins cannot remove each other at once and leave none.
    await tx.execute(sql`lock table ${teamMembers} in share row exclusive mode`);
    const [still] = await tx
      .select({ id: teamMembers.id })
      .from(teamMembers)
      .where(and(eq(teamMembers.id, me.id), eq(teamMembers.role, "admin"), eq(teamMembers.active, true)));
    if (still) await tx.update(teamMembers).set(change).where(eq(teamMembers.id, id));
  });
  refresh();
}
