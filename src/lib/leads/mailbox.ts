import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import nodemailer from "nodemailer";
import { SITE } from "@/lib/seo";

// Emails go out through an ordinary mailbox, so replies land there too.
const env = (k: string) => (process.env[k] ?? "").trim();
export const mailbox = () => env("LEADS_MAILBOX").toLowerCase();
export const mailboxReady = () => Boolean(mailbox() && env("LEADS_MAILBOX_PASSWORD"));

function server(key: string, fallback: string) {
  const [host, port] = (env(key) || fallback).split(":");
  return { host, port: Number(port), local: host === "localhost" };
}
const auth = () => ({ user: mailbox(), pass: env("LEADS_MAILBOX_PASSWORD").replace(/\s/g, "") });

export function openSender() {
  const s = server("LEADS_SMTP", "smtp.gmail.com:465");
  return nodemailer.createTransport({ host: s.host, port: s.port, secure: s.port === 465, requireTLS: s.port !== 465 && !s.local, ignoreTLS: s.local, auth: auth(), pool: true, maxConnections: 1, connectionTimeout: 15_000, socketTimeout: 30_000 });
}

export async function sendEmail(via: ReturnType<typeof openSender>, m: { to: string; sender: string; subject: string; text: string; token: string; replyTo?: string | null }) {
  const info = await via.sendMail({
    from: { name: `${m.sender}, AceVolumes`, address: mailbox() },
    to: { name: "", address: m.to },
    subject: m.subject,
    text: m.text,
    ...(m.replyTo ? { inReplyTo: m.replyTo, references: m.replyTo } : {}),
    headers: { "List-Unsubscribe": `<${SITE}/api/stop/${m.token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  });
  return info.messageId;
}

export type Incoming = { from: string; subject: string; text: string; automatic: boolean; bounce: boolean; raw: string };

/**
 * Reads mail newer than `after`. `wanted` sees only the sender first, so
 * messages from people we never wrote to are not opened.
 */
export async function readNew(
  after: { uid: number | null; validity: string | null },
  wanted: (from: string) => boolean,
  handle: (m: Incoming) => Promise<void>,
): Promise<{ uid: number; validity: string }> {
  const s = server("LEADS_IMAP", "imap.gmail.com:993");
  const imap = new ImapFlow({ host: s.host, port: s.port, secure: s.port === 993, ...(s.local ? { doSTARTTLS: false } : {}), auth: auth(), logger: false, socketTimeout: 60_000, connectionTimeout: 15_000 });
  imap.on("error", () => {}); // the awaited call below reports it
  await imap.connect();
  try {
    const box = await imap.mailboxOpen("INBOX", { readOnly: true });
    const validity = String(box.uidValidity);
    const newest = box.uidNext - 1;
    if (after.uid === null || after.validity !== validity) return { uid: newest, validity };
    if (newest <= after.uid) return { uid: after.uid, validity };
    const open: { uid: number; from: string; bounce: boolean }[] = [];
    for await (const m of imap.fetch(`${after.uid + 1}:*`, { uid: true, envelope: true }, { uid: true })) {
      const from = m.envelope?.from?.[0]?.address?.toLowerCase() ?? "";
      const bounce = /^(mailer-daemon|postmaster)@/.test(from);
      if (m.uid > after.uid && (bounce || wanted(from))) open.push({ uid: m.uid, from, bounce });
    }
    for (const { uid, from, bounce } of open) {
      const got = await imap.fetchOne(String(uid), { source: { maxLength: 300_000 } }, { uid: true });
      if (!got || !got.source) continue;
      const mail = await simpleParser(got.source);
      const auto = String(mail.headers.get("auto-submitted") ?? "no");
      await handle({ from, bounce, subject: mail.subject ?? "", text: (mail.text ?? "").trim(), automatic: auto !== "no" || mail.headers.has("x-autoreply"), raw: got.source.toString("utf8") });
    }
    return { uid: newest, validity };
  } finally {
    await imap.logout().catch(() => {});
  }
}
