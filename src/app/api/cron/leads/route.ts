import { NextResponse } from "next/server";
import { leadConfig, runLeads } from "@/lib/leads/run";

export const maxDuration = 300;

// Vercel Cron: vercel.json lists this once for each hour, because the free plan
// runs an entry only once a day. Hourly batches also let the free database
// sleep in between; every five minutes would use up its monthly allowance.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "cron secret not configured" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!process.env.DATABASE_URL) return NextResponse.json({ error: "database not configured" }, { status: 503 });
  try {
    const s = await leadConfig();
    if (!s.automation) return NextResponse.json({ ok: true, result: "Automation is off" });
    // Emails: weekdays, 13:00 to 21:59 UTC (working hours in the US, afternoon in Lagos), spread out.
    const now = new Date();
    const open = ![0, 6].includes(now.getUTCDay()) && now.getUTCHours() >= 13 && now.getUTCHours() < 22;
    return NextResponse.json({ ok: true, result: await runLeads({ most: open ? Math.ceil(s.dailyLimit / 7) : 0 }) });
  } catch (e) {
    console.error("lead finder failed", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
