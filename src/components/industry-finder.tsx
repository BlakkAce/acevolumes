"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Plus } from "@phosphor-icons/react/dist/ssr";
import { useMediaQuery } from "@/components/use-media-query";
import { PROJECTS } from "@/lib/content";

type Industry = {
  name: string;
  /** What we fix for them, in one line. */
  line: string;
  clients: string;
  /** Case study that stands as the proof. */
  slug: string;
  /** Shown instead of a screenshot when the work is a private system. */
  facts?: string[];
};

const INDUSTRIES: Industry[] = [
  {
    name: "Mortgage & real estate",
    line: "Turn rate-shoppers into pre-qualified applicants.",
    clients: "InstaFi, Excel Realty, The Tab Team, Harris Capital",
    slug: "instafi-home-loans",
  },
  {
    name: "Mortgage technology",
    line: "Run every loan in one system, not across spreadsheets.",
    clients: "HCMG Command",
    slug: "hcmg-command",
    facts: [
      "Loan pipeline with stages and assignments",
      "Borrower applications with MISMO 3.4 export",
      "CRM and activity tracking",
      "ARIVE integration pathways",
    ],
  },
  {
    name: "E-commerce",
    line: "Guide first-time shoppers to the right product.",
    clients: "TrueTerra Oils",
    slug: "trueterra-oils",
  },
  {
    name: "Any other business",
    line: "Give every audience one place to find you, book and buy.",
    clients: "Jason Samuels Smith, Top Trading Discounts",
    slug: "jason-samuels-smith",
  },
];

/** Long enough that crossing a row on the way to the preview doesn't switch it. */
const HOVER_INTENT_MS = 110;

function Proof({ item }: { item: Industry }) {
  const project = PROJECTS.find((p) => p.slug === item.slug);
  if (!project) return null;
  return (
    <div className="overflow-hidden rounded-3xl border hairline bg-[var(--bg)]">
      {item.facts ? (
        <div className="flex aspect-[1280/760] flex-col justify-center bg-[var(--fg)] px-6 text-[var(--bg)] sm:px-12">
          <ul>
            {item.facts.map((f) => (
              <li
                key={f}
                className="border-b border-white/15 py-2.5 text-[14px] leading-snug last:border-b-0 sm:py-4 sm:text-[17px]"
              >
                {f}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="relative aspect-[1280/760]">
          <Image
            src={project.image}
            alt={`The ${project.client} website`}
            fill
            sizes="(max-width: 1023px) 92vw, 52vw"
            className="object-cover object-top"
          />
        </div>
      )}
      <Link
        href={`/work/${item.slug}`}
        className="group flex items-center justify-between gap-6 border-t hairline px-6 py-5 transition-colors hover:text-[var(--gold)] sm:px-8"
      >
        <span className="font-display text-[1.15rem] leading-tight">
          See the {project.client} case study
        </span>
        <ArrowUpRight
          size={20}
          weight="bold"
          className="shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
        />
      </Link>
    </div>
  );
}

/**
 * Every industry is readable at once. On wide screens the rows drive one
 * preview beside them (hover or click); on small screens each row opens in
 * place, independently, so nothing above the tapped row moves.
 */
export function IndustryFinder() {
  const wide = useMediaQuery("(min-width: 1024px)");
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState<number[]>([0]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function choose(i: number) {
    clearTimeout(timer.current);
    if (wide) setActive(i);
    else setOpen((o) => (o.includes(i) ? o.filter((n) => n !== i) : [...o, i]));
  }

  return (
    <section id="industries" aria-labelledby="industries-heading" className="border-y hairline bg-[var(--bg-2)]">
      <div className="mx-auto w-full max-w-[1600px] px-5 py-20 md:px-8 md:py-28">
        <h2
          id="industries-heading"
          className="font-display text-[clamp(2.6rem,6.5vw,6rem)] leading-[0.92]"
        >
          Find your industry.
        </h2>

        <div className="mt-12 grid items-start gap-12 lg:grid-cols-12 lg:gap-14">
          <ul className="border-t hairline lg:col-span-6">
            {INDUSTRIES.map((item, i) => {
              const on = wide ? active === i : open.includes(i);
              return (
                <li key={item.slug} className="border-b hairline">
                    <button
                      type="button"
                      aria-expanded={on}
                      aria-controls={wide ? "industry-preview" : `industry-${i}`}
                      onClick={() => choose(i)}
                      onPointerEnter={(e) => {
                        if (!wide || e.pointerType !== "mouse") return;
                        clearTimeout(timer.current);
                        timer.current = setTimeout(() => setActive(i), HOVER_INTENT_MS);
                      }}
                      onPointerLeave={() => clearTimeout(timer.current)}
                      className="flex w-full cursor-pointer items-start justify-between gap-6 py-6 text-left lg:py-7"
                    >
                      <span>
                        <span
                          className={`block font-display text-[clamp(1.65rem,3vw,2.7rem)] leading-[1.02] transition-colors duration-300 ${
                            on ? "text-[var(--gold)]" : ""
                          }`}
                        >
                          {item.name}
                        </span>
                        <span className="mt-2.5 block text-[16px] leading-relaxed">{item.line}</span>
                        <span className="mt-1 block text-[14px] leading-relaxed muted">{item.clients}</span>
                      </span>
                      <Plus
                        size={22}
                        aria-hidden
                        className={`mt-1.5 shrink-0 transition-transform duration-300 lg:hidden ${on ? "rotate-45" : ""}`}
                      />
                    </button>
                  <div id={`industry-${i}`} className={open.includes(i) ? "pb-7 lg:hidden" : "hidden"}>
                    <Proof item={item} />
                  </div>
                </li>
              );
            })}
          </ul>

          <div id="industry-preview" className="hidden lg:sticky lg:top-28 lg:col-span-6 lg:block">
            <div key={active} className="page-enter">
              <Proof item={INDUSTRIES[active]} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
