"use client";

import { useCallback, useState } from "react";
import { FaBan, FaCheckCircle, FaKey, FaPlus, FaTimes } from "react-icons/fa";
import { diningApi, type DiningTable } from "../../lib/api/diningApi";
import { type Visit, type QrApi } from "../../lib/api/qrApi";
import { ApiError } from "../../lib/apiClient";
import { timeAgo } from "../../lib/format";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { usePolling } from "./shared";

/** Tables where guests are ordering from their phones right now. */
export default function VisitsTab({ api, outletId }: { api: QrApi; outletId: string }) {
  const [rows, setRows] = useState<Visit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState<Visit | null>(null);
  const [opening, setOpening] = useState(false);
  const { run, busy } = useAction();

  const load = useCallback(async () => {
    try { setRows((await api.visits()).data.filter((v) => v.status === "active")); setError(null); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the tables."); }
  }, [api]);
  usePolling(load, 10000);

  const act = async (fn: () => Promise<unknown>, success: string) => { const ok = await run(fn, { success, successTitle: "Saved" }); if (ok !== undefined) await load(); };

  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows) return <LoadingState label="Loading tables..." />;

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-3 gap-2 flex-wrap">
        <div className="text-secondary small">{rows.length === 0 ? "No table is ordering from the phone right now." : `${rows.length} table${rows.length === 1 ? "" : "s"} ordering from the phone`}</div>
        <Button variant="secondary" leftIcon={<FaPlus size={11} />} onClick={() => setOpening(true)}>Open a table for guests</Button>
      </div>
      {rows.length === 0 ? <EmptyState title="Nobody is ordering yet" description="When a guest scans a table QR, the table shows here with its 4 digit code." /> : (
        <div className="row g-3">
          {rows.map((v) => (
            <div key={v.id} className="col-12 col-lg-6">
              <div className="qc-card h-100 mb-0">
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <div>
                    <div className="fw-bold">{v.kind === "pickup" ? "Pickup" : v.table.name} <span className="text-secondary fw-normal small">{v.kind === "pickup" ? "" : v.table.floor_name}</span></div>
                    <div className="text-secondary small">Started {timeAgo(v.opened_at)}{v.order_no ? ` · Order #${v.order_no}` : ""}{v.covers ? ` · ${v.covers} guests` : ""}</div>
                  </div>
                  {v.pending_orders > 0 ? <StatusChip tone="warning">{v.pending_orders} to accept</StatusChip> : null}
                </div>
                {v.table_code && (
                  <div className="d-flex align-items-center gap-3 my-3 rounded-3 px-3 py-2 pos-surface-muted">
                    <div>
                      <div className="text-secondary" style={{ fontSize: "0.72rem" }}>Table code (tell the guests)</div>
                      <div className="fw-bold tabular-nums" style={{ fontSize: "1.6rem", letterSpacing: "0.25em" }}>{v.table_code}</div>
                    </div>
                    <Button size="sm" variant="secondary" className="ms-auto" leftIcon={<FaKey size={11} />} disabled={busy} onClick={() => void act(() => api.newCode(v.id), "A new code is ready. The old one stops working.")}>New code</Button>
                  </div>
                )}
                <Progress items={v.items ?? []} />
                <div className="d-flex flex-wrap gap-2 mb-3">
                  {v.participants.length === 0 ? <span className="text-secondary small">No phone joined yet.</span> : v.participants.map((p) => (
                    <span key={p.id} className="d-inline-flex align-items-center gap-2 rounded-pill border px-2 py-1" style={{ fontSize: "0.8rem", opacity: p.banned ? 0.6 : 1 }}>
                      {p.verified ? <FaCheckCircle className="text-success" size={11} aria-label="Typed the table code" /> : null}
                      {p.nickname ?? "Guest"}
                      <button type="button" className="btn btn-sm p-0 border-0" aria-label={p.banned ? `Let ${p.nickname ?? "guest"} back in` : `Block ${p.nickname ?? "guest"}`} title={p.banned ? "Let back in" : "Block this phone"} disabled={busy}
                        onClick={() => void act(() => (p.banned ? api.unblockPhone(v.id, p.id) : api.blockPhone(v.id, p.id)), p.banned ? "Let back in." : "This phone is blocked.")}>
                        {p.banned ? <FaCheckCircle size={11} /> : <FaBan size={11} />}
                      </button>
                    </span>
                  ))}
                </div>
                <div className="text-end"><Button size="sm" variant="danger-soft" leftIcon={<FaTimes size={11} />} onClick={() => setClosing(v)}>End phone ordering</Button></div>
              </div>
            </div>
          ))}
        </div>
      )}
      <ConfirmDialog open={closing !== null} title="End phone ordering here?" description="Guests can no longer send orders from their phones. Orders already accepted stay on the bill." confirmLabel="End it" danger submitting={busy}
        onCancel={() => setClosing(null)} onConfirm={async () => { const v = closing; if (!v) return; const ok = await run(() => api.closeVisit(v.id), { success: "Phone ordering ended.", successTitle: "Done" }); if (ok) { setClosing(null); await load(); } }} />
      {opening && <OpenModal api={api} outletId={outletId} onClose={() => setOpening(false)} onOpened={async () => { setOpening(false); await load(); }} />}
    </div>
  );
}

