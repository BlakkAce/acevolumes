import { optOut } from "@/lib/leads/opt-out";

/** The unsubscribe button mail apps show beside the sender. */
export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  await optOut((await params).token);
  return new Response("Done. You will not hear from us again.");
}

// Opening the link must not unsubscribe by itself: mail scanners open links too.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  return new Response(null, { status: 303, headers: { Location: `/stop/${encodeURIComponent((await params).token)}` } });
}
