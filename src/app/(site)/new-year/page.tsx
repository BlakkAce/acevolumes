import type { Metadata } from "next";
import { MagneticLink } from "@/components/magnetic-link";
import { Reveal } from "@/components/reveal";
import { FOUNDER } from "@/lib/founder";
import { SITE } from "@/lib/seo";

const TITLE = "Happy New Year 2027";
const DESCRIPTION =
  "A New Year message from AceVolumes: thank you for 2026, and our best wishes to you, your people and your business for 2027.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE}/new-year` },
  openGraph: {
    title: `${TITLE} from AceVolumes`,
    description: DESCRIPTION,
    url: `${SITE}/new-year`,
    type: "website",
    siteName: "AceVolumes",
  },
  twitter: {
    card: "summary_large_image",
    title: `${TITLE} from AceVolumes`,
    description: DESCRIPTION,
  },
};

const WA = `https://wa.me/${FOUNDER.whatsapp}?text=${encodeURIComponent("Happy New Year AceVolumes! I'd like to talk about a project for 2027.")}`;

const RAYS = 40;

/** The zero in 2027: a firework whose dark centre reads as the counter. */
function BurstZero() {
  return (
    <svg
      viewBox="-100 -100 200 200"
      className="ml-[0.05em] mr-[0.03em] h-[0.76em] w-[0.76em] shrink-0 overflow-visible"
      fill="none"
      strokeLinecap="round"
    >
      {Array.from({ length: RAYS }, (_, i) => {
        const long = i % 2 === 0;
        return (
          <g key={i} transform={`rotate(${(i * 360) / RAYS})`}>
            <g className="ny-ray" style={{ animationDelay: `${500 + (i % 5) * 45}ms` }}>
              <line
                y1={-40}
                y2={long ? -82 : -68}
                stroke={long ? "#f0c987" : "#d9a54c"}
                strokeWidth={long ? 5 : 3.5}
              />
              {long && <circle cy={-95} r={3} fill="#f6efe3" />}
            </g>
          </g>
        );
      })}
    </svg>
  );
}

export default function NewYearPage() {
  return (
    <>
      <section className="flex min-h-[calc(100dvh-122px)] flex-col justify-between gap-12 overflow-hidden bg-[#15130f] text-[#f6efe3] sm:min-h-[calc(100dvh-73px)]">
        <p
          className="anim-enter mx-auto w-full max-w-[1600px] px-5 pt-8 text-[17px] text-[#d8cdb9] md:px-8 md:pt-10"
        >
          1 January 2027, from all of us at AceVolumes
        </p>
        <h1
          aria-label="Happy New Year 2027"
          className="mx-auto w-full max-w-[1600px] px-5 pb-10 font-display md:px-8 md:pb-12"
        >
          <span
            aria-hidden
            className="anim-enter block text-[clamp(2.6rem,7vw,7rem)] leading-[0.95]"
            style={{ animationDelay: "120ms" }}
          >
            Happy New Year
          </span>
          <span
            aria-hidden
            className="anim-enter -ml-[0.04em] mt-[0.06em] flex flex-col text-[min(62vw,34dvh)] leading-[0.84] tracking-[-0.05em] sm:flex-row sm:items-center sm:text-[min(37vw,62dvh,40rem)]"
            style={{ animationDelay: "240ms" }}
          >
            <span className="flex items-center">
              2<BurstZero />
            </span>
            <span>27</span>
          </span>
        </h1>
      </section>

      <section className="mx-auto grid w-full max-w-[1600px] gap-10 px-5 py-20 md:grid-cols-12 md:px-8 md:py-32">
        <Reveal className="md:col-span-6">
          <h2 className="max-w-[12ch] font-display text-[clamp(2.6rem,6vw,5.4rem)] leading-[0.95]">
            Thank you for <span className="text-[var(--gold)]">2026.</span>
          </h2>
        </Reveal>
        <div className="md:col-span-6 lg:col-span-5 lg:col-start-8">
          <Reveal className="space-y-5 text-pretty text-[18px] leading-relaxed">
            <p>
              To every client who trusted us with a launch, and everyone who
              passed our name to a friend: thank you. You are the reason we get
              to do this work.
            </p>
            <p>
              Our promise for 2027 is the one we have always made. A plan, a
              fixed price, a delivery date, and work we are willing to put our
              name on.
            </p>
            <p>
              We hope the year is good to you, your people and your business.
            </p>
            <p className="font-display text-[20px]">The AceVolumes team</p>
          </Reveal>
        </div>
      </section>

      <section className="border-t hairline bg-[var(--bg-2)]">
        <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-10 px-5 py-20 md:px-8 md:py-24 lg:flex-row lg:items-end lg:justify-between">
          <Reveal>
            <h2 className="max-w-[16ch] font-display text-[clamp(2.2rem,4.6vw,4rem)] leading-[0.98]">
              What are you building this year?
            </h2>
            <p className="mt-5 max-w-[46ch] text-[17px] leading-relaxed muted">
              Send us a paragraph about it. You get a real plan back within one
              working day.
            </p>
          </Reveal>
          <div className="flex flex-wrap items-center gap-4">
            <MagneticLink href="/contact" className="glow">
              Start a project
            </MagneticLink>
            <MagneticLink href={WA} variant="outline" external>
              WhatsApp us
            </MagneticLink>
          </div>
        </div>
      </section>
    </>
  );
}
