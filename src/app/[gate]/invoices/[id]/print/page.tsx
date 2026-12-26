import { Suspense } from "react";
import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb, dbConfigured } from "@/lib/db";
import { invoices } from "@/lib/db/schema";
import { sheetData } from "@/lib/studio/invoice-sheet-data";
import {
  STUDIO_PATH,
  studioConfigured,
} from "@/lib/studio/config";
import { currentMember } from "@/lib/studio/session";
import { InvoiceSheet } from "@/components/invoice-sheet";

export default async function InvoicePrintPage({
  params,
}: {
  params: Promise<{ gate: string; id: string }>;
}) {
  // Slug guard BEFORE any await/stream: wrong-slug paths must return a real
  // 404 status, not a streamed 200 shell with not-found content.
  const { gate: __gate } = await params;
  if (__gate !== STUDIO_PATH) notFound();
  // Route is fully dynamic: no prerendered shell exists to be CDN-cached.
  await connection();
  return (
    <Suspense fallback={<div className="p-10 opacity-40">Loading…</div>}>
      <Print p={params} />
    </Suspense>
  );
}

async function Print({ p }: { p: Promise<{ gate: string; id: string }> }) {
  await connection();
  const { gate, id: idRaw } = await p;
  if (!studioConfigured() || gate !== STUDIO_PATH) notFound();
  if ((await currentMember())?.role !== "admin") notFound();
  if (!dbConfigured()) notFound();
  const id = Number(idRaw);
  if (!Number.isSafeInteger(id)) notFound();
  const db = getDb();

  const [inv] = await db.select().from(invoices).where(eq(invoices.id, id)).limit(1);
  if (!inv) notFound();
  return (
    <div className="min-h-[100dvh] bg-[#f6f1e7] py-8">
      <InvoiceSheet
        printButton
        data={await sheetData(inv)}
      />
    </div>
  );
}
