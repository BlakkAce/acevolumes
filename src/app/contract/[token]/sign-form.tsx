"use client";

import { useActionState } from "react";
import { signContract } from "./actions";

const FIELD = "h-12 w-full rounded-xl border hairline bg-white px-3 text-[16px] outline-none focus:border-[var(--fg)]";

export function SignForm({ token, hash }: { token: string; hash: string }) {
  const [state, run, pending] = useActionState(signContract, null);
  return (
    <form action={run} className="mt-10 space-y-4 rounded-xl bg-[var(--bg-2)] p-5 sm:p-7 print:hidden">
      <h2 className="text-xl font-semibold">Sign this agreement</h2>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="hash" value={hash} />
      {state?.error && <p role="alert" className="rounded-xl bg-[#b3321d] px-4 py-3 text-[15px] font-semibold text-white">{state.error}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="mb-1.5 block text-[15px] font-semibold">Full name</label>
          <input id="name" name="name" required minLength={2} maxLength={160} autoComplete="name" className={FIELD} />
        </div>
        <div>
          <label htmlFor="email" className="mb-1.5 block text-[15px] font-semibold">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" className={FIELD} />
        </div>
      </div>
      <label className="flex cursor-pointer items-start gap-3 text-[15px]">
        <input type="checkbox" name="agree" value="yes" required className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--fg)]" />
        I have read this agreement, I agree to it, and typing my name here is my signature.
      </label>
      <button type="submit" disabled={pending} className="h-12 cursor-pointer rounded-xl bg-[var(--accent)] px-6 text-[16px] font-semibold text-[var(--accent-fg)] disabled:opacity-70">
        {pending ? "Signing" : "Sign agreement"}
      </button>
      <p className="text-[14px]">We record your name, email, the date and time, your internet address and your device with the signature.</p>
    </form>
  );
}
