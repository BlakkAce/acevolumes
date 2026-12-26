import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { dbConfigured, getDb } from "@/lib/db";
import { invoices } from "@/lib/db/schema";
import { sheetData } from "@/lib/studio/invoice-sheet-data";
import { InvoiceSheet } from "@/components/invoice-sheet";

export const metadata: Metadata = {
  title: "Invoice",
  robots: { index: false, follow: false },
};

// Public, unguessable, read-only invoice view. Token is 24 random bytes;
// nothing else on the page leaks (no other client/invoice data reachable).
export default function PublicInvoicePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<div className="p-10 opacity-40">Loading…</div>}>
      <View p={params} />
    </Suspense>
  );
}

async function View({ p }: { p: Promise<{ token: string }> }) {
  await connection();
  const { token } = await p;
  if (!dbConfigured() || !/^[a-f0-9]{48}$/.test(token)) notFound();
  const db = getDb();

  const [inv] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.shareToken, token))
    .limit(1);
  if (!inv) notFound();
  return (
    <div className="min-h-[100dvh] bg-[#f6f1e7] py-8">
      <InvoiceSheet
        data={await sheetData(inv)}
      />
    </div>
  );
}
