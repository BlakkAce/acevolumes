"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { FounderCard } from "@/components/founder-card";
import { ShaderField } from "@/components/shader-field";
import { useMediaQuery } from "@/components/use-media-query";

const Hero3D = dynamic(() => import("@/components/hero-3d").then((m) => m.Hero3D), {
  ssr: false,
  loading: () => null,
});
import { MagneticLink } from "@/components/magnetic-link";
import { ClientMarquee } from "@/components/client-marquee";
import { SCROLL_SPRING } from "@/lib/motion-tokens";
import { FOUNDER } from "@/lib/founder";

/** Short on purpose: the rotating word sits at poster size. */
const ROTATE = ["Websites", "Stores", "Brands", "Funnels", "Apps"];

function RotatingWord() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setI((v) => (v + 1) % ROTATE.length), 2200);
    return () => clearInterval(t);
  }, [reduce]);
  return (
    <span className="relative inline-flex overflow-hidden pb-[0.2em] -mb-[0.14em] align-bottom">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={ROTATE[i]}
          initial={reduce ? false : { y: "105%", rotateX: -60, opacity: 0 }}
          animate={{ y: 0, rotateX: 0, opacity: 1 }}
          exit={reduce ? undefined : { y: "-105%", rotateX: 60, opacity: 0 }}
          transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
          className="text-sheen inline-block origin-bottom"
        >
          {ROTATE[i]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function Line({ children, delay }: { children: React.ReactNode; delay: number }) {
  return (
    <span className="kinetic-slot block">
      <span className="kinetic-word block" style={{ animationDelay: `${delay}ms` }}>
        {children}
      </span>
    </span>
  );
}

const WA = `https://wa.me/${FOUNDER.whatsapp}?text=${encodeURIComponent("Hi AceVolumes, I'd like to discuss a project.")}`;

/**
 * Poster-scale hero on a live shader field (warm light, gold veins). The headline fills the width,
 * the middle word cycles through what the studio builds, and the whole
 * composition scales back and dims as you scroll into the page. From lg up the
 * headline also scales with the window height, so the nav, hero and client
 * strip share the first screen (358px is everything except the
 * headline, 422px while the paragraph wraps to five lines below xl).
 */
export function HeroNight() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const scale = useSpring(useTransform(scrollYProgress, [0, 1], [1, 0.9]), SCROLL_SPRING);
  const y = useSpring(useTransform(scrollYProgress, [0, 1], [0, -120]), SCROLL_SPRING);
  const fade = useTransform(scrollYProgress, [0.05, 0.6], [1, 0]);
  const fine = useMediaQuery("(pointer: fine)");
  const wide = useMediaQuery("(min-width: 1024px)");

  return (
    <section
      ref={ref}
      className="relative isolate flex min-h-[calc(100dvh-73px)] flex-col overflow-hidden"
      style={{
        background:
          "radial-gradient(120% 80% at 70% 20%, #f6ead2 0%, #faf6ee 45%, #fbf9f5 100%)",
      }}
    >
      <ShaderField />
      {fine && wide && !reduce && (
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-[-8%] w-[62%]">
          <Hero3D target={ref} color={0xb98226} />
        </div>
      )}
      {/* Fine grid lines for a technical, measured feel. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #15130f 1px, transparent 1px), linear-gradient(to bottom, #15130f 1px, transparent 1px)",
          backgroundSize: "96px 96px",
          maskImage: "radial-gradient(ellipse at 50% 40%, black 20%, transparent 75%)",
          WebkitMaskImage: "radial-gradient(ellipse at 50% 40%, black 20%, transparent 75%)",
        }}
      />

      <motion.div
        style={reduce ? undefined : { scale, y, opacity: fade }}
        className="relative mx-auto flex w-full max-w-[1600px] flex-1 flex-col justify-between gap-12 px-5 pb-10 pt-8 md:px-8 md:pt-10 lg:gap-6 lg:py-6"
      >
        <div
          className="anim-enter flex flex-wrap items-center justify-between gap-4 font-mono text-[13.5px] uppercase tracking-[0.16em] text-[var(--fg-muted)]"
          style={{ animationDelay: "60ms" }}
        >
          <span className="flex items-center gap-2.5">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--gold)] opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--gold)]" />
            </span>
            Digital studio · Lagos to the US · Est. 2016
          </span>
          <span className="hidden sm:inline">[ 100+ launches ]</span>
        </div>

        <h1
          aria-label="We build websites, stores, brands, funnels and apps that win clients."
          className="font-display text-[clamp(4rem,10.5vw,12rem)] lg:text-[min(10.5vw,12rem,max(3.5rem,calc((100dvh_-_422px)/3.08)))] xl:text-[min(10.5vw,12rem,max(3.5rem,calc((100dvh_-_358px)/3.08)))] leading-[0.84] tracking-[-0.055em]"
        >
          <span aria-hidden>
            <Line delay={120}>We build</Line>
            <span className="block">
              <RotatingWord />
            </span>
            <Line delay={260}>
              that win.
            </Line>
          </span>
        </h1>

        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:gap-10">
          <p
            className="anim-enter max-w-[46ch] text-[17px] leading-relaxed text-[var(--fg)] md:text-[19px] lg:mr-auto"
            style={{ animationDelay: "420ms" }}
          >
            Websites, online stores, brands, marketing and custom software
            for mortgage teams and ambitious businesses. Fixed price up
            front. First preview in 10 days.
          </p>
          <div
            className="anim-enter flex shrink-0 flex-wrap items-center gap-4"
            style={{ animationDelay: "540ms" }}
          >
            <MagneticLink href="/contact" className="glow">
              Start a project
            </MagneticLink>
            <MagneticLink href={WA} variant="outline" external>
              WhatsApp us
            </MagneticLink>
          </div>
          <div className="anim-enter shrink-0" style={{ animationDelay: "680ms" }}>
            <FounderCard />
          </div>
        </div>
      </motion.div>

      <ClientMarquee />
    </section>
  );
}
