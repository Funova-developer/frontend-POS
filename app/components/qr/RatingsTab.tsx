"use client";

import { useCallback, useEffect, useState } from "react";
import { FaStar } from "react-icons/fa";
import type { FeedbackRow, FeedbackSummary, QrApi } from "../../lib/api/qrApi";
import { ApiError } from "../../lib/apiClient";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import { useLiveStream } from "../../lib/useLiveStream";
import Button from "../ui/Button";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { AskModal, Section } from "./shared";

const TAG_NAME: Record<string, string> = { food: "Food", service: "Service", ambience: "Ambience", price: "Price", speed: "Speed", cleanliness: "Cleanliness" };
type Filter = "new" | "low" | "all";

const Stars = ({ n }: { n: number }) => (
  <span aria-label={`${n} of 5 stars`} style={{ color: n <= 2 ? "#d23b3b" : n === 3 ? "#e0902a" : "#1c9a52", display: "inline-flex", gap: 2, flexShrink: 0 }}>
    {[1, 2, 3, 4, 5].map((i) => <FaStar key={i} size={13} style={{ opacity: i <= n ? 1 : 0.2 }} />)}
  </span>
);

/** What guests said after their meal. Low ratings come first so the manager can call the guest or fix the problem the same day. */
export default function RatingsTab({ api, outletId, canSeeGuests }: { api: QrApi; outletId: string | null; canSeeGuests: boolean }) {
  const [sum, setSum] = useState<FeedbackSummary | null>(null);
  const [rows, setRows] = useState<FeedbackRow[] | null>(null);
  const [days, setDays] = useState(30);
  const [filter, setFilter] = useState<Filter>("new");
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState<FeedbackRow | null>(null);
  const { run, busy } = useAction();

  const load = useCallback(async () => {
    try {
      const s = await api.feedbackSummary(days);
      const r = await api.feedback(filter === "all" ? "all" : "new", filter === "low" ? Math.max(1, s.low_rating_at || 2) : undefined);
      setSum(s); setRows(r.data); setError(null);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the ratings."); }
  }, [api, days, filter]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  useLiveStream({ outletId, channels: ["service"], onChange: () => void load(), pollSeconds: 30 });

  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!sum || !rows) return <LoadingState label="Loading ratings..." />;
  const top = Math.max(1, ...sum.stars);

  return (
    <div>
      <div className="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Period">
        {[7, 30, 90].map((d) => <button key={d} type="button" className={`pos-pill ${days === d ? "active" : ""}`} onClick={() => setDays(d)}>Last {d} days</button>)}
      </div>
      <Section title="How guests rate you" subtitle={sum.total === 0 ? "No ratings in this period yet." : `${sum.total} ratings${sum.answered_percent !== null ? ` · ${sum.answered_percent}% of visits answered` : ""}`}>
        <div className="row g-4 align-items-center">
          <div className="col-12 col-md-4 text-center">
            <div className="fw-bold" style={{ fontSize: "2.6rem", lineHeight: 1 }}>{sum.average ?? "—"}</div>
            <div className="text-secondary small">average out of 5</div>
            {sum.unseen_low > 0 && <div className="mt-2"><StatusChip tone="danger">{sum.unseen_low} low {sum.unseen_low === 1 ? "rating" : "ratings"} not seen</StatusChip></div>}
          </div>
          <div className="col-12 col-md-8">
            {[5, 4, 3, 2, 1].map((n) => (
              <div key={n} className="d-flex align-items-center gap-2 mb-1" style={{ fontSize: "0.82rem" }}>
                <span style={{ width: 14 }}>{n}</span><FaStar size={11} color="#f5b301" />
                <div className="flex-grow-1 rounded-pill" style={{ height: 8, background: "var(--bg-surface-muted)" }}>
                  <div className="rounded-pill" style={{ width: `${(sum.stars[n - 1] / top) * 100}%`, height: 8, background: n <= 2 ? "#d23b3b" : n === 3 ? "#e0902a" : "#1c9a52" }} />
                </div>
                <span className="tabular-nums text-secondary" style={{ width: 28, textAlign: "right" }}>{sum.stars[n - 1]}</span>
              </div>
            ))}
          </div>
        </div>
      </Section>

      <div className="d-flex flex-wrap gap-2 mb-2" role="tablist">
        {([["new", `Not seen yet (${sum.new_count})`], ["low", "Low ratings"], ["all", "Everything"]] as Array<[Filter, string]>).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={filter === id} className={`pos-pill ${filter === id ? "active" : ""}`} onClick={() => setFilter(id)}>{label}</button>
        ))}
      </div>
      {rows.length === 0 ? <EmptyState title="Nothing here" description={filter === "new" ? "Every rating has been seen. Good work." : "No ratings match this."} /> : rows.map((r) => (
        <div key={r.id} className="pos-surface-muted rounded-3 p-3 mb-2">
          <div className="d-flex flex-wrap justify-content-between gap-2">
            <div className="d-flex align-items-center gap-2"><Stars n={r.rating} /><span className="fw-semibold">{r.table ?? "Pickup"}</span><span className="text-secondary small">{r.nickname ?? "Guest"}{r.phone ? ` · ${r.phone}` : ""}</span></div>
            <span className="text-secondary small">{new Date(r.created_at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
          </div>
          {r.comment && <p className="mb-1 mt-2">“{r.comment}”</p>}
          {r.tags.length > 0 && <div className="d-flex flex-wrap gap-1 mt-1">{r.tags.map((t) => <span key={t} className="pos-pill" style={{ minHeight: 26, fontSize: "0.72rem", cursor: "default" }}>{TAG_NAME[t] ?? t}</span>)}</div>}
          {canSeeGuests && r.customer && <div className="text-secondary small mt-2">Regular guest: {r.customer.name ?? "—"} · {r.customer.visits} visits · {formatRupees(r.customer.spend_paise)} spent{r.customer.points ? ` · ${r.customer.points} points` : ""}</div>}
          <div className="d-flex align-items-center justify-content-between mt-2">
            <span className="text-secondary small">{r.status === "seen" ? `Seen by ${r.seen_by ?? "staff"}${r.staff_note ? ` · ${r.staff_note}` : ""}` : "Not seen yet"}</span>
            {r.status === "new" && <Button size="sm" variant="secondary" onClick={() => setAsk(r)}>Mark as seen</Button>}
          </div>
        </div>
      ))}
      <AskModal open={!!ask} title="Mark as seen" description="You can add what you did, for the next manager." label="What was done (optional)" placeholder="Called the guest, offered a free dessert" confirmLabel="Mark as seen" busy={busy}
        suggestions={["Called the guest", "Spoke to the kitchen", "Nothing to do"]} onCancel={() => setAsk(null)}
        onConfirm={async (text) => { if (!ask) return; const ok = await run(() => api.feedbackSeen(ask.id, text || undefined), { success: "Saved.", successTitle: "Seen" }); if (ok !== undefined) { setAsk(null); await load(); } }} />
    </div>
  );
}
