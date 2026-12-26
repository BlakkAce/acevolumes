import { studioAccess } from "@/lib/studio/access";
import { changePassword } from "../auth-actions";
import { NEW_PASSWORD_FIELDS } from "../auth-fields";
import { AuthForm } from "../auth-form";
import { Blocked, CARD } from "../ui";

export default async function AccountPage({ params }: { params: Promise<{ gate: string }> }) {
  const { gate } = await params;
  const { member, blocked } = await studioAccess(gate);
  if (blocked) return <Blocked state={blocked} />;
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">My account</h1>
      <p className="mt-2 text-[16px]">
        {member.name}, {member.email}. You have {member.role === "admin" ? "admin" : "team member"} access.
      </p>
      <section className={`${CARD} mt-6 p-5 sm:p-7`}>
        <h2 className="mb-5 text-xl font-semibold">Change password</h2>
        <AuthForm
          action={changePassword}
          submit="Change password"
          fields={[
            { name: "current", label: "Current password", type: "password", autoComplete: "current-password" },
            ...NEW_PASSWORD_FIELDS,
          ]}
        />
      </section>
    </div>
  );
}
