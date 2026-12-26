import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { POSTS } from "@/lib/blog";

export const metadata: Metadata = {
  title: { absolute: "Blog — AceVolumes" },
  description:
    "Answer-first guides on websites that win clients: lender site checklists, conversion fixes, honest pricing. From the AceVolumes studio in Lagos.",
  alternates: { canonical: "/blog" },
};

function fmt(d: string): string {
  return new Date(`${d}T12:00:00Z`).toUTCString().slice(5, 16);
}

export default function BlogIndex() {
  return (
    <>
      <PageHeader
        eyebrow="Blog"
        title="Straight answers about websites that win clients."
        intro="Every guide opens with the direct answer, then goes into the detail."
        wide
      />
      <div className="mx-auto grid w-full max-w-[1600px] gap-5 px-5 py-16 md:px-8 md:py-24 md:grid-cols-2 lg:grid-cols-3">
        {POSTS.map((p) => (
          <Link
            key={p.slug}
            href={`/blog/${p.slug}`}
            className="glass group flex flex-col rounded-3xl p-7 transition-transform hover:-translate-y-1"
          >
            <p className="text-[14px] muted">
              {fmt(p.date)}
            </p>
            <h2 className="mt-3 font-display text-xl leading-snug group-hover:text-[var(--gold)]">
              {p.title}
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed muted">{p.description.slice(0, 120)}…</p>
            <span className="mt-5 text-[15px] font-semibold" style={{ color: "var(--gold)" }}>
              Read the guide →
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
