"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import type { PortalState } from "./actions";

/** A form that shows its result, and clears itself after sending when asked to. */
export function PortalForm({
  action,
  hidden,
  clear,
  className,
  children,
}: {
  action: (s: PortalState, fd: FormData) => Promise<PortalState>;
  hidden: Record<string, string | number>;
  clear?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const [state, run, pending] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (clear && state?.done) form.current?.reset();
  }, [clear, state]);
  return (
    <form
      ref={form}
      onSubmit={(e) => {
        // Submitted by hand so a refused answer keeps what the client typed.
        e.preventDefault();
        const button = (e.nativeEvent as SubmitEvent).submitter;
        const fd = new FormData(e.currentTarget, button);
        startTransition(() => run(fd));
      }}
      className={className}
    >
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <fieldset disabled={pending} className="contents">{children}</fieldset>
      {state?.error && <p role="alert" className="mt-3 text-[15px] font-semibold text-[#b3321d]">{state.error}</p>}
      {state?.done && <p role="status" className="mt-3 text-[15px] font-semibold text-[#1a7044]">{state.done}</p>}
    </form>
  );
}
