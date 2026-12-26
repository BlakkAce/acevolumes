"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { leadSearches, leadSettings, prospects } from "@/lib/db/schema";
import { COUNTRIES, KINDS } from "@/lib/leads/kinds";
import { addProspects, leadConfig, runLeads, stopEmail } from "@/lib/leads/run";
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

/** Only the ones that were on the screen, not any that arrived since. */
export async function approveAll(fd: FormData) {
  await requireSession();
  const ids = text(fd, "ids", 5000).split(",").map(Number).filter((n) => Number.isSafeInteger(n) && n > 0);
  if (ids.length) await getDb().update(prospects).set({ status: "approved" }).where(and(inArray(prospects.id, ids), eq(prospects.status, "ready")));
  refresh();
}

export async function skip(fd: FormData) {
  await requireSession();
  await getDb().update(prospects).set({ status: "skipped", nextOn: null }).where(and(eq(prospects.id, idOf(fd)), inArray(prospects.status, ["ready", "approved", "contacted", "call"])));
  refresh();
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
    active: fd.get("active") === "yes",
  }).where(eq(leadSettings.id, 1));
  refresh();
}

export async function runNow() {
  await requireSession();
  if (!(await leadConfig()).active) return;
  await runLeads({ sending: true });
  refresh();
}
