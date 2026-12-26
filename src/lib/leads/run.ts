import { randomBytes } from "crypto";
import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, ne, notInArray, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { clients, deals, doNotEmail, interactions, leadSearches, leadSettings, messages, prospectEmails, prospects } from "@/lib/db/schema";
import { addDays, today } from "@/lib/studio/form";
import { moveDealIn } from "@/lib/studio/move-deal";
import { openDeal } from "@/lib/studio/open-deal";
import { classifyWebsite } from "@/lib/studio/gap-scan";
import { canReceive, checkWebsite, hostOf } from "./check";
import { CITIES } from "./cities";
import { GAPS, firstEmail, followUp, footer } from "./copy";
import { findBusinesses, type Listing } from "./directory";
import { MIN_SCORE } from "./kinds";
import { mailbox, mailboxReady, openSender, readNew, sendEmail, type Incoming } from "./mailbox";

export type Settings = typeof leadSettings.$inferSelect;
type Prospect = typeof prospects.$inferSelect;

export async function leadConfig(): Promise<Settings> {
  const db = getDb();
  const [s] = await db.select().from(leadSettings).where(eq(leadSettings.id, 1));
  if (s) return s;
  await db.insert(leadSettings).values({ id: 1 }).onConflictDoNothing();
  return leadConfig();
}

/** What still has to be filled in before anything may be sent. */
export const canSend = (s: Settings) => mailboxReady() && s.senderName.length > 1 && s.postalAddress.length > 9;

/** Lets one job run at a time. The lock runs out by itself if a job is cut off. */
async function alone<T>(seconds: number, job: () => Promise<T>): Promise<T | null> {
  const db = getDb();
  await leadConfig();
  const [mine] = await db.update(leadSettings).set({ busyUntil: new Date(Date.now() + seconds * 1000) })
    .where(and(eq(leadSettings.id, 1), or(isNull(leadSettings.busyUntil), lt(leadSettings.busyUntil, new Date())))).returning();
  if (!mine) return null;
  try {
    return await job();
  } finally {
    await db.update(leadSettings).set({ busyUntil: null }).where(eq(leadSettings.id, 1));
  }
}

