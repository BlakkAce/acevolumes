// Shared pipeline vocabulary — the CRM speaks these everywhere.

export const STATUSES = [
  "lead",
  "proposal",
  "active",
  "delivered",
  "archived",
] as const;
export type ClientStatus = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<ClientStatus, string> = {
  lead: "Lead",
  proposal: "Proposal",
  active: "Active",
  delivered: "Delivered",
  archived: "Archived",
};

// Open pipeline = money still in play.
export const OPEN_STATUSES: ClientStatus[] = ["lead", "proposal", "active"];

export const INTERACTION_TYPES = ["call", "email", "meeting", "note"] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];

export function isStatus(v: string): v is ClientStatus {
  return (STATUSES as readonly string[]).includes(v);
}

export function statusTint(s: ClientStatus): string {
  switch (s) {
    case "lead":
      return "#4f4bc4";
    case "proposal":
      return "#84550c"; // gold
    case "active":
      return "#1a7044";
    case "delivered":
      return "#1d6b86";
    case "archived":
      return "#6a645a";
  }
}

export function usd(v: string | number | null | undefined): string {
  const n = typeof v === "string" ? Number(v) : (v ?? 0);
  if (!Number.isFinite(n) || n === 0) return "—";
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}
