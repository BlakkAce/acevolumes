"use server";

import { timingSafeEqual } from "crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt, sql } from "drizzle-orm";
import { dbConfigured, getDb } from "@/lib/db";
import { teamMembers } from "@/lib/db/schema";
import {
  cleanEmail,
  clearAttempts,
  hasAccounts,
  isEmail,
  sha256,
  tooManyAttempts,
} from "@/lib/studio/accounts";
import { SETUP_CODE, SETUP_CODE_MIN, STUDIO_PATH, studioConfigured } from "@/lib/studio/config";
import { PASSWORD_MAX, PASSWORD_MIN, hashPassword, verifyPassword } from "@/lib/studio/password";
import { requireSession, startSession } from "@/lib/studio/session";

export type FormState = { error?: string; done?: string } | null;

const RATE = "Too many attempts. Wait ten minutes and try again.";
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");

async function ipKey(): Promise<string> {
  const h = await headers();
  return `ip:${h.get("x-forwarded-for")?.split(",")[0]?.trim() || "local"}`;
}

function passwordProblem(password: string, again: string): string | null {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters for the password.`;
  if (password.length > PASSWORD_MAX) return `Keep the password under ${PASSWORD_MAX} characters.`;
  if (password !== again) return "The two passwords are not the same.";
  return null;
}

export async function signIn(_: FormState, fd: FormData): Promise<FormState> {
  if (!studioConfigured() || !dbConfigured()) return { error: "Sign-in is not set up yet." };
  const email = cleanEmail(str(fd, "email"));
  const password = str(fd, "password").slice(0, PASSWORD_MAX);
  const keys = [await ipKey(), `email:${email}`];
  if (await tooManyAttempts({ [keys[0]]: 10, [keys[1]]: 10 })) return { error: RATE };

  const db = getDb();
  const [m] = await db.select().from(teamMembers).where(eq(teamMembers.email, email));
  const ok = await verifyPassword(password, m?.passwordHash);
  if (!ok || !m.active) return { error: "That email and password do not match." };

  await clearAttempts(keys);
  await db.update(teamMembers).set({ lastLoginAt: new Date() }).where(eq(teamMembers.id, m.id));
  await startSession(m.id, m.sessionVersion);
  redirect(`/${STUDIO_PATH}/dashboard`);
}

/** Creates the first admin. Works only while no account exists, and only with the setup code. */
export async function setUpFirstAdmin(_: FormState, fd: FormData): Promise<FormState> {
  if (!studioConfigured() || !dbConfigured() || SETUP_CODE.length < SETUP_CODE_MIN) {
    return { error: "Setup is not available." };
  }
  if (await tooManyAttempts({ [await ipKey()]: 10, setup: 30 })) return { error: RATE };
  const given = Buffer.from(sha256(str(fd, "code").trim()));
  if (!timingSafeEqual(given, Buffer.from(sha256(SETUP_CODE)))) return { error: "That setup code is not right." };

  const name = str(fd, "name").trim().slice(0, 120);
  const email = cleanEmail(str(fd, "email"));
  if (!name || !isEmail(email)) return { error: "Enter your name and a valid email." };
  const problem = passwordProblem(str(fd, "password"), str(fd, "again"));
  if (problem) return { error: problem };

  const passwordHash = await hashPassword(str(fd, "password"));
  const created = await getDb().transaction(async (tx) => {
    await tx.execute(sql`lock table ${teamMembers} in exclusive mode`);
    if (await tx.$count(teamMembers)) return null;
    const [row] = await tx
      .insert(teamMembers)
      .values({ name, email, role: "admin", passwordHash, lastLoginAt: new Date() })
      .returning();
    return row;
  });
  if (!created) return { error: "An account already exists. Sign in instead." };
  await startSession(created.id, created.sessionVersion);
  redirect(`/${STUDIO_PATH}/dashboard`);
}

/** Sets a password from a one-time link, for a new team member or a forgotten password. */
export async function acceptInvite(_: FormState, fd: FormData): Promise<FormState> {
  if (!studioConfigured() || !dbConfigured() || !(await hasAccounts())) return { error: "This link does not work." };
  if (await tooManyAttempts({ [await ipKey()]: 20 })) return { error: RATE };
  const problem = passwordProblem(str(fd, "password"), str(fd, "again"));
  if (problem) return { error: problem };
  const passwordHash = await hashPassword(str(fd, "password"));
  // One statement, so the same link can never be used twice.
  const [m] = await getDb()
    .update(teamMembers)
    .set({
      passwordHash,
      inviteHash: null,
      inviteExpiresAt: null,
      sessionVersion: sql`${teamMembers.sessionVersion} + 1`,
      lastLoginAt: new Date(),
    })
    .where(
      and(
        eq(teamMembers.inviteHash, sha256(str(fd, "token"))),
        gt(teamMembers.inviteExpiresAt, new Date()),
        eq(teamMembers.active, true),
      ),
    )
    .returning();
  if (!m) return { error: "This link has expired or was already used. Ask an admin for a new one." };
  await startSession(m.id, m.sessionVersion);
  redirect(`/${STUDIO_PATH}/dashboard`);
}

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireSession();
  const key = `change:${me.id}`;
  if (await tooManyAttempts({ [key]: 10 })) return { error: RATE };
  const db = getDb();
  const [m] = await db.select().from(teamMembers).where(eq(teamMembers.id, me.id));
  if (!(await verifyPassword(str(fd, "current").slice(0, PASSWORD_MAX), m?.passwordHash))) {
    return { error: "Your current password is not right." };
  }
  const problem = passwordProblem(str(fd, "password"), str(fd, "again"));
  if (problem) return { error: problem };
  const [row] = await db
    .update(teamMembers)
    .set({
      passwordHash: await hashPassword(str(fd, "password")),
      sessionVersion: sql`${teamMembers.sessionVersion} + 1`,
      inviteHash: null,
      inviteExpiresAt: null,
    })
    .where(eq(teamMembers.id, me.id))
    .returning();
  await clearAttempts([key]);
  await startSession(row.id, row.sessionVersion);
  return { done: "Password changed. Any other device you were signed in on is now signed out." };
}