export async function addProspects(list: Listing[], from: { searchId?: number; place?: string }): Promise<number> {
  const seen = new Set<string>();
  const rows = list.flatMap((b) => {
    let host: string | null = null;
    let website: string | null = null;
    if (b.website) {
      try {
        const u = new URL(/^https?:\/\//i.test(b.website) ? b.website : `https://${b.website}`);
        if (classifyWebsite(u.href) === "site" && u.hostname.includes(".")) [website, host] = [u.href, hostOf(u.href)];
      } catch { /* not a web address */ }
    }
    if (host && seen.has(host)) return [];
    if (host) seen.add(host);
    if (!host && !b.phone) return [];
    return [{
      ...b, website, host, sourceKey: b.key, searchId: from.searchId ?? null, place: from.place ?? null, token: randomBytes(18).toString("base64url"),
      ...(host ? {} : { status: "call", note: "No website in the listing. Look it up before you call." }),
    }];
  });
  if (!rows.length) return 0;
  const made = await getDb().insert(prospects).values(rows).onConflictDoNothing().returning({ id: prospects.id });
  return made.length;
}

/** Lines up the next city for each kind of business still switched on. Paused cities count as visited. */
async function nextCities(): Promise<void> {
  const db = getDb();
  const all = await db.select().from(leadSearches);
  const tidy = (p: string) => p.split(",")[0].trim().toLowerCase();
  const add = [...new Set(all.filter((s) => s.active).map((s) => `${s.kind} ${s.country}`))].flatMap((key) => {
    const [kind, country] = key.split(" ");
    const mine = all.filter((s) => s.kind === kind && s.country === country);
    if (mine.some((s) => s.active && !s.fetchedAt)) return [];
    const been = new Set(mine.map((s) => tidy(s.place)));
    const place = CITIES[country]?.find((c) => !been.has(tidy(c)));
    return place ? [{ kind, country, place }] : [];
  });
  if (add.length) await db.insert(leadSearches).values(add);
}

async function find(): Promise<number> {
  const db = getDb();
  const due = await db.select().from(leadSearches)
    .where(and(eq(leadSearches.active, true), or(isNull(leadSearches.fetchedAt), lt(leadSearches.fetchedAt, new Date(Date.now() - 90 * 864e5)))))
    .orderBy(sql`${leadSearches.fetchedAt} nulls first`, asc(leadSearches.id)).limit(3);
  let added = 0;
  for (const s of due) {
    try {
      const n = await addProspects(await findBusinesses(s.kind, s.place, s.country), { searchId: s.id, place: s.place });
      added += n;
      await db.update(leadSearches).set({ fetchedAt: new Date(), found: s.found + n, error: null }).where(eq(leadSearches.id, s.id));
    } catch (e) {
      const known = e instanceof Error && /directory|find “|too big/.test(e.message);
      const hopeless = e instanceof Error && /find “|too big/.test(e.message);
      await db.update(leadSearches).set({ ...(hopeless ? { fetchedAt: new Date(), active: false } : {}), error: known ? e.message : "The map directory did not answer. It will be tried again on the next run." }).where(eq(leadSearches.id, s.id));
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return added;
}

async function checkOne(p: Prospect): Promise<string> {
  const db = getDb();
  const save = async (v: Partial<Prospect>) => {
    // Only touches rows still waiting, so a person's choice made meanwhile stands.
    await db.update(prospects).set({ ...v, checkedAt: new Date() }).where(and(eq(prospects.id, p.id), eq(prospects.status, "found")));
    return v.status!;
  };
  const r = await checkWebsite(p.website!);
  if (r.state === "unchecked") return save({ status: "unchecked", note: r.why });
  const base = { findings: r.findings, score: r.score };
  if (r.score < MIN_SCORE) return save({ ...base, email: p.email ?? r.email, status: "no_fit", note: "Their website is in good shape" });
  if (r.noPitch) return save({ ...base, email: p.email ?? r.email, status: "no_fit", note: "Their website asks not to be sent offers" });
  const options = [...new Set([p.email, r.email])].filter((e): e is string => Boolean(e && /^[^\s@<>",;]+@[^\s@<>",;]+\.[a-z]{2,}$/.test(e)));
  let email: string | null = null;
  for (const e of options) if (!email && (await canReceive(e))) email = e;
  if (!email) return save({ ...base, status: p.phone ? "call" : "no_fit", note: "No email address published" });
  const [[blocked], [known], [twin]] = await Promise.all([
    db.select().from(doNotEmail).where(eq(doNotEmail.email, email)),
    db.select({ id: clients.id }).from(clients).where(sql`lower(${clients.email}) = ${email}`).limit(1),
    db.select({ id: prospects.id }).from(prospects).where(and(eq(prospects.email, email), ne(prospects.id, p.id), isNotNull(prospects.checkedAt), notInArray(prospects.status, ["found", "no_fit", "unchecked"]))).limit(1),
  ]);
  if (blocked || known || twin) return save({ ...base, email, status: "no_fit", note: blocked ? "On the do-not-email list" : known ? "Already in your clients" : "Same email as another prospect" });
  return save({ ...base, email, ...firstEmail(p.name, p.host!, r.findings), status: "ready", note: null });
}

async function check(limit: number, want: number, until: number): Promise<{ checked: number; ready: number }> {
  const db = getDb();
  const list = await db.select({ p: prospects }).from(prospects).leftJoin(leadSearches, eq(leadSearches.id, prospects.searchId))
    .where(and(eq(prospects.status, "found"), isNotNull(prospects.website), or(isNull(prospects.searchId), eq(leadSearches.active, true))))
    .orderBy(sql`${prospects.searchId} is not null`, sql`random()`).limit(limit);
  let i = 0, ready = 0, checked = 0;
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (i < list.length && ready < want && Date.now() < until) {
      const { p } = list[i++];
      const got = await checkOne(p).catch((e) => { console.error("lead check failed", e instanceof Error ? e.message : e); return "error"; });
      checked++;
      if (got === "ready") ready++;
    }
  }));
  return { checked, ready };
}

