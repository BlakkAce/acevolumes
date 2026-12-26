"use client";

import { useState, useSyncExternalStore } from "react";
import { INPUT, PRIMARY, SECONDARY } from "../styles";

const never = () => () => {};

/** The client's private link, with copy and email buttons. The email opens in your own mail app. */
export function ShareLink({ path, email, subject }: { path: string; email?: string | null; subject: string }) {
  const origin = useSyncExternalStore(never, () => window.location.origin, () => "");
  const [copied, setCopied] = useState(false);
  const url = origin + path;
  const mail = `mailto:${email ?? ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`Hello,\n\nHere is the link:\n${url}\n\nReply here with any questions.`)}`;
  return (
    <div className="flex flex-wrap gap-2">
      <input readOnly value={url} aria-label="Client link" onFocus={(e) => e.target.select()} className={`${INPUT} basis-full`} />
      <button type="button" onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false))} className={PRIMARY}>
        {copied ? "Copied" : "Copy link"}
      </button>
      <a href={mail} className={SECONDARY}>Email it</a>
      <a href={path} target="_blank" rel="noopener" className={SECONDARY}>View as client</a>
    </div>
  );
}
