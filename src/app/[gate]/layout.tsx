import type { Metadata } from "next";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { messages } from "@/lib/db/schema";
import { STUDIO_PATH, studioConfigured } from "@/lib/studio/config";
import { currentMember } from "@/lib/studio/session";
import { StudioShell } from "./studio-shell";

// Applies to every studio route: never indexed. The site footer links to the sign-in page.
export const metadata: Metadata = {
  title: { absolute: "AceVolumes Studio" },
  robots: { index: false, follow: false, nocache: true },
};

// Only decides whether to draw the menu. Every page and action still checks
// the session itself, because layouts do not re-run on client navigation.
export default async function GateLayout({
  children,
  params,
}: Readonly<{ children: React.ReactNode; params: Promise<{ gate: string }> }>) {
  const { gate } = await params;
  if (gate !== STUDIO_PATH || !studioConfigured()) return children;
  const member = await currentMember();
  const waiting = !member ? 0 : await getDb()
    .select({ n: sql<number>`count(distinct ${messages.clientId})::int` })
    .from(messages)
    .where(and(eq(messages.fromClient, true), isNull(messages.answeredAt)))
    .then(([r]) => r.n);
  return (
    <div className="theme-studio">
      {member ? <StudioShell base={`/${STUDIO_PATH}`} name={member.name} admin={member.role === "admin"} waiting={waiting}>{children}</StudioShell> : children}
    </div>
  );
}