/** Twelve an hour is one every five minutes. */
export const LEADS_PER_RUN = 12;
/** Past this many waiting, checks would be out of date before anyone wrote to them. */
export const PILE = 300;

async function hunt(until: number): Promise<string> {
  const db = getDb();
  const [{ n: pile }] = await db.select({ n: count() }).from(prospects).where(inArray(prospects.status, ["ready", "approved"]));
  if (pile >= PILE) return `${pile} are already waiting to be emailed, so it stopped looking for more.`;
  const total = { added: 0, checked: 0, ready: 0 };
  // Check who we have, and fetch more places only when they run out.
  for (let round = 0; round < 12 && total.ready < LEADS_PER_RUN && Date.now() < until - 15_000; round++) {
    const c = await check(60, LEADS_PER_RUN - total.ready, until);
    total.checked += c.checked;
    total.ready += c.ready;
    if (c.checked >= 20) continue;
    await nextCities();
    const before = await db.$count(leadSearches, and(eq(leadSearches.active, true), isNull(leadSearches.fetchedAt)));
    const n = await find();
    total.added += n;
    if (!n && !before && !c.checked) break;
  }
  return `${total.added} businesses found, ${total.checked} websites checked, ${total.ready} ready to email.`;
}

/** Never write to this address again, whatever it was attached to. */
export async function stopEmail(email: string, reason: string) {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.insert(doNotEmail).values({ email, reason }).onConflictDoNothing();
    await tx.update(prospects).set({ status: "stopped", nextOn: null, note: reason }).where(and(eq(prospects.email, email), ne(prospects.status, "replied")));
  });
}

