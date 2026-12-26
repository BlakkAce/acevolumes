"use client";

import { useActionState } from "react";
import { answerProposal } from "./actions";

export function AnswerForm({ token, version }: { token: string; version: number }) {
  const [state, run, pending] = useActionState(answerProposal, null);
  return (
    <form action={run} className="mt-10 rounded-xl bg-[var(--bg-2)] p-5 sm:p-7 print:hidden">
      <h2 className="text-xl font-semibold">Your answer</h2>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="version" value={version} />
      {state?.error && <p role="alert" className="mt-4 rounded-xl bg-[#b3321d] px-4 py-3 text-[15px] font-semibold text-white">{state.error}</p>}
      <label htmlFor="name" className="mb-1.5 mt-4 block text-[15px] font-semibold">Your full name</label>
      <input id="name" name="name" required minLength={2} maxLength={160} autoComplete="name" className="h-12 w-full rounded-xl border hairline bg-white px-3 text-[16px] outline-none focus:border-[var(--fg)]" />
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" name="answer" value="accept" disabled={pending} className="h-12 cursor-pointer rounded-xl bg-[var(--accent)] px-6 text-[16px] font-semibold text-[var(--accent-fg)] disabled:opacity-70">
          {pending ? "One moment" : "Accept proposal"}
        </button>
        <button type="submit" name="answer" value="decline" disabled={pending} className="h-12 cursor-pointer rounded-xl border hairline bg-white px-6 text-[16px] font-semibold">
          Decline
        </button>
      </div>
      <p className="mt-4 text-[14px]">Accepting tells us to prepare the agreement. Nothing is owed until you sign it.</p>
    </form>
  );
}
