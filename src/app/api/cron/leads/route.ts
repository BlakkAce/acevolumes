import { NextResponse } from "next/server";
import { leadConfig, runLeads } from "@/lib/leads/run";

export const maxDuration = 300;

// Vercel Cron: daily, 14:00 to 14:59 UTC (morning in the US, afternoon in
// Lagos). Finds and checks every day; emails go out Monday to Friday only.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "cron secret not configured" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!process.env.DATABASE_URL) return NextResponse.json({ error: "database not configured" }, { status: 503 });
  try {
    if (!(await leadConfig()).active) return NextResponse.json({ ok: true, result: "Switched off" });
    const weekday = ![0, 6].includes(new Date().getUTCDay());
    return NextResponse.json({ ok: true, result: await runLeads({ sending: weekday }) });
  } catch (e) {
    console.error("lead finder failed", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
