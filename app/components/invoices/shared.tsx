"use client";

import { useEffect, useState } from "react";
import type { HsnEntry, InvoicingApi } from "../../lib/api/invoicingApi";
import { ApiError } from "../../lib/apiClient";
import { GST_STATES } from "../../lib/gstStates";
import { invoiceErrorText } from "../../lib/invoiceText";
import Select from "../ui/Select";

export const errText = (e: unknown) => {
  if (!(e instanceof ApiError)) return "Could not do that. Check the internet and try again.";
  return invoiceErrorText(e.code, e.message || "Could not do that.");
};

/** Pick an Indian state or union territory (the two digit GST code is kept behind the name). */
export function StatePick({ value, onChange, id, invalid, placeholder = "Choose the state" }: { value: string; onChange: (code: string) => void; id?: string; invalid?: boolean; placeholder?: string }) {
  return (
    <Select id={id} value={value} onValueChange={onChange} searchable placeholder={placeholder} aria-invalid={invalid ? "true" : undefined}
      options={GST_STATES.map((s) => ({ value: s.code, label: `${s.name} (${s.code})` }))} />
  );
}

/** The list of HSN / SAC codes with their usual GST rate, loaded once for the page. */
export function useHsn(api: InvoicingApi) {
  const [list, setList] = useState<HsnEntry[]>([]);
  useEffect(() => {
    let live = true;
    api.hsn().then((r) => { if (live) setList(r.data); }).catch(() => { /* the codes can still be typed by hand */ });
    return () => { live = false; };
  }, [api]);
  return list;
}

export const Money = ({ paise, strong }: { paise: number; strong?: boolean }) => (
  <span className={strong ? "fw-bold" : undefined} style={{ fontVariantNumeric: "tabular-nums" }}>{paiseText(paise)}</span>
);
import { formatRupees } from "../../lib/money";
const paiseText = (p: number) => formatRupees(p);
