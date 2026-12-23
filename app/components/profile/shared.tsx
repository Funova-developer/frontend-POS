"use client";

import { ReactNode } from "react";
import { FaCheckCircle, FaExclamationCircle } from "react-icons/fa";

/** A white card with a title, one line saying what it is for, and an optional status on the right. */
export function SectionCard({
  title,
  description,
  icon,
  status,
  children,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  status?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="pos-surface p-4 mb-3 w-100">
      <div className="d-flex align-items-start justify-content-between gap-3 mb-3">
        <div className="d-flex align-items-start gap-3">
          {icon && (
            <span
              className="d-inline-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
              style={{ width: 36, height: 36, background: "var(--accent-soft)", color: "var(--accent)" }}
              aria-hidden="true"
            >
              {icon}
            </span>
          )}
          <div>
            <h2 className="h6 fw-bold mb-1">{title}</h2>
            {description && (
              <p className="mb-0" style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                {description}
              </p>
            )}
          </div>
        </div>
        {status && <div className="flex-shrink-0 text-nowrap">{status}</div>}
      </div>
      {children}
    </section>
  );
}

/** "12 minutes ago", "Yesterday", "3 Mar 2026". */
export function timeAgo(iso?: string | null): string {
  if (!iso) return "—";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "—";
  const secs = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (secs < 60) return "Just now";
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  const days = Math.round(hrs / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function fullDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function countdown(secs: number): string {
  return `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
}

export function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/** Green tick when confirmed, yellow warning until then. */
export function VerifiedBadge({ ok, yes = "Verified", no = "Not verified" }: { ok: boolean; yes?: string; no?: string }) {
  return (
    <span className={`fv-chip ${ok ? "fv-chip-success" : "fv-chip-warning"}`}>
      {ok ? <FaCheckCircle size={11} aria-hidden="true" /> : <FaExclamationCircle size={11} aria-hidden="true" />}
      {ok ? yes : no}
    </span>
  );
}
