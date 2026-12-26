import { connection } from "next/server";
import { notFound } from "next/navigation";
import { STUDIO_PATH, studioConfigured } from "./config";
import { currentMember, type Member } from "./session";

/** The gate a studio page passes: wrong path is a 404, then sign-in, then role. */
export async function studioAccess(
  gate: string,
  need: "member" | "admin" = "member",
): Promise<{ member: Member; blocked?: undefined } | { member?: undefined; blocked: "login" | "admin" }> {
  if (gate !== STUDIO_PATH) notFound();
  await connection();
  if (!studioConfigured()) notFound();
  const member = await currentMember();
  if (!member) return { blocked: "login" };
  if (need === "admin" && member.role !== "admin") return { blocked: "admin" };
  return { member };
}
