import Link from "next/link";
import type { Metadata } from "next";
import { JsonLd } from "@/components/json-ld";
import { organizationLd, websiteLd } from "@/lib/seo";
import { FOUNDER } from "@/lib/founder";
import { CountUp } from "@/components/count-up";
import { HeroNight } from "@/components/hero-night";
import { IndustryFinder } from "@/components/industry-finder";
import { KineticHeading } from "@/components/kinetic-heading";
import { MagneticLink } from "@/components/magnetic-link";
import { Reveal } from "@/components/reveal";
import { WorkStack } from "@/components/work-stack";
import { CardArrow, ProcessRail, ScrollBanner, SpotlightCard } from "@/components/night-blocks";
import { CATALOG, CLIENT_PROOF, PROOF, STEPS, VALUES } from "@/lib/content";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const WA = `https://wa.me/${FOUNDER.whatsapp}?text=${encodeURIComponent("Hi AceVolumes, I'd like to discuss a project.")}`;

function Eyebrow({ n, children }: { n: string; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-3 font-mono text-[13.5px] uppercase tracking-[0.16em] text-[var(--gold)]">
      <span className="text-[var(--fg-muted)]">{n}</span>
      <span className="h-px w-8 bg-[var(--gold)]/50" />
      {children}
    </p>
  );
}

/** Bento placement for the nine catalogue cards on a six-column grid. */
function catalogSpan(i: number, total: number) {
  if (i < 2) return "md:col-span-3 min-h-[260px]";
  if (i === total - 1) return "md:col-span-6";
  return "md:col-span-2 min-h-[230px]";
}

