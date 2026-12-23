"use client";

import { useRef, useSyncExternalStore } from "react";
import { useInView, useReducedMotion } from "motion/react";
import { PROOF, type ProofViz } from "@/lib/content";
import { EASE } from "@/lib/motion-tokens";

/**
 * "Studio record": proof you can see. The numbers are fixed and readable
 * from the first frame; each one draws a small graphic built from its own
 * figure, in the brand's amplitude language (a bar per year, a dot per
 * project, a before/after lift). Nothing moves across the screen: the
 * graphics only light up in place, once, when the band arrives.
 * Under reduced motion every graphic is simply shown complete.
 */
export function RecordBand() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.35 });
  const reduce = useReducedMotion();
  const on = inView || !!reduce;

  return (
    <section aria-label="Studio record" className="border-b hairline">
      <div
        ref={ref}
        className="mx-auto grid w-full max-w-[1400px] gap-x-8 gap-y-12 px-5 py-16 sm:grid-cols-2 md:px-8 lg:grid-cols-4"
      >
        {PROOF.map((p, i) => (
          <div key={p.label}>
            <p className="font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-none text-[var(--gold)] text-glow">
              {p.display}
            </p>
            <div className="mt-5" aria-hidden="true">
              <Viz viz={p.viz} on={on} instant={!!reduce} start={i * 0.12} />
            </div>
            <p className="mt-4 max-w-[22ch] text-[14.5px] leading-snug muted">{p.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

const noSubscribe = () => () => {};
const thisYear = () => new Date().getFullYear();
const PRERENDER_YEAR = 2026;

const ease = `cubic-bezier(${EASE.join(",")})`;

function Viz({
  viz,
  on,
  instant,
  start,
}: {
  viz: ProofViz;
  on: boolean;
  instant: boolean;
  start: number;
}) {
  if (viz.kind === "years") return <Years from={viz.from} on={on} instant={instant} start={start} />;
  if (viz.kind === "dots") return <Dots count={viz.count} on={on} instant={instant} start={start} />;
  return <Lift percent={viz.percent} on={on} instant={instant} start={start} />;
}

/** One bar per year since `from`, rising like the amplitude mark. */
function Years({ from, on, instant, start }: { from: number; on: boolean; instant: boolean; start: number }) {
  // Server and hydration render a fixed year so the markup always matches;
  // the browser then swaps in the visitor's current year.
  const now = Math.max(from, useSyncExternalStore(noSubscribe, thisYear, () => PRERENDER_YEAR));
  const n = now - from + 1;

  return (
    <div className="flex h-14 max-w-[240px] items-end gap-[3px]">
      {Array.from({ length: n }, (_, k) => (
        <span
          key={k}
          className="flex-1 rounded-[2px]"
          style={{
            height: `${28 + (72 * k) / Math.max(n - 1, 1)}%`,
            background: on ? "var(--gold)" : "var(--hairline)",
            transition: instant ? "none" : `background-color 300ms ${ease}`,
            transitionDelay: instant ? "0s" : `${start + k * 0.07}s`,
          }}
        />
      ))}
    </div>
  );
}

/** A dot per project, filling row by row. */
function Dots({ count, on, instant, start }: { count: number; on: boolean; instant: boolean; start: number }) {
  return (
    <div className="grid max-w-[240px] grid-cols-[repeat(20,minmax(0,1fr))] gap-[3px]">
      {Array.from({ length: count }, (_, k) => (
        <span
          key={k}
          className="aspect-square rounded-full"
          style={{
            background: on ? "var(--accent)" : "var(--hairline)",
            transition: instant ? "none" : `background-color 250ms ${ease}`,
            transitionDelay: instant ? "0s" : `${start + Math.floor(k / 20) * 0.12 + (k % 20) * 0.012}s`,
          }}
        />
      ))}
    </div>
  );
}

/** Before and after: the after bar grows to show the lift over the before. */
function Lift({ percent, on, instant, start }: { percent: number; on: boolean; instant: boolean; start: number }) {
  const before = (100 / (100 + percent)) * 100;
  const row = "grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-2";
  const track = "relative h-3 overflow-hidden rounded-[3px] bg-[var(--hairline)]";

  return (
    <div className="grid max-w-[240px] gap-1.5 font-mono text-[12px] muted">
      <div className={row}>
        <span>Before</span>
        <span className={track}>
          <span className="absolute inset-y-0 left-0 bg-[var(--fg-muted)]" style={{ width: `${before}%` }} />
        </span>
      </div>
      <div className={row}>
        <span>After</span>
        <span className={track}>
          <span
            className="absolute inset-y-0 left-0 origin-left bg-[var(--gold)]"
            style={{
              width: "100%",
              transform: `scaleX(${on ? 1 : before / 100})`,
              transition: instant ? "none" : `transform 1.1s ${ease}`,
              transitionDelay: instant ? "0s" : `${start + 0.2}s`,
            }}
          />
        </span>
      </div>
    </div>
  );
}
