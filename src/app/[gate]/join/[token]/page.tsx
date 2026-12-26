import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { dbConfigured } from "@/lib/db";
import { memberByInvite } from "@/lib/studio/accounts";
import { STUDIO_PATH, studioConfigured } from "@/lib/studio/config";
import { acceptInvite } from "../../auth-actions";
import { NEW_PASSWORD_FIELDS } from "../../auth-fields";
import { AuthForm } from "../../auth-form";
import { AuthCard } from "../../login-view";

export const metadata: Metadata = { referrer: "no-referrer" };

export default async function JoinPage({ params }: { params: Promise<{ gate: string; token: string }> }) {
  const { gate, token } = await params;
  if (gate !== STUDIO_PATH) notFound();
  await connection();
  if (!studioConfigured() || !dbConfigured()) notFound();
  const m = await memberByInvite(token);
  if (!m) {
    return <AuthCard title="This link no longer works" intro="It has expired or was already used. Ask an admin for a new one." />;
  }
  return (
    <AuthCard title={`Welcome, ${m.name}`} intro={`Choose a password. You will sign in with ${m.email}.`}>
      <AuthForm action={acceptInvite} submit="Save and sign in" fields={NEW_PASSWORD_FIELDS} hidden={{ token }} />
    </AuthCard>
  );
}
