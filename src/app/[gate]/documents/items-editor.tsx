"use client";

import { useState } from "react";
import { money } from "@/lib/currency";
import type { ProposalItem } from "@/lib/db/schema";
import { INPUT, SECONDARY } from "../styles";

type Row = { key: number; title: string; detail: string; price: string };
const value = (v: string) => Number(v.replace(/[^\d.]/g, "")) || 0;

export function ItemsEditor({ items, currency, currencies, deposit }: { items: ProposalItem[]; currency: string; currencies: string[]; deposit: number }) {
  const [rows, setRows] = useState<Row[]>(items.map((i, key) => ({ key, ...i, price: i.price ? String(i.price) : "" })));
  const [cur, setCur] = useState(currency);
  const [pct, setPct] = useState(String(deposit));
  const total = rows.reduce((n, r) => n + value(r.price), 0);
  const edit = (key: number, change: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...change } : r)));
  return (
    <fieldset>
      <legend className="mb-3 text-[17px] font-semibold">What is included</legend>
      <ul className="space-y-3">
        {rows.map((r, i) => (
          <li key={r.key} className="grid gap-2 rounded-xl bg-[var(--bg-2)] p-3 sm:grid-cols-[1fr_9rem]">
            <input name="item_title" aria-label={`Item ${i + 1}`} placeholder="Item" required={i === 0} value={r.title} onChange={(e) => edit(r.key, { title: e.target.value })} className={INPUT} />
            <input name="item_price" aria-label={`Price of item ${i + 1}`} placeholder="Price" inputMode="decimal" value={r.price} onChange={(e) => edit(r.key, { price: e.target.value })} className={INPUT} />
            <textarea name="item_detail" aria-label={`Details of item ${i + 1}`} placeholder="What they get" rows={2} value={r.detail} onChange={(e) => edit(r.key, { detail: e.target.value })} className={`${INPUT} h-auto py-2.5`} />
            {rows.length > 1 && (
              <button type="button" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} aria-label={`Remove item ${i + 1}`} className="h-11 cursor-pointer text-[14px] font-semibold text-[#b3321d]">
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => setRows([...rows, { key: Math.max(...rows.map((r) => r.key)) + 1, title: "", detail: "", price: "" }])} className={`${SECONDARY} mt-3`}>
        Add item
      </button>
      <div className="mt-5 grid grid-cols-2 gap-4 sm:max-w-sm">
        <label className="text-[14px] font-semibold">
          Currency
          <select name="currency" value={cur} onChange={(e) => setCur(e.target.value)} className={`${INPUT} mt-1.5`}>
            {currencies.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="text-[14px] font-semibold">
          Deposit %
          <input name="deposit_pct" type="number" min={0} max={100} value={pct} onChange={(e) => setPct(e.target.value)} className={`${INPUT} mt-1.5`} />
        </label>
      </div>
      <p className="mt-4 text-[17px] font-semibold tabular-nums">
        Total {money(total, cur)}, deposit {money(Math.round(total * (Number(pct) || 0)) / 100, cur)}
      </p>
    </fieldset>
  );
}
