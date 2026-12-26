"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { ArrowUpRight, X } from "@phosphor-icons/react/dist/ssr";
import { useReducedMotion } from "motion/react";
import { FOUNDER } from "@/lib/founder";

const OPEN_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

/**
 * A quiet founder credit that magnifies into a card. The card is a native
 * modal dialog, so focus, Escape and the backdrop behave without extra code;
 * it grows out of the spot that was clicked.
 */
export function FounderCard({ className = "" }: { className?: string }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const reduce = useReducedMotion();
  const linkedin = FOUNDER.links.find((l) => l.label === "LinkedIn");

  function open() {
    const d = dialog.current;
    const t = trigger.current;
    if (!d || !t || d.open) return;
    d.showModal();
    if (reduce) return;
    const from = t.getBoundingClientRect();
    const to = d.getBoundingClientRect();
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    d.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width})`, opacity: 0.4 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 480, easing: OPEN_EASE },
    );
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        className={`group inline-flex cursor-pointer items-center gap-3 rounded-full py-1 pr-3 text-left text-[14px] text-[var(--fg-muted)] transition-colors duration-300 hover:text-[var(--fg)] ${className}`}
      >
        <Image
          src={FOUNDER.photo}
          alt=""
          width={40}
          height={40}
          className="h-10 w-10 rounded-full object-cover opacity-60 grayscale transition duration-300 group-hover:scale-110 group-hover:opacity-100 group-hover:grayscale-0 group-focus-visible:opacity-100 group-focus-visible:grayscale-0"
        />
        Meet the founder
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="founder-card-name"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        className="m-auto w-[min(92vw,26rem)] overflow-hidden rounded-3xl bg-[var(--bg)] p-0 text-[var(--fg)] shadow-[0_40px_120px_-30px_rgba(21,19,15,0.55)] backdrop:bg-[rgba(21,19,15,0.55)]"
      >
        <div className="relative">
          <Image
            src={FOUNDER.photo}
            alt={FOUNDER.photoAlt}
            width={832}
            height={832}
            sizes="(max-width: 450px) 92vw, 26rem"
            className="aspect-[5/4] w-full object-cover object-[50%_25%]"
          />
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            aria-label="Close"
            className="absolute right-4 top-4 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[var(--bg)] text-[var(--fg)] transition-colors hover:bg-[var(--fg)] hover:text-[var(--bg)]"
          >
            <X size={18} weight="bold" />
          </button>
          <div className="p-7">
            <p id="founder-card-name" className="font-display text-[1.9rem]">
              {FOUNDER.name}
            </p>
            <p className="mt-2 text-[15px] muted">
              {FOUNDER.role} · {FOUNDER.location}
            </p>
            <p className="mt-5 text-[16px] leading-relaxed">
              David founded AceVolumes in 2016. The studio has since grown from
              brand work in Lagos to websites, stores and mortgage software for
              clients across the United States.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/founder"
                className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-3 text-[15px] font-semibold text-[var(--accent-fg)]"
              >
                Read the story
              </Link>
              {linkedin && (
                <a
                  href={linkedin.href}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-2 rounded-full border hairline px-5 py-3 text-[15px] font-semibold transition-colors hover:border-[var(--fg)]"
                >
                  LinkedIn
                  <ArrowUpRight size={15} weight="bold" />
                </a>
              )}
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