async function send(most: number, until: number): Promise<{ sent: number; problem?: string }> {
  const db = getDb();
  const s = await leadConfig();
  if (!canSend(s)) return { sent: 0 };
  const day = today();
  const [[{ n: usedToday }], [recent]] = await Promise.all([
    db.select({ n: count() }).from(prospectEmails).where(gte(prospectEmails.createdAt, new Date(`${day}T00:00:00Z`))),
    db.select({ sent: count(), bad: sql<number>`(count(*) filter (where ${prospectEmails.status} = 'bounced'))::int` }).from(prospectEmails).where(gte(prospectEmails.createdAt, new Date(Date.now() - 14 * 864e5))),
  ]);
  if (recent.bad >= 3 && recent.bad / recent.sent > 0.08) return { sent: 0, problem: "Sending is paused: too many addresses bounced in the last two weeks, and continuing would hurt your mailbox." };
  let room = Math.min(most, s.dailyLimit - usedToday);
  if (room <= 0) return { sent: 0 };
  const queue = await db.select().from(prospects)
    .where(or(
      and(eq(prospects.status, "contacted"), lte(prospects.nextOn, day)),
      inArray(prospects.status, s.autoSend ? ["approved", "ready"] : ["approved"]),
    ))
    // Follow-ups first, then people's own picks, then the strongest cases.
    .orderBy(sql`case ${prospects.status} when 'contacted' then 0 when 'approved' then 1 else 2 end`, desc(prospects.score), asc(prospects.id)).limit(room);
  if (!queue.length) return { sent: 0 };
  const via = openSender();
  let sent = 0;
  try {
    for (const p of queue) {
      if (room-- <= 0 || Date.now() > until) break;
      const step = p.step;
      const thread = step ? await db.select().from(prospectEmails).where(eq(prospectEmails.prospectId, p.id)).orderBy(asc(prospectEmails.step)) : [];
      const subject = step ? `Re: ${p.subject}` : p.subject!;
      const body = (step ? followUp(step, p.name, p.host!, p.findings) : p.body!) + footer(s.senderName, s.postalAddress, p.token);
      // Claim the step first; stopping or skipping it meanwhile wins.
      const claim = await db.transaction(async (tx) => {
        const [now] = await tx.select().from(prospects).where(eq(prospects.id, p.id)).for("update");
        const [blocked] = await tx.select().from(doNotEmail).where(eq(doNotEmail.email, p.email!));
        if (blocked || now.status !== p.status || now.step !== step) return null;
        const [row] = await tx.insert(prospectEmails).values({ prospectId: p.id, step, subject, body }).onConflictDoNothing().returning();
        return row ?? null;
      });
      if (!claim) continue;
      try {
        const messageId = await sendEmail(via, { to: p.email!, sender: s.senderName, subject, text: body, token: p.token, replyTo: thread.at(-1)?.messageId });
        const last = step + 1 >= GAPS.length;
        await db.transaction(async (tx) => {
          await tx.update(prospectEmails).set({ status: "sent", messageId }).where(eq(prospectEmails.id, claim.id));
          await tx.update(prospects).set({ step: step + 1, status: last ? "finished" : "contacted", nextOn: last ? null : addDays(day, GAPS[step + 1]) })
            .where(and(eq(prospects.id, p.id), eq(prospects.status, p.status)));
        });
        sent++;
      } catch (e) {
        const err = e as { code?: string; responseCode?: number; command?: string; message?: string };
        if (err.code === "EENVELOPE" && (err.responseCode ?? 0) >= 550 && /RCPT/.test(err.command ?? "")) {
          await db.update(prospectEmails).set({ status: "bounced" }).where(eq(prospectEmails.id, claim.id));
          await stopEmail(p.email!, "Their mail server refused the address");
          continue;
        }
        // Certainly not delivered: free the step. Unsure: keep the claim, so it is never sent twice.
        if (["EAUTH", "ECONNECTION", "EDNS", "ETLS", "EENVELOPE"].includes(err.code ?? "") || (err.responseCode ?? 0) >= 400) {
          await db.delete(prospectEmails).where(eq(prospectEmails.id, claim.id));
        } else {
          await db.update(prospectEmails).set({ status: "failed" }).where(eq(prospectEmails.id, claim.id));
          await db.update(prospects).set({ status: "finished", nextOn: null, note: "The last email may not have gone out" }).where(eq(prospects.id, p.id));
        }
        console.error("lead email failed", err.code, err.responseCode);
        return { sent, problem: err.code === "EAUTH" ? "The mailbox refused the password. Check LEADS_MAILBOX and LEADS_MAILBOX_PASSWORD." : "The mailbox stopped accepting emails. It will be tried again on the next run." };
      }
      await new Promise((r) => setTimeout(r, 2000 + Math.random() * 2000));
    }
  } finally {
    via.close();
  }
  return { sent };
}

