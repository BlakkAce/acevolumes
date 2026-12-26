import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ClientDocument } from "@/components/client-document";
import { optOut } from "@/lib/leads/opt-out";

export const metadata: Metadata = { title: { absolute: "Stop emails from AceVolumes" }, robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function StopPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ done?: string }> }) {
  const { token } = await params;
  const { done } = await searchParams;
  async function stop() {
    "use server";
    redirect(`/stop/${encodeURIComponent(token)}?done=${(await optOut(token)) ? "yes" : "no"}`);
  }
  return (
    <ClientDocument>
      <h1 className="mt-8 text-3xl font-semibold tracking-tight">{done === "yes" ? "You will not hear from us again" : "Stop our emails?"}</h1>
      {done === "yes" ? (
        <p className="mt-3 text-[17px]">Your address is on our do-not-email list. Sorry for the interruption.</p>
      ) : (
        <form action={stop}>
          <p className="mt-3 text-[17px]">{done ? "We could not find that link. Reply “stop” to the email instead and we will remove you." : "One click and we will never email this address again."}</p>
          {!done && <button className="mt-6 inline-flex h-12 cursor-pointer items-center rounded-xl bg-[var(--accent)] px-6 text-[16px] font-semibold text-[var(--accent-fg)]">Stop the emails</button>}
        </form>
      )}
    </ClientDocument>
  );
}
