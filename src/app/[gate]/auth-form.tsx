"use client";

import { useActionState } from "react";
import type { FormState } from "./auth-actions";
import type { AuthField } from "./auth-fields";
import { INPUT, LABEL, PRIMARY } from "./styles";

export function AuthForm({
  action,
  fields,
  submit,
  hidden,
}: {
  action: (state: FormState, fd: FormData) => Promise<FormState>;
  fields: AuthField[];
  submit: string;
  hidden?: Record<string, string>;
}) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run} className="space-y-4">
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {state?.error && (
        <p role="alert" className="rounded-xl bg-[#b3321d] px-4 py-3 text-[15px] font-semibold text-white">{state.error}</p>
      )}
      {state?.done && (
        <p role="status" className="rounded-xl bg-[#1a7044] px-4 py-3 text-[15px] font-semibold text-white">{state.done}</p>
      )}
      {fields.map((f) => (
        <div key={f.name}>
          <label htmlFor={`auth-${f.name}`} className={LABEL}>{f.label}</label>
          <input
            id={`auth-${f.name}`}
            name={f.name}
            type={f.type ?? "text"}
            required
            autoComplete={f.autoComplete}
            minLength={f.minLength}
            maxLength={200}
            aria-describedby={f.hint ? `auth-${f.name}-hint` : undefined}
            className={INPUT}
          />
          {f.hint && <p id={`auth-${f.name}-hint`} className="mt-1.5 text-[14px] text-[var(--fg-muted)]">{f.hint}</p>}
        </div>
      ))}
      <button type="submit" disabled={pending} className={`${PRIMARY} w-full disabled:opacity-70`}>
        {pending ? "One moment" : submit}
      </button>
    </form>
  );
}
