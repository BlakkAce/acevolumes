"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { leadSearches, leadSettings, prospects } from "@/lib/db/schema";
import { COUNTRIES, KINDS } from "@/lib/leads/kinds";
import { addEmail, addProspects, bringBack, leadConfig, runLeads, stopEmail } from "@/lib/leads/run";
import { STUDIO_PATH } from "@/lib/studio/config";
import { idOf, text } from "@/lib/studio/form";
import { requireAdmin, requireSession } from "@/lib/studio/session";

const refresh = () => revalidatePath("/[gate]", "layout");

export async function addSearch(fd: FormData) {
  await requireSession();
  const kind = text(fd, "kind", 20);
  const country = text(fd, "country", 2);
  const places = [...new Set(text(fd, "place", 2000).split(/[;\n]/).map((p) => p.trim().slice(0, 80)).filter((p) => p.length > 1))].slice(0, 25);
  if (!Object.hasOwn(KINDS, kind) || !Object.hasOwn(COUNTRIES, country) || !places.length) return;
  await getDb().insert(leadSearches).values(places.map((place) => ({ kind, country, place })));
  refresh();
}

export async function toggleSearch(fd: FormData) {
  await requireSession();
  await getDb().update(leadSearches).set({ active: fd.get("active") === "yes" }).where(eq(leadSearches.id, idOf(fd)));
  refresh();
}

export async function deleteSearch(fd: FormData) {
  await requireSession();
  const id = idOf(fd);
  await getDb().transaction(async (tx) => {
    // Businesses we have not looked at yet go with it; anyone further along stays.
    await tx.delete(prospects).where(and(eq(prospects.searchId, id), eq(prospects.status, "found"), isNull(prospects.checkedAt)));
    await tx.delete(leadSearches).where(eq(leadSearches.id, id));
  });
  refresh();
}

/** "Name | website" per line, or just the website. */
export async function addList(fd: FormData) {
  await requireSession();
  const list = text(fd, "list", 40_000).split("\n").flatMap((line) => {
    const parts = line.split(/[|,\t]/).map((s) => s.trim()).filter(Boolean);
    const website = parts.find((s) => /^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(s));
    if (!website) return [];
    const host = website.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split("/")[0].toLowerCase();
    return [{ key: `list:${host}`, name: (parts.find((s) => s !== website) ?? host).slice(0, 200), website, email: null, phone: null }];
  }).slice(0, 300);
  await addProspects(list, { place: "Your list" });
  refresh();
}

export async function approve(fd: FormData) {
  await requireSession();
  const subject = text(fd, "subject", 200);
  const body = text(fd, "body", 3000);
  if (!subject || !body) return;
  await getDb().update(prospects).set({ subject, body, status: "approved" }).where(and(eq(prospects.id, idOf(fd)), inArray(prospects.status, ["ready", "approved"])));
  refresh();
}

const picked = (fd: FormData) => fd.getAll("ids").map(Number).filter((n) => Number.isSafeInteger(n) && n > 0 && n < 2 ** 31).slice(0, 100);

export async function approvePicked(fd: FormData) {
  await requireSession();
  const ids = picked(fd);
  if (ids.length) await getDb().update(prospects).set({ status: "approved" }).where(and(inArray(prospects.id, ids), eq(prospects.status, "ready")));
  refresh();
}

export async function leaveOut(fd: FormData) {
  await requireSession();
  const ids = picked(fd);
  if (ids.length) await getDb().update(prospects).set({ status: "skipped", nextOn: null, note: "Left out by the team" }).where(and(inArray(prospects.id, ids), inArray(prospects.status, ["ready", "approved", "contacted", "call"])));
  refresh();
}

export async function include(fd: FormData) {
  await requireSession();
  const ids = picked(fd);
  const { ready, call, no } = await bringBack(ids);
  refresh();
  redirect(`/${STUDIO_PATH}/scout?show=other&back=${ready}-${call}-${no}`);
}

export async function saveEmail(_was: string | null, fd: FormData): Promise<string | null> {
  await requireSession();
  const email = text(fd, "email", 200).toLowerCase();
  if (!/^[^\s@<>",;]+@[^\s@<>",;]+\.[a-z]{2,}$/.test(email)) return "That does not look like an email address.";
  const problem = await addEmail(idOf(fd), email);
  if (!problem) refresh();
  return problem;
}

export async function neverEmail(fd: FormData) {
  await requireSession();
  const [p] = await getDb().select({ email: prospects.email }).from(prospects).where(eq(prospects.id, idOf(fd)));
  if (p?.email) await stopEmail(p.email, "Stopped by the team");
  refresh();
}

export async function saveSettings(fd: FormData) {
  await requireAdmin();
  await leadConfig();
  const limit = Math.round(Number(fd.get("daily_limit")));
  await getDb().update(leadSettings).set({
    senderName: text(fd, "sender_name", 80).replace(/[\n"<>]/g, " ").trim(),
    postalAddress: text(fd, "postal_address", 300),
    dailyLimit: limit >= 1 && limit <= 50 ? limit : 15,
    autoSend: fd.get("auto_send") === "yes",
  }).where(eq(leadSettings.id, 1));
  refresh();
}

export async function setAutomation(fd: FormData) {
  await requireAdmin();
  await leadConfig();
  await getDb().update(leadSettings).set({ automation: fd.get("on") === "yes" }).where(eq(leadSettings.id, 1));
  refresh();
}

/** Every city of one kind at once. */
export async function toggleKind(fd: FormData) {
  await requireSession();
  await getDb().update(leadSearches).set({ active: fd.get("active") === "yes" }).where(and(eq(leadSearches.kind, text(fd, "kind", 20)), eq(leadSearches.country, text(fd, "country", 2)), isNull(leadSearches.error)));
  refresh();
}

export async function runNow() {
  await requireSession();
  await runLeads({ most: 50 });
  refresh();
}
