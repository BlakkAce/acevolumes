"use client";

import { useFormStatus } from "react-dom";
import { PRIMARY } from "../styles";

export function RunButton() {
  const { pending } = useFormStatus();
  return (
    <>
      <button disabled={pending} className={`${PRIMARY} disabled:opacity-60`}>{pending ? "Working…" : "Run it now"}</button>
      <span role="status" className="text-[14px]">{pending && "This takes up to four minutes. You can leave this page."}</span>
    </>
  );
}
