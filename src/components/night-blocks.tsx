"use client";

import Link from "next/link";
import { useRef } from "react";
import {
  type MotionValue,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { SCROLL_SPRING } from "@/lib/motion-tokens";

/** Tracks the pointer inside a .spotlight card as CSS vars (no re-renders). */
function onSpot(e: React.PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
}

export function SpotlightCard({
  href,
  className = "",
  children,
}: {
  href?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const cls = `spotlight glass group block overflow-hidden rounded-3xl transition-[border-color,transform] duration-500 ease-[var(--ease-out-expo)] hover:-translate-y-1 hover:border-[var(--gold)]/40 ${className}`;
  if (href) {
    return (
      <Link href={href} onPointerMove={onSpot} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <div onPointerMove={onSpot} className={cls}>
      {children}
    </div>
  );
}

export function CardArrow() {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border hairline transition-all duration-500 ease-[var(--ease-out-expo)] group-hover:rotate-45 group-hover:border-[var(--gold)] group-hover:bg-[var(--gold)] group-hover:text-[var(--accent-fg)]">
      <ArrowUpRight size={16} weight="bold" />
    </span>
  );
}

/**
 * Oversized line of type that slides sideways as the page scrolls past it.
 * Motion motive: rhythm between sections, a poster moment with no reading load.
 */
export function ScrollBanner({
  text,
  direction = 1,
  outline = false,
}: {
  text: string;
  direction?: 1 | -1;
  outline?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const x = useSpring(
    useTransform(scrollYProgress, [0, 1], direction === 1 ? ["5%", "-35%"] : ["-35%", "5%"]),
    SCROLL_SPRING,
  );
  return (
    <div ref={ref} aria-hidden className="overflow-hidden py-4">
      <motion.p
        style={reduce ? undefined : { x }}
        className={`whitespace-nowrap font-display text-[clamp(4rem,14vw,15rem)] leading-[0.9] tracking-[-0.05em] ${
          outline ? "text-outline" : "text-[var(--fg)]"
        }`}
      >
        {`${text} · ${text} · ${text}`}
      </motion.p>
    </div>
  );
}

/**
 * The five project stages on a vertical rail that fills with gold as you
 * scroll through them. Each step lights up when the fill reaches it.
 */
export function ProcessRail({ steps }: { steps: { name: string; body: string }[] }) {
  const ref = useRef<HTMLOListElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 70%", "end 60%"] });
  const fill = useSpring(scrollYProgress, SCROLL_SPRING);

  return (
    <ol ref={ref} className="relative">
      <span aria-hidden className="absolute bottom-0 left-[1.15rem] top-0 w-px bg-[var(--hairline)] md:left-[1.65rem]" />
      <motion.span
        aria-hidden
        style={reduce ? { scaleY: 1 } : { scaleY: fill }}
        className="absolute bottom-0 left-[1.15rem] top-0 w-px origin-top bg-gradient-to-b from-[var(--gold)] to-[var(--gold)]/30 shadow-[0_0_14px_rgba(217,165,76,0.55)] md:left-[1.65rem]"
      />
      {steps.map((s, i) => (
        <ProcessStep key={s.name} i={i} total={steps.length} step={s} progress={fill} reduce={!!reduce} />
      ))}
    </ol>
  );
}

function ProcessStep({
  i,
  total,
  step,
  progress,
  reduce,
}: {
  i: number;
  total: number;
  step: { name: string; body: string };
  progress: MotionValue<number>;
  reduce: boolean;
}) {
  const at = i / total;
  const lit = useTransform(progress, [at, at + 0.08], [0.8, 1]);
  const dot = useTransform(progress, [at, at + 0.08], ["rgba(217,165,76,0)", "rgba(217,165,76,1)"]);
  return (
    <li className="relative grid grid-cols-[2.3rem_1fr] gap-5 pb-14 last:pb-0 md:grid-cols-[3.3rem_1fr] md:gap-10">
      <motion.span
        style={reduce ? undefined : { backgroundColor: dot }}
        className="relative z-10 mt-1 flex h-[2.3rem] w-[2.3rem] items-center justify-center rounded-full border border-[var(--gold)]/60 bg-[var(--bg)] font-mono text-[13.5px] text-[var(--fg)] md:h-[3.3rem] md:w-[3.3rem] md:text-[13.5px]"
      >
        0{i + 1}
      </motion.span>
      <motion.div style={reduce ? undefined : { opacity: lit }}>
        <h3 className="font-display text-[clamp(2rem,4.6vw,3.6rem)] leading-none">{step.name}</h3>
        <p className="mt-4 max-w-[52ch] text-[16px] leading-relaxed muted">{step.body}</p>
      </motion.div>
    </li>
  );
}
