import { createHash, createHmac, timingSafeEqual } from "crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { dbConfigured, getDb } from "@/lib/db";
import { teamMembers } from "@/lib/db/schema";
import { SESSION_COOKIE, SESSION_DAYS, SESSION_SECRET, studioConfigured } from "./config";

// Cookie: "<memberId>.<sessionVersion>.<expiresAtMs>.<hmac>". The signature
// proves we issued it; the account is then read on every request, so removing
// someone or changing their role takes effect at once.

export type Role = "admin" | "member";
export type Member = { id: number; name: string; email: string; role: Role };

function sign(body: string): string {
  const key = createHash("sha256").update(`av-session-v2:${SESSION_SECRET}`).digest();
  return createHmac("sha256", key).update(body).digest("hex");
}

function readToken(token: string | undefined): { id: number; version: number } | null {
  const parts = (token ?? "").split(".");
  if (parts.length !== 4) return null;
  const expected = Buffer.from(sign(parts.slice(0, 3).join(".")));
  const given = Buffer.from(parts[3]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const [id, version, expires] = parts.map(Number);
  return expires > Date.now() ? { id, version } : null;
}

export async function startSession(id: number, version: number): Promise<void> {
  const expires = Date.now() + SESSION_DAYS * 864e5;
  const body = `${id}.${version}.${expires}`;
  (await cookies()).set(SESSION_COOKIE, `${body}.${sign(body)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: "/",
    expires: new Date(expires),
  });
}

/** Who is signed in, or null. Read once per request. */
export const currentMember = cache(async (): Promise<Member | null> => {
  const token = readToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!token || !studioConfigured() || !dbConfigured()) return null;
  const [m] = await getDb().select().from(teamMembers).where(eq(teamMembers.id, token.id));
  if (!m || !m.active || m.sessionVersion !== token.version) return null;
  return { id: m.id, name: m.name, email: m.email, role: m.role === "admin" ? "admin" : "member" };
});

/** First line of every studio server action: actions can be called without the page. */
export async function requireSession(): Promise<Member> {
  const member = await currentMember();
  if (!member) throw new Error("Unauthenticated");
  return member;
}

/** Same, for anything only admins may do. */
export async function requireAdmin(): Promise<Member> {
  const member = await requireSession();
  if (member.role !== "admin") throw new Error("Admins only");
  return member;
}