const STAGE: Record<string, { label: string; tone: "neutral" | "info" | "warning" | "success" }> = {
  pending: { label: "Not sent", tone: "neutral" }, sent: { label: "Waiting", tone: "info" }, preparing: { label: "Cooking", tone: "warning" }, ready: { label: "Ready", tone: "success" }, served: { label: "Served", tone: "neutral" },
};

/** What the table ordered and how far each dish is: waiting, cooking, ready or served. */
function Progress({ items }: { items: NonNullable<Visit["items"]> }) {
  if (items.length === 0) return <div className="text-secondary small mb-3">Nothing ordered yet.</div>;
  const count = (st: string) => items.filter((i) => i.status === st).reduce((n, i) => n + i.quantity, 0);
  const summary = (["sent", "preparing", "ready", "served"] as const).map((st) => ({ st, n: count(st) })).filter((x) => x.n > 0);
  return (
    <div className="mb-3">
      <div className="d-flex flex-wrap gap-2 mb-2">
        {summary.map(({ st, n }) => <StatusChip key={st} tone={STAGE[st].tone}>{n} {STAGE[st].label.toLowerCase()}</StatusChip>)}
      </div>
      <ul className="list-unstyled m-0 small">
        {items.map((i, k) => {
          const st = STAGE[i.status] ?? { label: i.status, tone: "neutral" as const };
          return (
            <li key={k} className="d-flex justify-content-between align-items-center gap-2 py-1 border-bottom">
              <span className="text-truncate">{i.quantity} × {i.name}{i.variant_name ? ` (${i.variant_name})` : ""}</span>
              <StatusChip tone={st.tone}>{st.label}</StatusChip>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function OpenModal({ api, outletId, onClose, onOpened }: { api: QrApi; outletId: string; onClose: () => void; onOpened: () => void | Promise<void> }) {
  const [tables, setTables] = useState<DiningTable[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pick, setPick] = useState("");
  const { run, busy } = useAction();
  usePolling(useCallback(async () => {
    if (!outletId) { setFailed(true); return; }
    try { setTables((await diningApi.listTables(outletId)).filter((t) => t.is_active && !t.is_blocked)); setFailed(false); } catch { setFailed(true); }
  }, [outletId]), 600000);
  return (
    <Modal open onClose={onClose} title="Open a table for guests" description="Use this when the outlet lets only staff start phone ordering. The table gets its 4 digit code." size="sm" dismissible={!busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button disabled={!pick} loading={busy} onClick={async () => { const ok = await run(() => api.openVisit(pick), { success: "Guests can scan now.", successTitle: "Table open" }); if (ok) await onOpened(); }}>Open table</Button></>}>
      {failed ? <p className="text-danger mb-0">Could not load your tables.</p> : tables === null ? <LoadingState label="Loading tables..." /> : (
        <FormField label="Table" required>
          {() => <Select value={pick} onValueChange={setPick} placeholder="Choose a table" options={tables.map((t) => ({ value: t.id, label: `${t.name} · ${t.floor_name}`, description: t.status === "occupied" ? "Has a running order" : undefined }))} />}
        </FormField>
      )}
    </Modal>
  );
}
