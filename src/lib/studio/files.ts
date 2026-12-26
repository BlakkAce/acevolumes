import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { files, projects } from "@/lib/db/schema";

/** Hosting accepts requests up to about 4.5 MB, so bigger files are shared as links. */
export const MAX_FILE = 4 * 1024 * 1024;
const PER_CLIENT = 200;

/** Shown in the browser. Everything else downloads, so an uploaded page can never run here. */
const INLINE = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"];

export type UploadResult = "ok" | "empty" | "big" | "full";

export async function storeFile(
  form: FormData,
  who: { clientId: number; projectId: number | null; addedBy: string; fromClient: boolean; shared: boolean },
): Promise<UploadResult> {
  const f = form.get("file");
  if (!(f instanceof File) || f.size === 0) return "empty";
  if (f.size > MAX_FILE) return "big";
  const db = getDb();
  if ((await db.$count(files, eq(files.clientId, who.clientId))) >= PER_CLIENT) return "full";
  await db.insert(files).values({
    ...who,
    name: f.name.replace(/[\u0000-\u001f"\\/]/g, "_").slice(-160) || "file",
    mime: f.type.slice(0, 120) || "application/octet-stream",
    size: f.size,
    data: Buffer.from(await f.arrayBuffer()).toString("base64"),
  });
  return "ok";
}

export async function projectClient(projectId: number): Promise<number | null> {
  const [p] = await getDb().select({ clientId: projects.clientId }).from(projects).where(eq(projects.id, projectId));
  return p?.clientId ?? null;
}

export function fileResponse(f: typeof files.$inferSelect): Response {
  if (!f.data) return new Response(null, { status: 404 });
  const inline = INLINE.includes(f.mime ?? "");
  return new Response(Buffer.from(f.data, "base64"), {
    headers: {
      "Content-Type": inline ? f.mime! : "application/octet-stream",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

/** What a client may open: files shared with them, and their own. */
export async function clientFile(id: number, clientId: number) {
  const [f] = await getDb().select().from(files).where(and(eq(files.id, id), eq(files.clientId, clientId)));
  return f && (f.shared || f.fromClient) ? f : null;
}

export const fileSize = (n: number | null) =>
  !n ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

export const UPLOAD_ERROR: Record<string, string> = {
  empty: "Choose a file first.",
  big: "That file is over 4 MB. Put it on Google Drive or Dropbox and share the link instead.",
  full: "There is no room for more files. Remove some old ones first.",
  busy: "Too many uploads at once. Wait ten minutes and try again.",
};
export const APPROVAL: Record<string, { label: string; tint: string }> = {
  none: { label: "", tint: "#5a544a" },
  draft: { label: "Draft", tint: "#5a544a" },
  waiting: { label: "Waiting for the client", tint: "#4f4bc4" },
  approved: { label: "Approved", tint: "#1a7044" },
  changes: { label: "Changes asked for", tint: "#b3321d" },
  posted: { label: "Posted", tint: "#1d6b86" },
};
