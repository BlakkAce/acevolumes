import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { files } from "@/lib/db/schema";
import { STUDIO_PATH } from "@/lib/studio/config";
import { fileResponse } from "@/lib/studio/files";
import { currentMember } from "@/lib/studio/session";

export async function GET(_: Request, { params }: { params: Promise<{ gate: string; id: string }> }) {
  const { gate, id } = await params;
  if (gate !== STUDIO_PATH || !(await currentMember())) return new Response(null, { status: 404 });
  const [f] = await getDb().select().from(files).where(eq(files.id, Number(id) || 0));
  return f ? fileResponse(f) : new Response(null, { status: 404 });
}