const OWN_WORDS = /^\s*(>|On .{5,200}wrote:|-{2,} ?Original Message|From: |_{10,})/im;
const NO = /^\W*(stop|remove|no)\W*$|^\W*(please )?(stop|unsubscribe|remove|opt.?out)\b|\b(unsubscribe (me|us)|remove (me|us|this)|take (me|us) off|not interested|no,? thank|do not (contact|email)|don'?t (contact|email)|stop (emailing|contacting|sending))\b/i;

/** One incoming email from somebody we wrote to. Returns true when it is a real answer. */
export async function takeReply(m: Incoming): Promise<boolean> {
  const db = getDb();
  if (m.bounce) {
    if (!/^Status:\s*5\./im.test(m.raw) && !/\b55[0-4]\b/.test(m.text)) return false; // only a delay
    const to = [...new Set((m.raw.match(/[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? []).map((e) => e.toLowerCase()))].slice(0, 200);
    const hit = to.length ? await db.select().from(prospects).where(and(inArray(prospects.email, to), gte(prospects.step, 1))) : [];
    for (const p of hit) {
      await db.update(prospectEmails).set({ status: "bounced" }).where(and(eq(prospectEmails.prospectId, p.id), eq(prospectEmails.step, p.step - 1)));
      await stopEmail(p.email!, "The email bounced");
    }
    return false;
  }
  if (m.automatic) return false;
  const domain = m.from.split("@")[1] ?? "";
  // A colleague often answers from another address at the same business.
  const [p] = await db.select().from(prospects)
    .where(and(or(eq(prospects.email, m.from), eq(prospects.host, domain)), gte(prospects.step, 1)))
    .orderBy(sql`${prospects.email} <> ${m.from}`).limit(1);
  if (!p) return false;
  const cut = m.text.search(OWN_WORDS);
  const said = (cut > 0 ? m.text.slice(0, cut) : m.text).trim().slice(0, 5000) || "(No text. Open the email in your mailbox.)";
  if (p.status !== "replied" && said.length < 400 && NO.test(said)) {
    await stopEmail(p.email!, "They asked us to stop");
    if (m.from !== p.email) await stopEmail(m.from, "They asked us to stop");
    return false;
  }
  let clientId = p.clientId;
  if (!clientId) {
    const [known] = await db.select({ id: clients.id }).from(clients).where(sql`lower(${clients.email}) = ${m.from}`).limit(1);
    clientId = known?.id ?? (await db.insert(clients).values({ name: p.name, company: p.name, email: m.from, phone: p.phone, source: "scout", service: "Website Design & Development", projectSummary: `Found by the lead finder. ${p.website}` }).returning({ id: clients.id }))[0].id;
    await db.update(prospects).set({ clientId }).where(eq(prospects.id, p.id));
  }
  const id = clientId;
  const dealId = await openDeal({ clientId: id, title: `Website for ${p.name}`, service: "Website Design & Development", source: "scout", notes: p.website, nextStep: "Answer their email" });
  await db.transaction(async (tx) => {
    if (dealId) {
      await moveDealIn(tx, dealId, "contacted", { onlyForward: true });
      await tx.update(deals).set({ nextStep: "Answer their email", nextFollowUpAt: new Date() }).where(eq(deals.id, dealId));
    }
    await tx.update(prospects).set({ status: "replied", nextOn: null }).where(eq(prospects.id, p.id));
    await tx.insert(messages).values({ clientId: id, fromClient: true, author: p.name, via: "email", body: `${m.subject}\n\n${said}` });
    await tx.insert(interactions).values({ clientId: id, type: "email", summary: `Replied to our email: ${m.subject}`.slice(0, 300) });
  });
  return true;
}

async function replies(): Promise<number> {
  const db = getDb();
  const s = await leadConfig();
  const people = await db.select({ email: prospects.email, host: prospects.host }).from(prospects).where(gte(prospects.step, 1));
  const known = new Set(people.flatMap((p) => [p.email, p.host]));
  let real = 0;
  const at = await readNew({ uid: s.lastUid, validity: s.uidValidity }, (from) => from !== mailbox() && (known.has(from) || known.has(from.split("@")[1])), async (m) => {
    if (await takeReply(m)) real++;
  });
  await db.update(leadSettings).set({ lastUid: at.uid, uidValidity: at.validity, repliesCheckedAt: new Date() }).where(eq(leadSettings.id, 1));
  return real;
}

/** Quick look for answers while someone has the studio open. */
export async function checkReplies(): Promise<void> {
  if (!mailboxReady()) return;
  const s = await leadConfig();
  if (s.repliesCheckedAt && Date.now() - s.repliesCheckedAt.getTime() < 10 * 60_000) return;
  await alone(90, replies).catch((e) => console.error("reply check failed", e instanceof Error ? e.message : e));
}

/** The whole job, in the order that is safe if it is cut short: answers, sending, finding, checking. */
export async function runLeads({ most }: { most: number }): Promise<string> {
  const until = Date.now() + 210_000;
  const said = await alone(290, async () => {
    const out: string[] = [];
    let answers: number | null = 0;
    if (mailboxReady()) {
      answers = await replies().catch((e) => { console.error("reply check failed", e instanceof Error ? e.message : e); return null; });
      out.push(answers === null ? "Could not open the mailbox, so nothing was sent." : `${answers} new ${answers === 1 ? "reply" : "replies"}.`);
    }
    // Without knowing who answered, a follow-up could go to someone already talking to us.
    if (most > 0 && answers !== null) {
      const r = await send(most, until - 60_000);
      out.push(`${r.sent} ${r.sent === 1 ? "email" : "emails"} sent.`);
      if (r.problem) out.push(r.problem);
    }
    out.push(await hunt(until));
    return out.join(" ");
  });
  if (said === null) return "It is already running. Give it a few minutes.";
  await getDb().update(leadSettings).set({ lastRunAt: new Date(), lastResult: said }).where(eq(leadSettings.id, 1));
  return said;
}

/**
 * Puts people somebody chose back in line. Those with an email address become
 * ready to email, the rest go to the call list. Returns how many could not be.
 * Anyone who asked us to stop, or whose address bounced, stays out.
 */
export async function bringBack(ids: number[]): Promise<{ ready: number; call: number; no: number }> {
  const db = getDb();
  const out = { ready: 0, call: 0, no: 0 };
  const list = ids.length ? await db.select().from(prospects).where(and(inArray(prospects.id, ids), inArray(prospects.status, ["no_fit", "unchecked", "skipped"]))) : [];
  let i = 0;
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (i < list.length) {
      const p = list[i++];
      let { email, findings } = p;
      if (!email && p.website && !p.step) {
        const r = await checkWebsite(p.website).catch(() => null);
        if (r?.state === "checked") ({ email, findings } = r);
      }
      const able = email && (p.step > 0 || (await canReceive(email).catch(() => false)));
      const [blocked] = email ? await db.select().from(doNotEmail).where(eq(doNotEmail.email, email)) : [];
      const [open] = email ? await db.select({ id: prospects.id }).from(prospects).where(and(eq(prospects.email, email), ne(prospects.id, p.id), inArray(prospects.status, ["ready", "approved", "contacted", "finished", "replied"]))).limit(1) : [];
      const next: Partial<Prospect> | null =
        blocked || open ? null
        : able && p.step > 0 ? (p.step < GAPS.length ? { status: "contacted", nextOn: today() } : { status: "finished" })
        // A website that asks for no offers is not emailed, but may be called.
        : able && p.website && !p.note?.includes("asks not to be sent") ? { status: "ready", email, findings, ...(p.body && p.subject ? {} : firstEmail(p.name, p.host!, findings)), note: "Added back by the team" }
        : p.phone ? { status: "call", note: "Added back by the team" }
        : null;
      if (!next) { out.no++; continue; }
      await db.update(prospects).set(next).where(and(eq(prospects.id, p.id), eq(prospects.status, p.status)));
      if (next.status === "call") out.call++; else out.ready++;
    }
  }));
  return out;
}

/** Somebody found the address themselves. */
export async function addEmail(id: number, email: string): Promise<string | null> {
  const db = getDb();
  const [p] = await db.select().from(prospects).where(eq(prospects.id, id));
  if (!p?.website) return "This one has no website on file.";
  const [blocked] = await db.select().from(doNotEmail).where(eq(doNotEmail.email, email));
  if (blocked) return "That address asked not to be emailed, or bounced.";
  const [other] = await db.select({ id: prospects.id }).from(prospects).where(and(eq(prospects.email, email), ne(prospects.id, id), inArray(prospects.status, ["ready", "approved", "contacted", "finished", "replied"]))).limit(1);
  if (other) return "That address is already used by another lead.";
  if (!(await canReceive(email).catch(() => true))) return "That address cannot receive email. Check the spelling.";
  await db.update(prospects).set({ email, status: "ready", ...firstEmail(p.name, p.host!, p.findings), note: "Email added by the team" })
    .where(and(eq(prospects.id, id), inArray(prospects.status, ["call", "no_fit", "unchecked", "skipped"]), eq(prospects.step, 0)));
  return null;
}
