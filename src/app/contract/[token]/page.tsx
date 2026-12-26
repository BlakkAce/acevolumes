import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { ClientDocument } from "@/components/client-document";
import { dbConfigured, getDb } from "@/lib/db";
import { contracts } from "@/lib/db/schema";
import { contractHash, isShareToken } from "@/lib/studio/documents";
import { currentMember } from "@/lib/studio/session";
import { SignForm } from "./sign-form";

export const metadata: Metadata = {
  title: { absolute: "Agreement with AceVolumes" },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function PublicContract({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  if (!dbConfigured() || !isShareToken(token)) notFound();
  const db = getDb();
  const [k] = await db.select().from(contracts).where(eq(contracts.shareToken, token));
  if (!k || k.status === "draft") notFound();
  if (k.status === "sent" && !k.viewedAt && !(await currentMember())) {
    await db.update(contracts).set({ viewedAt: new Date() }).where(and(eq(contracts.id, k.id), isNull(contracts.viewedAt)));
  }
  return (
    <ClientDocument>
      <h1 className="mt-10 text-3xl font-semibold tracking-tight sm:text-4xl">{k.title}</h1>
      <div className="mt-8 whitespace-pre-line text-[16px] leading-relaxed">{k.body}</div>
      <p className="mt-8 text-[16px]">For AceVolumes: <strong>{k.sentBy}</strong></p>
      {k.signedAt ? (
        <div role="status" className="mt-6 rounded-xl bg-[var(--bg-2)] p-5 text-[16px]">
          <p className="text-[17px] font-semibold">Signed by {k.signedName}</p>
          <p className="mt-1">
            {k.signedAt.toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" })} UTC. To keep a copy, print this page or save it as a PDF.
          </p>
        </div>
      ) : (
        <SignForm token={token} hash={contractHash(k.title, k.body)} />
      )}
    </ClientDocument>
  );
}
