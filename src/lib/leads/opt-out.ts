import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { prospects } from "@/lib/db/schema";
import { stopEmail } from "./run";

export async function optOut(token: string): Promise<boolean> {
  if (!/^[\w-]{20,40}$/.test(token)) return false;
  const [p] = await getDb().select({ email: prospects.email }).from(prospects).where(eq(prospects.token, token));
  if (!p?.email) return false;
  await stopEmail(p.email, "They asked us to stop");
  return true;
}
