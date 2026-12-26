import Image from "next/image";
import { dbConfigured } from "@/lib/db";
import { hasAccounts } from "@/lib/studio/accounts";
import { SETUP_CODE, SETUP_CODE_MIN } from "@/lib/studio/config";
import { setUpFirstAdmin, signIn } from "./auth-actions";
import { NEW_PASSWORD_FIELDS, type AuthField } from "./auth-fields";
import { AuthForm } from "./auth-form";
import { CARD } from "./styles";

const EMAIL: AuthField = { name: "email", label: "Email", type: "email", autoComplete: "username" };

export function AuthCard({ title, intro, children }: { title: string; intro?: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <Image src="/brand/logo-ink.png" alt="AceVolumes" width={78} height={52} priority className="mx-auto" />
        <div className={`${CARD} mt-6 p-6 sm:p-8`}>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {intro && <p className="mt-2 text-[15px] text-[var(--fg-muted)]">{intro}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}

/** Sign-in card. Before anyone has an account it becomes the one-time admin setup. */
export async function LoginView({ error }: { error?: "expired" }) {
  if (!dbConfigured()) {
    return <AuthCard title="Connect the database" intro="Accounts live in the database. Add DATABASE_URL to the site's environment variables, then deploy again." />;
  }
  if (!(await hasAccounts())) {
    if (SETUP_CODE.length < SETUP_CODE_MIN) {
      return (
        <AuthCard
          title="Almost ready"
          intro={`Add STUDIO_SETUP_CODE to the site's environment variables, using a new random code of at least ${SETUP_CODE_MIN} characters. Deploy again, then come back here to create the first admin.`}
        />
      );
    }
    return (
      <AuthCard title="Create the first admin" intro="This happens once. After that, everyone signs in with an email and password.">
        <AuthForm
          action={setUpFirstAdmin}
          submit="Create admin account"
          fields={[
            { name: "code", label: "Setup code", type: "password", autoComplete: "off", hint: "The STUDIO_SETUP_CODE from the site's environment variables." },
            { name: "name", label: "Your name", autoComplete: "name" },
            EMAIL,
            ...NEW_PASSWORD_FIELDS,
          ]}
        />
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Sign in" intro={error === "expired" ? "Please sign in to continue." : undefined}>
      <AuthForm
        action={signIn}
        submit="Sign in"
        fields={[EMAIL, { name: "password", label: "Password", type: "password", autoComplete: "current-password" }]}
      />
      <p className="mt-5 text-[14px] text-[var(--fg-muted)]">Forgot your password? Ask an admin for a new password link.</p>
    </AuthCard>
  );
}
