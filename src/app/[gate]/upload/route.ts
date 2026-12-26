import type { NextRequest } from "next/server";
import { STUDIO_PATH } from "@/lib/studio/config";
import { projectClient, storeFile } from "@/lib/studio/files";
import { idOf } from "@/lib/studio/form";
import { currentMember } from "@/lib/studio/session";

/** Team uploads. The sign-in cookie is not sent from other sites, so only our own form works. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ gate: string }> }) {
  const { gate } = await params;
  const me = gate === STUDIO_PATH ? await currentMember() : null;
  if (!me) return new Response(null, { status: 404 });
  const form = await req.formData();
  const projectId = idOf(form, "project_id");
  const clientId = await projectClient(projectId);
  if (!clientId) return new Response(null, { status: 404 });
  const result = await storeFile(form, { clientId, projectId, addedBy: me.name, fromClient: false, shared: form.get("shared") === "yes" });
  return new Response(null, { status: 303, headers: { Location: `/${STUDIO_PATH}/projects/${projectId}?tab=files${result === "ok" ? "" : `&e=${result}`}` } });
}
