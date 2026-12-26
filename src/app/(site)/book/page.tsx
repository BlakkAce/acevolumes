import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { dbConfigured } from "@/lib/db";
import { openTimes } from "@/lib/studio/bookings";
import { BookingForm } from "./booking-form";

export const metadata: Metadata = {
  title: "Book a call",
  description: "Pick a time to talk with AceVolumes about your project.",
  alternates: { canonical: "/book" },
};

export default async function BookPage() {
  await connection();
  const open = dbConfigured() ? await openTimes().catch(() => null) : null;
  return (
    <>
      <PageHeader eyebrow="Book a call" title="Let's talk it through" intro="Pick a time that suits you. Tell us what you need and we will come prepared." />
      <section className="mx-auto w-full max-w-[1600px] px-5 py-16 md:px-8 md:py-24">
        {open?.slots.length ? (
          <BookingForm slots={open.slots} minutes={open.hours.lengthMinutes} />
        ) : (
          <p className="max-w-[54ch] text-[19px] leading-relaxed">
            There are no open times right now.{" "}
            <Link href="/contact" className="font-semibold underline underline-offset-4">Send us a message</Link> and we will find one with you.
          </p>
        )}
      </section>
    </>
  );
}
