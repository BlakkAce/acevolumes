import { STUDIO_PATH } from "@/lib/studio/config";
import { LoginView } from "./login-view";
import { PRIMARY } from "./styles";

export * from "./styles";

export function NoAccess() {
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">This page is for admins</h1>
      <p className="mt-3 text-[16px]">Your account does not include this area. If you need it, ask an admin to change your access.</p>
      <a href={`/${STUDIO_PATH}/dashboard`} className={`${PRIMARY} mt-6`}>Back to the dashboard</a>
    </div>
  );
}

export function Blocked({ state }: { state: "login" | "admin" }) {
  return state === "login" ? <LoginView error="expired" /> : <NoAccess />;
}
