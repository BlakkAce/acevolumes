"use client";

import { useActionState, useState } from "react";
import { INPUT, LABEL, PRIMARY, SECONDARY } from "../styles";
import { addMember, newLink, type LinkState } from "./actions";

function Result({ state }: { state: LinkState }) {
  const [copied, setCopied] = useState<string | null>(null);
  if (state?.error) return <p role="alert" className="text-[15px] font-semibold text-[#b3321d]">{state.error}</p>;
  if (!state?.path) return null;
  const url = window.location.origin + state.path;
  return (
    <div role="status" className="rounded-xl bg-[var(--bg-2)] p-4">
      <p className="text-[15px] font-semibold">Send this private link to {state.name}</p>
      <p className="mt-1 text-[14px]">It lets them choose a password. It works once, for 7 days, and is shown only now.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input readOnly value={url} aria-label="Private link" onFocus={(e) => e.target.select()} className={`${INPUT} min-w-0 flex-1 basis-56`} />
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(url), () => setCopied(null))}
          className={PRIMARY}
        >
          {copied === url ? "Copied" : "Copy link"}
        </button>
      </div>
    </div>
  );
}

export function AddMemberForm() {
  const [state, run, pending] = useActionState(addMember, null);
  return (
    <form action={run} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="member-name" className={LABEL}>Name</label>
          <input id="member-name" name="name" required maxLength={120} autoComplete="off" className={INPUT} />
        </div>
        <div>
          <label htmlFor="member-email" className={LABEL}>Email</label>
          <input id="member-email" name="email" type="email" required autoComplete="off" className={INPUT} />
        </div>
      </div>
      <div>
        <label htmlFor="member-role" className={LABEL}>Access</label>
        <select id="member-role" name="role" defaultValue="member" className={INPUT}>
          <option value="member">Team member: deals, clients, lead finder, offers and content drafts</option>
          <option value="admin">Admin: everything, including invoices, settings and team</option>
        </select>
      </div>
      <button type="submit" disabled={pending} className={PRIMARY}>{pending ? "Adding" : "Add to team"}</button>
      <Result state={state} />
    </form>
  );
}

export function NewLinkForm({ id, label }: { id: number; label: string }) {
  const [state, run, pending] = useActionState(newLink, null);
  return (
    <form action={run} className={state ? "basis-full space-y-3" : ""}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className={SECONDARY}>{pending ? "Making link" : label}</button>
      <Result state={state} />
    </form>
  );
}
