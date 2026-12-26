// Reading and cleaning form fields, shared by the studio's server actions.
import { CURRENCY_CHOICES } from "@/lib/currency";

export const text = (fd: FormData, k: string, max = 300) =>
  String(fd.get(k) ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);

/** A database id, or 0, which matches no row. */
export const idOf = (fd: FormData, k = "id") => {
  const n = Number(fd.get(k));
  return Number.isSafeInteger(n) && n > 0 && n < 2 ** 31 ? n : 0;
};

export const amountOf = (fd: FormData, k = "amount") => {
  const n = Number(text(fd, k, 30).replace(/[^\d.]/g, ""));
  return n > 0 && n < 1e10 ? Math.round(n * 100) / 100 : 0;
};

/** A real calendar date as YYYY-MM-DD, or null. */
export const dateOf = (fd: FormData, k: string) => {
  const v = text(fd, k, 10);
  const d = new Date(`${v}T00:00:00Z`);
  return /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v) ? v : null;
};

export const currencyOf = (fd: FormData) => {
  const c = text(fd, "currency", 3).toUpperCase();
  return CURRENCY_CHOICES.includes(c) ? c : "USD";
};

/** Only web links, so a stored link can never run code when clicked. */
export const linkOf = (fd: FormData, k = "url") => {
  try {
    const u = new URL(text(fd, k, 1000));
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
};

export const today = () => new Date().toISOString().slice(0, 10);
export const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const niceDay = (d: string | Date | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
