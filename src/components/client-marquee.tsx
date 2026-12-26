"use client";

import Image from "next/image";
import Link from "next/link";
import { CLIENTS } from "@/lib/content";

function ClientMark({ c, tabbable }: { c: (typeof CLIENTS)[number]; tabbable: boolean }) {
  const cls = "group flex shrink-0 items-center px-8 md:px-12";
  const inner = c.logo ? (
    <Image
      src={c.logo}
      alt={tabbable ? `${c.name} logo` : ""}
      width={c.logoW ?? 160}
      height={c.logoH ?? 40}
      sizes="150px"
      loading="lazy"
      className="h-7 w-auto max-w-[140px] object-contain brightness-0 opacity-80 transition-opacity duration-300 group-hover:opacity-100 md:h-8"
    />
  ) : (
    <span className="font-display whitespace-nowrap text-[1.2rem] text-[var(--fg)] opacity-80 transition-opacity duration-300 group-hover:opacity-100">
      {c.name}
    </span>
  );
  const a11y = tabbable ? { "aria-label": c.name } : { tabIndex: -1, "aria-hidden": true as const };
  return c.internal ? (
    <Link href={c.href} className={cls} {...a11y}>
      {inner}
    </Link>
  ) : (
    <a href={c.href} target="_blank" rel="noopener noreferrer" className={cls} {...a11y}>
      {inner}
    </a>
  );
}

/**
 * Studio-theme variant: client marks on an endless, pausable drift with soft
 * edge fades. The list renders twice so the loop is seamless; only the first
 * copy is reachable by keyboard and screen readers.
 */
export function ClientMarquee() {
  return (
    <div className="relative border-t hairline bg-[var(--bg)]/40 backdrop-blur-sm">
      <div className="flex items-center">
        <p className="hidden shrink-0 border-r hairline px-5 py-6 font-mono text-[13.5px] uppercase tracking-[0.1em] text-[var(--gold)] md:block md:px-8">
          Trusted by
        </p>
        <div
          className="marquee relative flex-1 overflow-hidden py-5"
          style={{
            maskImage: "linear-gradient(90deg, transparent, black 8%, black 92%, transparent)",
            WebkitMaskImage: "linear-gradient(90deg, transparent, black 8%, black 92%, transparent)",
          }}
        >
          <div className="marquee-track flex w-max items-center" style={{ ["--marquee-dur" as string]: "38s" }}>
            {CLIENTS.map((c) => (
              <ClientMark key={c.name} c={c} tabbable />
            ))}
            {CLIENTS.map((c) => (
              <ClientMark key={`${c.name}-dup`} c={c} tabbable={false} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * "Worked with": a static strip of real client marks, placed at the bottom of
 * the hero so it is on screen the moment the page loads. No autoplay, no
 * drift - proof should sit still and be read, not perform.
 * Marks render monochrome (brightness-0, inverted in dark) so mixed source
 * artwork reads as one considered band in both themes; hover restores ink.
 */
export function ClientStrip() {
  return (
    <div className="relative border-t hairline">
      <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-x-8 gap-y-4 px-5 py-5 md:px-8">
        <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-[var(--gold)]">
          Worked with
        </p>
        {CLIENTS.map((c) => {
          const linkCls = "group flex shrink-0 items-center";
          const inner = c.logo ? (
            <Image
              src={c.logo}
              alt={`${c.name} logo`}
              width={c.logoW ?? 160}
              height={c.logoH ?? 40}
              sizes="150px"
              loading="lazy"
              className="h-7 w-auto max-w-[150px] object-contain brightness-0 opacity-60 transition-opacity duration-300 group-hover:opacity-100 md:h-8"
            />
          ) : (
            <span className="font-display whitespace-nowrap text-[1.15rem] text-[var(--fg)] opacity-60 transition-opacity duration-300 group-hover:opacity-100">
              {c.name}
            </span>
          );
          return c.internal ? (
            <Link key={c.name} href={c.href} aria-label={c.name} className={linkCls}>
              {inner}
            </Link>
          ) : (
            <a
              key={c.name}
              href={c.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={c.name}
              className={linkCls}
            >
              {inner}
            </a>
          );
        })}
      </div>
    </div>
  );
}
