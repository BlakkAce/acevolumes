import { SITE } from "@/lib/seo";
import { FINDINGS } from "./kinds";

/** Days after the previous email. There are three emails in all. */
export const GAPS = [0, 4, 7];

const SUBJECTS: Record<string, (who: string) => string> = {
  cert: (w) => `${w}: your website shows a security warning`,
  hidden: (w) => `${w}: your homepage is hidden from Google`,
  mobile: (w) => `${w}: your website on phones`,
  insecure: (w) => `${w}: your website shows as not secure`,
  dead: (w) => `${w}: your website is not opening`,
};

export function firstEmail(name: string, host: string, findings: string[]) {
  const shown = findings.slice(0, 3);
  // Someone chosen by hand may have nothing wrong: then claim nothing.
  if (!shown.length) return {
    subject: `${name}: help with your website`,
    body: `Hello,

We are AceVolumes. We build and improve websites, online stores and the systems behind them, at a fixed price agreed before we start.

Is there anything about the ${name} website you have been meaning to change? Reply with a line or two and we will tell you what it would take. There is no charge for that.`,
  };
  return {
    subject: (SUBJECTS[shown[0]] ?? ((w: string) => `${w}: a few things on your website`))(name),
    body: `Hello,

We checked ${host} and found ${shown.length === 1 ? "something" : "a few things"} worth fixing:

${shown.map((k) => `- ${FINDINGS[k].line}`).join("\n")}

We are AceVolumes. We build and improve websites, at a fixed price agreed before we start.

Would you like a short list of what we would change first? It is free. Just reply "yes" and we will send it.`,
  };
}

export function followUp(step: number, name: string, host: string, findings: string[]) {
  return step === 1 && !findings.length
    ? `Hello,

A quick follow-up about the ${name} website. If there is one thing you would change about it, reply with a line and we will tell you what it would take.`
    : step === 1
    ? `Hello,

A quick follow-up on ${host}. If you only fix one thing, we would start here:

- ${FINDINGS[findings[0]].line}

Shall we send you the short list of fixes? A "yes" is enough.`
    : `Hello,

We have not heard back, so this is our last email. If the ${name} website moves up your list later, reply here and we will pick it up.`;
}

/** Who sent it, that it is an offer, a real address, and a way out: on every email. */
export const footer = (sender: string, address: string, token: string) => `

${sender}
AceVolumes
${SITE}

--
This is a business offer from AceVolumes, ${address.replace(/\s*\n\s*/g, ", ")}.
Do not want these emails? Reply "stop" or open ${SITE}/stop/${token}`;
