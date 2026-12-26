import { clientFile, fileResponse } from "@/lib/studio/files";
import { portalClient } from "@/lib/studio/portal";

export async function GET(_: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  const client = await portalClient(token);
  const f = client && (await clientFile(Number(id) || 0, client.id));
  return f ? fileResponse(f) : new Response(null, { status: 404 });
}
