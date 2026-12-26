import { and, eq } from "drizzle-orm";
import { dbConfigured, getDb } from "@/lib/db";
import { clients, portals } from "@/lib/db/schema";
import { isShareToken } from "./documents";

/** The client a private link belongs to, or null if the link is wrong, closed or replaced. */
export async function portalClient(token: string) {
  if (!dbConfigured() || !isShareToken(token)) return null;
  const [row] = await getDb()
    .select({ id: clients.id, name: clients.name, company: clients.company })
    .from(portals)
    .innerJoin(clients, eq(clients.id, portals.clientId))
    .where(and(eq(portals.token, token), eq(portals.open, true)));
  return row ?? null;
}
