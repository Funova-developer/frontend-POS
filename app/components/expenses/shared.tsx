"use client";

import { useMemo, useState } from "react";
import { FaPaperclip } from "react-icons/fa";
import type { BillType, ExpenseStatus } from "../../lib/api/expenseApi";
import { ApiError } from "../../lib/apiClient";
import { todayYmd } from "../../lib/cashText";
import { BILL_TEXT, expenseErrorText, PERIOD_ORDER, PERIOD_TEXT, rangeFor, type Period } from "../../lib/expenseText";
import { formatRupees } from "../../lib/money";
import DatePicker from "../ui/DatePicker";
import { Chip, Tab } from "../cash/ui";

export const errText = (e: unknown): string => (e instanceof ApiError ? expenseErrorText(e.code, e.message, e.details) : "Could not do that. Check the internet and try again.");

/** A new random key for one write. Kept until it succeeds, so a retry after a bad network never makes a second expense. */
export const newKey = (): string => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export const BillChip = ({ type, files }: { type: BillType; files?: number }) => (
  <span className="d-inline-flex align-items-center gap-2">
    <Chip tone={type === "gst" ? "blue" : type === "non_gst" ? "grey" : "amber"}>{BILL_TEXT[type].title}</Chip>
    {type !== "none" && (files ?? 0) > 0 && <span className="d-inline-flex align-items-center gap-1" style={{ fontSize: 12.5, color: "var(--text-secondary)" }} title={`${files} bill file${files === 1 ? "" : "s"}`}><FaPaperclip aria-hidden="true" />{files}</span>}
  </span>
);
export const StatusBadge = ({ status }: { status: ExpenseStatus }) => status === "voided" ? <Chip tone="red">Cancelled</Chip> : null;

/** The period the person is looking at, and the two dates it stands for. */
export function usePeriod(initial: Period = "month") {
  const [period, setPeriod] = useState<Period>(initial);
  const [custom, setCustom] = useState({ from: "", to: "" });
  const today = todayYmd();
  const range = useMemo(() => (period === "custom" ? custom : rangeFor(period, today)), [period, custom, today]);
  return { period, setPeriod, custom, setCustom, range, today };
}

/** Today, Yesterday, This month ... as pills, with two calendars for "Pick dates". */
export function PeriodBar({ state }: { state: ReturnType<typeof usePeriod> }) {
  const { period, setPeriod, custom, setCustom, today } = state;
  return (
    <div className="d-flex flex-wrap align-items-center gap-2">
      <div className="d-flex flex-wrap gap-2" role="group" aria-label="Period">
        {PERIOD_ORDER.map((p) => <Tab key={p} on={period === p} onClick={() => setPeriod(p)}>{PERIOD_TEXT[p]}</Tab>)}
      </div>
      {period === "custom" && (
        <div className="d-flex flex-wrap gap-2 align-items-center">
          <div style={{ width: 200 }}><DatePicker value={custom.from} max={custom.to || today} onChange={(v) => setCustom({ ...custom, from: v })} placeholder="From" aria-label="From date" /></div>
          <span style={{ color: "var(--text-secondary)" }}>to</span>
          <div style={{ width: 200 }}><DatePicker value={custom.to} min={custom.from || undefined} max={today} onChange={(v) => setCustom({ ...custom, to: v })} placeholder="To" aria-label="To date" /></div>
        </div>
      )}
    </div>
  );
}

/** Rows with a bar behind the number: where the money went. The numbers are always written, the bar only helps the eye. */
export function BarList({ rows, empty = "Nothing yet." }: { rows: Array<{ key: string; label: string; paise: number; count: number; hint?: string }>; empty?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.paise));
  if (!rows.length) return <p className="text-secondary mb-0" style={{ fontSize: "0.88rem" }}>{empty}</p>;
  return (
    <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="d-flex justify-content-between gap-3" style={{ fontSize: "0.88rem" }}>
            <span className="text-truncate">{r.label}{r.hint && <span className="text-secondary"> · {r.hint}</span>}</span>
            <span className="text-nowrap fw-semibold" style={{ fontVariantNumeric: "tabular-nums" }}>{formatRupees(r.paise)} <span className="text-secondary fw-normal">({r.count})</span></span>
          </div>
          <div aria-hidden="true" style={{ height: 8, borderRadius: 999, background: "var(--accent-soft)", marginTop: 5 }}>
            <div style={{ height: "100%", width: `${Math.max(2, Math.round((r.paise / max) * 100))}%`, borderRadius: 999, background: "var(--accent)" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Saves a downloaded file (a CSV) through the browser. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
