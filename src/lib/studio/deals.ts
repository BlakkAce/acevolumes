// Deal vocabulary, shared by server and client code.

export const STAGES = ["new", "contacted", "proposal", "negotiation", "won", "lost"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  new: "New",
  contacted: "In conversation",
  proposal: "Proposal sent",
  negotiation: "Negotiating",
  won: "Won",
  lost: "Lost",
};

export const OPEN_STAGES: Stage[] = ["new", "contacted", "proposal", "negotiation"];

/** Dark enough to read as text on the light studio background. */
export const STAGE_TINT: Record<Stage, string> = {
  new: "#4f4bc4",
  contacted: "#1d6b86",
  proposal: "#84550c",
  negotiation: "#a0450f",
  won: "#1a7044",
  lost: "#6a645a",
};

export function isStage(v: string): v is Stage {
  return (STAGES as readonly string[]).includes(v);
}

export function dealMoney(v: string | number | null | undefined, currency: string): string {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n) || n === 0) return "No value yet";
  try {
    return n.toLocaleString("en-US", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: n % 1 ? 2 : 0,
      maximumFractionDigits: 2,
    });
  } catch {
    return `${currency} ${n.toLocaleString("en-US")}`;
  }
}

/** Totals per currency, because adding dollars to naira would be fiction. */
export function dealTotals(rows: { value: string | null; currency: string }[]): string {
  const by = new Map<string, number>();
  for (const r of rows) {
    const n = Number(r.value ?? 0);
    if (n > 0) by.set(r.currency, (by.get(r.currency) ?? 0) + n);
  }
  return [...by].map(([c, n]) => dealMoney(n, c)).join(" + ");
}
