"use client";

import { useRef, useState } from "react";
import type { Account } from "../../lib/api/cashApi";
import { ApiError } from "../../lib/apiClient";
import { ACCOUNT_NAME, cashErrorText, newKey } from "../../lib/cashText";
import { formatRupees, rupeesToPaise } from "../../lib/money";
import { panel } from "./ui";

/** A readable message for any failed cash call. */
export const errText = (e: unknown): string => {
  if (e instanceof ApiError) return cashErrorText(e.code, e.message, e.details);
  return "Could not do that. Check the internet and try again.";
};

export const Money = ({ paise, strong, tone }: { paise: number | null | undefined; strong?: boolean; tone?: "good" | "bad" }) => (
  <span className={strong ? "fw-bold" : undefined} style={{ fontVariantNumeric: "tabular-nums", color: tone === "bad" ? "#b42318" : tone === "good" ? "#067647" : undefined }}>{formatRupees(paise)}</span>
);

/** A big number with a label, the way every money screen starts. */
export const Stat = ({ icon, label, value, hint, tone, onClick }: {
  icon: React.ReactNode; label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "danger" | "warning" | "good"; onClick?: () => void;
}) => {
  const color = tone === "danger" ? "#b42318" : tone === "warning" ? "#b54708" : tone === "good" ? "#067647" : "var(--accent)";
  const body = (
    <div className="p-3 h-100 text-start w-100" style={panel}>
      <div className="d-flex align-items-center gap-2 text-secondary" style={{ fontSize: "0.8rem" }}><span style={{ color }}>{icon}</span>{label}</div>
      <div className="fw-bold mt-1" style={{ fontSize: "1.55rem", lineHeight: 1.1, fontVariantNumeric: "tabular-nums", color: tone ? color : undefined }}>{value}</div>
      {hint && <div className="text-secondary mt-1" style={{ fontSize: "0.76rem" }}>{hint}</div>}
    </div>
  );
  return onClick ? <button type="button" className="border-0 bg-transparent p-0 w-100 h-100" onClick={onClick}>{body}</button> : body;
};

export const accountOptions = (pettyOn: boolean) => (["main", "petty"] as Account[]).filter((a) => a === "main" || pettyOn).map((a) => ({ value: a, label: ACCOUNT_NAME[a] }));

/** The key of one cash action. It stays the same while the person retries and changes after success, so a retry never makes a second entry. */
export function useActionKey() {
  const ref = useRef<string>(newKey());
  return { key: () => ref.current, renew: () => { ref.current = newKey(); } };
}

/** An amount box in rupees. Gives back paise, or null while the text is not a valid amount. */
export function useRupees(initial = "") {
  const [text, setText] = useState(initial);
  const paise = text.trim() === "" ? null : rupeesToPaise(text);
  return { text, setText, paise, invalid: text.trim() !== "" && paise === null };
}

export const RupeeInput = ({ id, value, onChange, invalid, placeholder = "0", autoFocus, disabled, ...rest }: {
  id?: string; value: string; onChange: (v: string) => void; invalid?: boolean; placeholder?: string; autoFocus?: boolean; disabled?: boolean; "aria-describedby"?: string; "aria-invalid"?: true; "aria-required"?: true;
}) => (
  <div className="input-group">
    <span className="input-group-text">₹</span>
    <input id={id} className="form-control fv-input" inputMode="decimal" autoComplete="off" placeholder={placeholder} value={value} autoFocus={autoFocus} disabled={disabled}
      aria-invalid={invalid ? true : rest["aria-invalid"]} aria-describedby={rest["aria-describedby"]} aria-required={rest["aria-required"]} onChange={(e) => onChange(e.target.value)} style={{ fontVariantNumeric: "tabular-nums" }} />
  </div>
);

export const when = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "-";
export const timeOnly = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "-";

/** A round filter button. */
export function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={on} className={`pos-pill ${on ? "active" : ""}`} onClick={onClick}>{children}</button>;
}
