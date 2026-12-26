import { createHash, randomBytes } from "crypto";
import { and, eq, gt, inArray, isNotNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { loginAttempts, teamMembers } from "@/lib/db/schema";

const WINDOW_MINUTES = 10;
export const INVITE_DAYS = 7;

export const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
export const cleanEmail = (v: string) => v.trim().toLowerCase().slice(0, 200);
export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/** True once an account with a password exists, which closes first-time setup for good. */
export async function hasAccounts(): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: teamMembers.id })
    .from(teamMembers)
    .where(isNotNull(teamMembers.passwordHash))
    .limit(1);
  return Boolean(row);
}

/** Counts an attempt before the password is checked, so parallel guesses cannot slip past. */
export async function tooManyAttempts(limits: Record<string, number>): Promise<boolean> {
  const fresh = sql`now() + make_interval(mins => ${WINDOW_MINUTES})`;
  let blocked = false;
  for (const [key, max] of Object.entries(limits)) {
    const [row] = await getDb()
      .insert(loginAttempts)
      .values({ key: sha256(key), count: 1, resetAt: fresh })
      .onConflictDoUpdate({
        target: loginAttempts.key,
        set: {
          count: sql`case when ${loginAttempts.resetAt} < now() then 1 else ${loginAttempts.count} + 1 end`,
          resetAt: sql`case when ${loginAttempts.resetAt} < now() then ${fresh} else ${loginAttempts.resetAt} end`,
        },
      })
      .returning({ count: loginAttempts.count });
    if (row.count > max) blocked = true;
  }
  return blocked;
}

export async function clearAttempts(keys: string[]): Promise<void> {
  await getDb().delete(loginAttempts).where(inArray(loginAttempts.key, keys.map(sha256)));
}

/** A one-time link token. Only its hash is stored, so the database cannot reveal live links. */
export function newInvite() {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    inviteHash: sha256(token),
    inviteExpiresAt: new Date(Date.now() + INVITE_DAYS * 864e5),
  };
}

export async function memberByInvite(token: string) {
  const [m] = await getDb()
    .select({ id: teamMembers.id, name: teamMembers.name, email: teamMembers.email })
    .from(teamMembers)
    .where(
      and(
        eq(teamMembers.inviteHash, sha256(token)),
        gt(teamMembers.inviteExpiresAt, new Date()),
        eq(teamMembers.active, true),
      ),
    );
  return m ?? null;
}
