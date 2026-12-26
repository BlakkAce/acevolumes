import Image from "next/image";

/** Paper-like page a client opens from a private link. */
export function ClientDocument({ children }: { children: React.ReactNode }) {
  return (
    <main className="theme-studio min-h-[100dvh] bg-[var(--bg-2)] px-4 py-8 text-[var(--fg)] sm:py-14 print:bg-white print:p-0">
      <article className="mx-auto w-full max-w-3xl rounded-2xl border hairline bg-white p-6 sm:p-12 print:border-0 print:p-0">
        <Image src="/brand/logo-ink.png" alt="AceVolumes" width={93} height={62} priority />
        {children}
      </article>
    </main>
  );
}
