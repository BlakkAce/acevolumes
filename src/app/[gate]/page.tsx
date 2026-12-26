import { redirect } from "next/navigation";
import { studioAccess } from "@/lib/studio/access";
import { LoginView } from "./login-view";

export default async function GatePage({ params }: { params: Promise<{ gate: string }> }) {
  const { gate } = await params;
  const { member } = await studioAccess(gate);
  if (member) redirect(`/${gate}/dashboard`);
  return <LoginView />;
}
