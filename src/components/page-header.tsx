import { KineticHeading } from "@/components/kinetic-heading";
import { Reveal } from "@/components/reveal";
import { ShaderField } from "@/components/shader-field";

type PageHeaderProps = {
  eyebrow: string;
  title: string;
  intro?: string;
  /** Wider measure for long editorial titles. */
  wide?: boolean;
};

/** Inner-page opener: the homepage hero's field and poster type, shorter. */
export function PageHeader({ eyebrow, title, intro, wide = false }: PageHeaderProps) {
  return (
    <header
      className="relative isolate overflow-hidden border-b hairline"
      style={{
        background: "radial-gradient(120% 80% at 70% 20%, #f6ead2 0%, #faf6ee 45%, #fbf9f5 100%)",
      }}
    >
      <ShaderField />
      <div className="relative mx-auto w-full max-w-[1600px] px-5 pb-16 pt-14 md:px-8 md:pb-24 md:pt-20">
        <Reveal>
          <p className="text-[15px] font-semibold text-[var(--gold)]">{eyebrow}</p>
        </Reveal>
        <KineticHeading
          as="h1"
          text={title}
          className={`mt-6 font-display leading-[0.92] ${
            wide
              ? "max-w-[24ch] text-[clamp(2.4rem,5.4vw,5rem)]"
              : "max-w-[15ch] text-[clamp(2.9rem,8vw,7.5rem)]"
          }`}
        />
        {intro && (
          <Reveal delay={0.12} className="mt-8 max-w-[54ch] text-[17px] leading-relaxed md:text-[19px]">
            {intro}
          </Reveal>
        )}
      </div>
    </header>
  );
}
