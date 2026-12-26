import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { interactions, projects } from "@/lib/db/schema";
import { tooManyAttempts } from "@/lib/studio/accounts";
import { storeFile } from "@/lib/studio/files";
import { idOf } from "@/lib/studio/form";
import { portalClient } from "@/lib/studio/portal";

export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const client = await portalClient(token);
  if (!client) return new Response(null, { status: 404 });
  const back = (e = "") => new Response(null, { status: 303, headers: { Location: `/portal/${token}${e && `?e=${e}`}#files` } });
  if (await tooManyAttempts({ [`upload:${client.id}`]: 20 })) return back("busy");
  const form = await req.formData();
  const mine = await getDb().select({ id: projects.id }).from(projects).where(eq(projects.clientId, client.id));
  const projectId = mine.find((p) => p.id === idOf(form, "project_id"))?.id ?? null;
  const result = await storeFile(form, { clientId: client.id, projectId, addedBy: client.name, fromClient: true, shared: true });
  if (result !== "ok") return back(result);
  await getDb().insert(interactions).values({ clientId: client.id, type: "note", summary: "Client uploaded a file" });
  return back();
}
