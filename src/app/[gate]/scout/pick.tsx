"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { INPUT, SECONDARY } from "../styles";
import { saveEmail } from "./actions";

/** Ticks or clears every lead on the page. The boxes belong to the form with id "pick". */
export function PickAll({ count }: { count: number }) {
  return (
    <label className="flex h-11 cursor-pointer items-center gap-3 text-[15px] font-semibold">
      <input
        type="checkbox"
        className="size-5 accent-[var(--accent)]"
        onChange={(e) => document.querySelectorAll<HTMLInputElement>('input[name="ids"][form="pick"]').forEach((b) => { b.checked = e.target.checked; })}
      />
      Select all {count} on this page
    </label>
  );
}

export function PickButton({ action, className, children }: { action: (fd: FormData) => Promise<void>; className: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <button formAction={action} disabled={pending} className={`${className} disabled:opacity-60`}>{pending ? "Working…" : children}</button>;
}

export function EmailForm({ id }: { id: number }) {
  const [problem, act, pending] = useActionState(saveEmail, null);
  return (
    <form action={act} className="flex flex-wrap items-center gap-2 pb-2">
      <input type="hidden" name="id" value={id} />
      <input name="email" type="email" required maxLength={200} aria-label="Their email address" placeholder="name@business.com" className={`${INPUT} sm:!w-72`} />
      <button disabled={pending} className={SECONDARY}>{pending ? "Checking…" : "Save and make ready"}</button>
      {problem && <p role="alert" className="w-full text-[15px] text-[#b3321d]">{problem}</p>}
    </form>
  );
}