export default function Home() {
  return (
    <>
      <JsonLd data={organizationLd()} />
      <JsonLd data={websiteLd()} />
      <HeroNight />

      {/* The record, as a bento of live numbers. */}
      <section aria-label="Studio record" className="mx-auto w-full max-w-[1600px] px-5 pb-10 pt-24 md:px-8 md:pt-32">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Reveal className="sm:col-span-2 lg:row-span-2">
            <SpotlightCard className="flex h-full flex-col justify-between gap-10 p-8 md:p-10">
              <Eyebrow n="01">The record</Eyebrow>
              <p className="max-w-[18ch] font-display text-[clamp(2rem,3.8vw,3.4rem)] leading-[1.02]">
                Ten years of launches for lenders, brokers and brands
                <span className="text-[var(--gold)]"> across the US.</span>
              </p>
            </SpotlightCard>
          </Reveal>
          {PROOF.map((p, i) => (
            <Reveal
              key={p.label}
              delay={0.06 * (i + 1)}
            >
              <SpotlightCard className="flex h-full flex-col justify-between gap-8 p-7 md:p-8">
                <p className="font-display text-[clamp(3rem,6vw,5.2rem)] leading-none text-sheen">
                  {p.kind === "static" ? (
                    p.display
                  ) : (
                    <CountUp value={p.to} prefix={p.prefix ?? ""} suffix={p.suffix ?? ""} />
                  )}
                </p>
                <p className="max-w-[22ch] text-[14.5px] leading-snug muted">{p.label}</p>
              </SpotlightCard>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Every industry visible at once, each with real client proof. */}
      <div className="pt-16">
        <IndustryFinder />
      </div>

      <ScrollBanner text="Websites · Stores · Brands · Software" outline />

      {/* The catalogue, as a spotlight bento. */}
      <section id="services" className="mx-auto w-full max-w-[1600px] px-5 pb-24 pt-10 md:px-8 md:pb-32">
        <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <div>
            <Eyebrow n="02">What we do</Eyebrow>
            <KineticHeading
              as="h2"
              text="Nine services. One team that ships."
              className="mt-6 max-w-[14ch] font-display text-[clamp(2.6rem,6.5vw,6rem)] leading-[0.92]"
            />
          </div>
          <Reveal delay={0.1} className="max-w-[40ch] text-[17px] leading-relaxed muted">
            Pick what you need. You get one fixed price and one delivery
            date before any work starts.
          </Reveal>
        </div>

        <div className="mt-16 grid gap-4 md:grid-cols-6">
          {CATALOG.map((c, i) => (
            <Reveal key={c.id} delay={(i % 3) * 0.06} className={catalogSpan(i, CATALOG.length)}>
              <SpotlightCard
                href={`/services#${c.id}`}
                className={`flex h-full flex-col justify-between gap-10 p-7 md:p-8 ${
                  i === CATALOG.length - 1 ? "md:flex-row md:items-center" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-6">
                  <span className="font-mono text-[13.5px] text-[var(--gold)]">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {i !== CATALOG.length - 1 && <CardArrow />}
                </div>
                <div className={i === CATALOG.length - 1 ? "flex flex-1 items-center justify-between gap-8" : ""}>
                  <div>
                    <h3
                      className={`font-display leading-[1.02] ${
                        i < 2 ? "text-[clamp(1.8rem,3vw,2.6rem)]" : "text-[clamp(1.4rem,2.2vw,1.9rem)]"
                      }`}
                    >
                      {c.title}
                    </h3>
                    <p className="mt-3 max-w-[44ch] text-[15px] leading-relaxed muted">{c.line}</p>
                  </div>
                  {i === CATALOG.length - 1 && <CardArrow />}
                </div>
              </SpotlightCard>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Selected work as a pinned stack. */}
      <section id="work" className="relative border-t hairline">
        <div className="mx-auto w-full max-w-[1600px] px-5 pt-24 md:px-8 md:pt-32">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div>
              <Eyebrow n="03">Selected work</Eyebrow>
              <KineticHeading
                as="h2"
                text="Live. Selling. Proven."
                className="mt-6 max-w-[14ch] font-display text-[clamp(2.6rem,6.5vw,6rem)] leading-[0.92]"
              />
            </div>
            <Link
              href="/work"
              className="group inline-flex items-center gap-4 font-mono text-[13.5px] uppercase tracking-[0.12em] text-[var(--gold)]"
            >
              All projects
              <CardArrow />
            </Link>
          </div>
        </div>
        <WorkStack />
      </section>

      {/* Process on a rail that fills as you scroll. */}
      <section id="process" className="border-t hairline bg-[var(--bg-2)]" aria-labelledby="process-heading">
        <div className="mx-auto grid w-full max-w-[1600px] gap-14 px-5 py-24 md:grid-cols-12 md:px-8 md:py-36">
          <div className="md:col-span-5">
            <div className="md:sticky md:top-32">
              <Eyebrow n="04">How it runs</Eyebrow>
              <h2
                id="process-heading"
                className="mt-6 font-display text-[clamp(2.6rem,6vw,5.4rem)] leading-[0.92]"
              >
                Five steps.
                <br />
                <span className="text-[var(--gold)]">No surprises.</span>
              </h2>
              <p className="mt-6 max-w-[36ch] text-[16.5px] leading-relaxed muted">
                The price is agreed before step one. You see real progress every
                Friday, not a big reveal at the end.
              </p>
            </div>
          </div>
          <div className="md:col-span-7">
            <ProcessRail steps={STEPS} />
          </div>
        </div>
      </section>

      {/* Proof and reasons, side by side. */}
      <section className="mx-auto w-full max-w-[1600px] px-5 py-24 md:px-8 md:py-36">
        <Eyebrow n="05">Why clients stay</Eyebrow>
        <KineticHeading
          as="h2"
          text="Numbers our clients publish themselves."
          className="mt-6 max-w-[16ch] font-display text-[clamp(2.6rem,6vw,5.4rem)] leading-[0.92]"
        />

        <div className="mt-16 grid gap-4 md:grid-cols-3">
          {CLIENT_PROOF.map((t, i) => (
            <Reveal key={t.client} delay={i * 0.08}>
              <a
                href={t.href}
                target="_blank"
                rel="noreferrer noopener"
                className="spotlight glass group flex h-full flex-col justify-between gap-12 rounded-3xl p-8 transition-colors duration-500 hover:border-[var(--gold)]/40 md:p-10"
              >
                <p className="font-display text-[clamp(3.2rem,6vw,5.6rem)] leading-none text-sheen">
                  {t.value}
                </p>
                <div>
                  <p className="max-w-[30ch] text-[16px] leading-relaxed">{t.label}</p>
                  <p className="mt-4 flex items-center justify-between font-mono text-[13.5px] uppercase tracking-[0.12em] muted">
                    {t.client}
                    <span className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5">↗</span>
                  </p>
                </div>
              </a>
            </Reveal>
          ))}
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {VALUES.map((v, i) => (
            <Reveal key={v.title} delay={i * 0.06}>
              <div className="h-full rounded-3xl border hairline p-8 md:p-10">
                <h3 className="font-display text-[1.45rem]">{v.title}</h3>
                <p className="mt-3 max-w-[42ch] text-[15.5px] leading-relaxed muted">{v.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Closing CTA: a poster. */}
      <section className="relative overflow-hidden border-t hairline">
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-1/2 h-[60vmax] w-[60vmax] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-60 blur-3xl"
          style={{ background: "radial-gradient(circle, rgba(217,165,76,0.20), rgba(217,165,76,0.06) 45%, transparent 70%)" }}
        />
        <ScrollBanner text="Let's build" direction={-1} outline />
        <div className="relative mx-auto flex w-full max-w-[1600px] flex-col items-start gap-12 px-5 pb-28 pt-6 md:px-8 lg:flex-row lg:items-end lg:justify-between">
          <KineticHeading
            as="h2"
            text="Your next launch starts with one message."
            className="max-w-[15ch] font-display text-[clamp(2.6rem,6.5vw,6rem)] leading-[0.92]"
          />
          <Reveal delay={0.1} className="max-w-[42ch] lg:pb-3">
            <p className="text-[17px] leading-relaxed muted">
              Send a paragraph about your business. Within one working day
              you get a real plan back: one fixed price, one delivery date.
              Nothing is owed until you say go.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <MagneticLink href="/contact" className="glow">
                Start a project
              </MagneticLink>
              <MagneticLink href={WA} variant="outline" external>
                WhatsApp us
              </MagneticLink>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
