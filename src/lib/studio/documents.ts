import { createHash, randomBytes } from "crypto";
import type { ProposalItem } from "@/lib/db/schema";
import { money } from "@/lib/currency";

export const DOC_LABEL: Record<string, string> = {
  draft: "Draft",
  sent: "Shared with client",
  accepted: "Accepted",
  declined: "Declined",
  signed: "Signed",
};
export const DOC_TINT: Record<string, string> = {
  draft: "#5a544a",
  sent: "#4f4bc4",
  accepted: "#1a7044",
  declined: "#b3321d",
  signed: "#1a7044",
};

export const newShareToken = () => randomBytes(24).toString("hex");
export const isShareToken = (v: string) => /^[a-f0-9]{48}$/.test(v);
export const itemsTotal = (items: ProposalItem[]) => items.reduce((n, i) => n + i.price, 0);
export const depositOf = (total: number, pct: number) => Math.round(total * pct) / 100;
export const contractHash = (title: string, body: string) =>
  createHash("sha256").update(`${title}\n\n${body}`).digest("hex");

export const DEFAULT_TERMS =
  "Work starts once the agreement is signed and the deposit is paid. The price covers the items listed here. Anything extra is quoted and agreed in writing first.";

/** A plain-language starting point. It is a draft to be reviewed, not legal advice. */
export function draftContract(d: {
  client: string;
  project: string;
  items: ProposalItem[];
  total: number;
  currency: string;
  depositPct: number;
  terms?: string | null;
}): string {
  const deposit = depositOf(d.total, d.depositPct);
  const rest = d.total - deposit;
  const list = d.items.length
    ? d.items.map((i) => `- ${i.title}${i.detail ? `: ${i.detail}` : ""} (${money(i.price, d.currency)})`).join("\n")
    : "- [Describe the work here]";
  return [
    `This agreement is between AceVolumes ("we") and ${d.client} ("you").`,
    `1. The work\nWe will deliver ${d.project}, made up of:\n${list}`,
    `2. Price and payment\nThe total price is ${money(d.total, d.currency)}. ${
      deposit > 0
        ? `A deposit of ${money(deposit, d.currency)} (${d.depositPct}%) is due before work starts.${rest > 0 ? ` The remaining ${money(rest, d.currency)} is due on completion, before final handover.` : ""}`
        : "It is due on completion, before final handover."
    }`,
    "3. Timing\nWork starts once this agreement is signed and any deposit is paid. We agree the delivery dates with you in writing. Dates move if we are waiting for content, access or feedback from you.",
    "4. Changes\nWork outside the list above is quoted separately and starts only after you agree to it in writing.",
    "5. Ownership\nOnce you have paid in full, the final work made for you is yours. Third-party items such as fonts, stock images, plugins and software stay under their own licences.",
    "6. Confidentiality\nEach side keeps the other's private business information confidential and uses it only for this project.",
    "7. Ending early\nEither side can end this agreement in writing. You pay for work completed up to that date, and we hand over what has been paid for.",
    d.terms ? `8. Other terms\n${d.terms}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");
}
