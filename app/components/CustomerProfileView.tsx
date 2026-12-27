"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FaArrowLeft, FaGift, FaStar, FaUserCircle } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { crmApi, type CustomerOrderRow, type CustomerProfile, type LedgerRow, type Paged } from "../lib/api/crmApi";
import { ApiError } from "../lib/apiClient";
import { KIND_TEXT, multiplierText, signed } from "../lib/crmText";
import { formatDate, formatDateTime } from "../lib/format";
import { formatRupees } from "../lib/money";
import { orderStatusLabel } from "../lib/orderLabels";
import { useAction } from "../lib/useAction";
import { useFeatures } from "../lib/useFeatures";
import { useTabParam } from "../lib/useTabParam";
import PageHeader from "./PageHeader";
import Button from "./ui/Button";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import StatusChip from "./ui/StatusChip";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "./ui/StateBoxes";

const TABS = ["orders", "points"] as const;

/** One guest: how often they come, what they spend, what they like, their points and every bill. */
export default function CustomerProfileView({ id }: { id: string }) {
  const { canAnywhere } = useAuth();
  const features = useFeatures();
  const canAdjust = canAnywhere("marketing.manage");
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useTabParam(TABS);
  const [adjusting, setAdjusting] = useState(false);

  const load = useCallback(async () => {
    try { setProfile(await crmApi.profile(id)); setError(null); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Could not load this customer."); }
  }, [id]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!profile) return <LoadingState label="Loading the customer..." />;
  const { customer: c, stats, loyalty, top_items } = profile;
  const showPoints = !!loyalty;
  const activeTab = tab === "points" && !showPoints ? "orders" : tab;

  return (
    <div className="d-flex flex-column gap-3">
      <Link href="/customers" className="small text-decoration-none d-inline-flex align-items-center gap-1" style={{ width: "fit-content" }}>
        <FaArrowLeft size={10} /> All customers
      </Link>
      <PageHeader badge="Customer" title={c.name} icon={<FaUserCircle />}
        subtitle={[c.phone, c.email].filter(Boolean).join(" · ") || "No phone or email saved"}
        actions={loyalty?.tier ? <StatusChip tone="info" dot={false}><FaStar size={10} className="me-1" />{loyalty.tier.name} member</StatusChip> : undefined} />

      <div className="row g-3">
        <Stat label="Visits" value={String(stats.visits)} note={stats.last_visit_at ? `Last: ${formatDate(stats.last_visit_at)}` : "No paid bill yet"} />
        <Stat label="Total spent" value={formatRupees(stats.spend_paise)} note={stats.first_visit_at ? `Since ${formatDate(stats.first_visit_at)}` : undefined} />
        <Stat label="Average bill" value={stats.visits ? formatRupees(stats.average_bill_paise) : "-"} />
        {loyalty && (
          <Stat label="Points" value={String(loyalty.points)} note={`Worth ${formatRupees(loyalty.worth_paise)}`} accent
            action={canAdjust ? <Button size="sm" variant="soft" leftIcon={<FaGift size={10} />} onClick={() => setAdjusting(true)}>Give or take points</Button> : undefined} />
        )}
      </div>

      {loyalty?.next_tier && (
        <div className="pos-surface p-3 small">
          <FaStar className="me-2" style={{ color: "var(--accent)" }} />
          Spend <strong>{formatRupees(loyalty.next_tier.to_go_paise)}</strong> more to become a <strong>{loyalty.next_tier.name}</strong> member
          {loyalty.tier ? ` (now ${loyalty.tier.name}, earns ${multiplierText(loyalty.tier.earn_multiplier_bp)} points)` : ""}.
        </div>
      )}

      <div className="row g-3">
        <div className="col-12 col-lg-8">
          <div className="pos-surface p-3 p-md-4">
            <div className="d-flex gap-2 mb-3" role="tablist">
              <button type="button" role="tab" aria-selected={activeTab === "orders"} className={`pos-pill ${activeTab === "orders" ? "active" : ""}`} onClick={() => setTab("orders")}>Bills</button>
              {showPoints && <button type="button" role="tab" aria-selected={activeTab === "points"} className={`pos-pill ${activeTab === "points" ? "active" : ""}`} onClick={() => setTab("points")}>Points history</button>}
            </div>
            {activeTab === "orders" ? <OrdersTab id={id} /> : <PointsTab id={id} />}
          </div>
        </div>
        <div className="col-12 col-lg-4 d-flex flex-column gap-3">
          <div className="pos-surface p-3 p-md-4">
            <div className="fw-semibold mb-2">Orders the most</div>
            {top_items.length === 0 ? <div className="small text-secondary">Nothing yet. This fills up after a few paid bills.</div> : (
              <ol className="mb-0 ps-3 small d-flex flex-column gap-1">
                {top_items.map((t) => <li key={t.name}><strong>{t.name}</strong> <span className="text-secondary">· {Number(t.quantity)} in {t.orders} {t.orders === 1 ? "bill" : "bills"}</span></li>)}
              </ol>
            )}
          </div>
          <div className="pos-surface p-3 p-md-4 small d-flex flex-column gap-1">
            <div className="fw-semibold mb-1">Details</div>
            <Row k="Phone" v={c.phone} /><Row k="Email" v={c.email} /><Row k="GST number" v={c.tax_number} /><Row k="Address" v={c.address} /><Row k="Note" v={c.notes} />
            {!features.ready ? null : !features.on("loyalty") && <div className="text-secondary mt-2">Loyalty points are not part of your plan.</div>}
          </div>
        </div>
      </div>

      {adjusting && <AdjustModal id={id} name={c.name} balance={loyalty?.points ?? 0} onClose={() => setAdjusting(false)} onDone={load} />}
    </div>
  );
}

function Stat({ label, value, note, accent, action }: { label: string; value: string; note?: string; accent?: boolean; action?: React.ReactNode }) {
  return (
    <div className="col-6 col-lg-3">
      <div className="pos-surface p-3 h-100 d-flex flex-column gap-1">
        <div className="small text-secondary">{label}</div>
        <div className="fw-bold tabular-nums" style={{ fontSize: "1.5rem", color: accent ? "var(--accent)" : undefined }}>{value}</div>
        {note && <div className="small text-secondary">{note}</div>}
        {action && <div className="mt-1">{action}</div>}
      </div>
    </div>
  );
}

const Row = ({ k, v }: { k: string; v: string | null }) => (
  <div className="d-flex justify-content-between gap-3"><span className="text-secondary">{k}</span><span className="text-end">{v || "-"}</span></div>
);

/** `fetcher` must stay the same function between renders (wrap it in useCallback). */
function usePaged<T>(fetcher: (page: number) => Promise<Paged<T>>) {
  const [page, setPage] = useState(1);
  const [res, setRes] = useState<Paged<T> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => { try { setRes(await fetcher(page)); setError(null); } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load this list."); } }, [page, fetcher]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  return { page, setPage, res, error, load };
}

function OrdersTab({ id }: { id: string }) {
  const fetcher = useCallback((p: number) => crmApi.orders(id, p), [id]);
  const { page, setPage, res, error, load } = usePaged<CustomerOrderRow>(fetcher);
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!res) return <LoadingState label="Loading bills..." />;
  if (res.data.length === 0) return <EmptyState title="No bills yet" description="Pick this customer on a bill and it will show up here." />;
  return (
    <>
      <div className="table-responsive">
        <table className="table pos-table align-middle mb-0">
          <thead><tr><th>Bill</th><th>Date</th><th>Items</th><th className="text-end">Discount</th><th className="text-end">Total</th><th>Status</th></tr></thead>
          <tbody>
            {res.data.map((o) => (
              <tr key={o.id}>
                <td className="fw-semibold">{o.bill_number ?? `Order ${o.order_no}`}</td>
                <td>{formatDateTime(o.completed_at ?? o.ordered_at)}</td>
                <td>{o.item_count}</td>
                <td className="text-end tabular-nums">{o.discount_total_paise ? formatRupees(o.discount_total_paise) : "-"}</td>
                <td className="text-end tabular-nums fw-semibold">{formatRupees(o.grand_total_paise)}{o.refunded_paise ? <div className="small text-danger fw-normal">Refunded {formatRupees(o.refunded_paise)}</div> : null}</td>
                <td><StatusChip tone={o.status === "completed" ? "success" : o.status === "voided" || o.status === "cancelled" ? "neutral" : "warning"}>{orderStatusLabel(o.status)}</StatusChip></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <PagedControls page={page} pages={res.meta.pages} total={res.meta.total} limit={res.meta.limit} onPageChange={setPage} />
    </>
  );
}

function PointsTab({ id }: { id: string }) {
  const fetcher = useCallback((p: number) => crmApi.ledger(id, p), [id]);
  const { page, setPage, res, error, load } = usePaged<LedgerRow>(fetcher);
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!res) return <LoadingState label="Loading points..." />;
  if (res.data.length === 0) return <EmptyState title="No points yet" description="Points are added when a bill with this customer is paid." />;
  return (
    <>
      <div className="table-responsive">
        <table className="table pos-table align-middle mb-0">
          <thead><tr><th>When</th><th>What happened</th><th className="text-end">Points</th><th className="text-end">Balance</th></tr></thead>
          <tbody>
            {res.data.map((r) => (
              <tr key={r.id}>
                <td>{formatDateTime(r.created_at)}</td>
                <td>{KIND_TEXT[r.kind] ?? r.kind}{r.bill_number ? <span className="text-secondary"> · {r.bill_number}</span> : null}{r.note ? <div className="small text-secondary">{r.note}</div> : null}</td>
                <td className={`text-end tabular-nums fw-semibold ${r.points > 0 ? "text-success" : "text-danger"}`}>{signed(r.points)}</td>
                <td className="text-end tabular-nums">{r.balance_after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <PagedControls page={page} pages={res.meta.pages} total={res.meta.total} limit={res.meta.limit} onPageChange={setPage} />
    </>
  );
}

function AdjustModal({ id, name, balance, onClose, onDone }: { id: string; name: string; balance: number; onClose: () => void; onDone: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const [mode, setMode] = useState<"give" | "take">("give");
  const [points, setPoints] = useState("");
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const n = /^\d+$/.test(points.trim()) ? Number(points) : 0;
  const pointsErr = n > 0 ? (mode === "take" && n > balance ? `${name} has only ${balance} points.` : null) : "Type how many points, like 50.";
  const noteErr = note.trim().length >= 3 ? null : "Write a reason (at least 3 letters). It shows in the history.";

  const save = async () => {
    setTouched(true);
    if (pointsErr || noteErr) return;
    const ok = await run(() => crmApi.adjustPoints(id, mode === "give" ? n : -n, note.trim()), { success: mode === "give" ? `${n} points given.` : `${n} points taken.`, successTitle: "Points updated" });
    if (ok) { await onDone(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={`Points for ${name}`} description={`Now ${balance} points.`} size="sm" dismissible={!busy} dirty={!!points || !!note}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Save</Button></>}>
      <div className="d-flex flex-column gap-3">
        <div className="d-flex gap-2">
          <button type="button" className={`pos-pill ${mode === "give" ? "active" : ""}`} onClick={() => setMode("give")}>Give points</button>
          <button type="button" className={`pos-pill ${mode === "take" ? "active" : ""}`} onClick={() => setMode("take")}>Take points</button>
        </div>
        <FormField label="Points" required error={touched ? pointsErr : null}>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={points} onChange={(e) => setPoints(e.target.value)} placeholder="50" />}</FormField>
        <FormField label="Reason" required error={touched ? noteErr : null} hint="For example: birthday gift, or fixing a wrong bill.">{(p) => <input className="fv-input" {...p} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />}</FormField>
      </div>
    </Modal>
  );
}
