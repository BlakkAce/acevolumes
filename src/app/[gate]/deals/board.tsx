"use client";

import Link from "next/link";
import { startTransition, useOptimistic, useState } from "react";
import { STAGES, STAGE_LABEL, STAGE_TINT, dealMoney, dealTotals, type Stage } from "@/lib/studio/deals";
import { moveDeal } from "./actions";

export type BoardDeal = {
  id: number;
  title: string;
  client: string;
  stage: Stage;
  value: string | null;
  currency: string;
  nextStep: string | null;
  due: string | null;
  late: boolean;
};

/** Drag a card between columns, or use its "Move to" menu (touch and keyboard). */
export function Board({ deals, base }: { deals: BoardDeal[]; base: string }) {
  const [cards, move] = useOptimistic(deals, (all, m: { id: number; stage: Stage }) =>
    all.map((d) => (d.id === m.id ? { ...d, stage: m.stage } : d)),
  );
  const [over, setOver] = useState<Stage | null>(null);
  const [error, setError] = useState(false);

  function go(id: number, stage: Stage) {
    if (cards.find((d) => d.id === id)?.stage === stage) return;
    setError(false);
    startTransition(async () => {
      move({ id, stage });
      try {
        await moveDeal(id, stage);
      } catch {
        setError(true);
      }
    });
  }

  return (
    <>
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-[#b3321d] px-4 py-3 text-[15px] font-semibold text-white">
          That move was not saved. Refresh the page and try again.
        </p>
      )}
      <div className="-mx-4 mt-6 flex snap-x gap-3 overflow-x-auto px-4 pb-4 lg:-mx-6 lg:px-6">
        {STAGES.map((s) => {
          const list = cards.filter((d) => d.stage === s);
          return (
            <section
              key={s}
              aria-label={STAGE_LABEL[s]}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(s);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const id = Number(e.dataTransfer.getData("text/plain"));
                if (id) go(id, s);
              }}
              className={`flex min-h-[24rem] w-[82vw] shrink-0 snap-center flex-col rounded-2xl p-3 sm:w-64 ${
                over === s ? "bg-[#ead9b8]" : "bg-[var(--bg-2)]"
              }`}
            >
              <header className="px-1 pb-3">
                <h2 className="flex items-center gap-2 text-[15px] font-semibold">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: STAGE_TINT[s] }} />
                  {STAGE_LABEL[s]}
                  <span className="ml-auto text-[var(--fg-muted)]">{list.length}</span>
                </h2>
                <p className="mt-1 min-h-5 text-[13px] text-[var(--fg-muted)]">{dealTotals(list)}</p>
              </header>
              <ul className="space-y-2.5">
                {list.map((d) => (
                  <li
                    key={d.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", String(d.id));
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    className="cursor-grab rounded-xl border hairline bg-white p-3.5 active:cursor-grabbing"
                  >
                    <Link href={`${base}/deals/${d.id}`} draggable={false} className="block text-[15px] font-semibold leading-snug hover:underline">
                      {d.title}
                    </Link>
                    <p className="mt-1 text-[14px] text-[var(--fg-muted)]">{d.client}</p>
                    <p className="mt-2 text-[15px] font-semibold tabular-nums">{dealMoney(d.value, d.currency)}</p>
                    {(d.nextStep || d.due) && (
                      <p className={`mt-2 text-[13px] leading-snug ${d.late ? "font-semibold text-[#b3321d]" : "text-[var(--fg-muted)]"}`}>
                        {[d.nextStep, d.due && `${d.late ? "was due" : "by"} ${d.due}`].filter(Boolean).join(", ")}
                      </p>
                    )}
                    <select
                      aria-label={`Move ${d.title} to`}
                      value={d.stage}
                      onChange={(e) => go(d.id, e.target.value as Stage)}
                      className="mt-3 h-10 w-full cursor-pointer rounded-lg border hairline bg-[var(--bg)] px-2 text-[14px]"
                    >
                      {STAGES.map((o) => (
                        <option key={o} value={o}>
                          {o === d.stage ? STAGE_LABEL[o] : `Move to ${STAGE_LABEL[o]}`}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
              {list.length === 0 && <p className="px-1 text-[14px] text-[var(--fg-muted)]">Nothing here</p>}
            </section>
          );
        })}
      </div>
    </>
  );
}
