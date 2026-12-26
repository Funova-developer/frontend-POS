"use client";

import { useCallback, useEffect, useState } from "react";
import { FaGift, FaWhatsapp } from "react-icons/fa";
import { type Coupon, type CustomerProfile, type LedgerRow, type CustomerOrderRow, crmApi } from "../../lib/api/crmApi";
import { KIND_TEXT, couponLook, signed } from "../../lib/crmText";
import { couponWhat } from "../../lib/customerText";
import { formatDate, formatDateTime } from "../../lib/format";
import { formatRupees } from "../../lib/money";
import { orderStatusLabel } from "../../lib/orderLabels";
import Button from "../ui/Button";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import { usePaged } from "./usePaged";

export function OrdersTab({ id }: { id: string }) {
  const fetcher = useCallback((p: number) => crmApi.orders(id, p), [id]);
  const { page, setPage, res, error, load } = usePaged<CustomerOrderRow>(fetcher);
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!res) return <LoadingState label="Loading bills..." />;
  if (res.data.length === 0) return <div className="cu-card"><EmptyState title="No bills yet" description="Pick this customer on a bill and it will show up here." /></div>;
  return (
    <div className="cu-card">
      <table className="cu-table">
        <thead><tr><th>Bill</th><th>Date</th><th className="num">Items</th><th className="num">Discount</th><th className="num">Total</th><th>Status</th></tr></thead>
        <tbody>
          {res.data.map((o) => (
            <tr key={o.id} style={{ cursor: "default" }}>
              <td className="cu-first fw-bold">{o.bill_number ?? `Order ${o.order_no}`}</td>
              <td data-label="Date">{formatDateTime(o.completed_at ?? o.ordered_at)}</td>
              <td data-label="Items" className="num">{o.item_count}</td>
              <td data-label="Discount" className="num">{o.discount_total_paise ? formatRupees(o.discount_total_paise) : "-"}</td>
              <td data-label="Total" className="num fw-bold">{formatRupees(o.grand_total_paise)}{o.refunded_paise ? <div className="cu-sub cu-bad fw-normal">Refunded {formatRupees(o.refunded_paise)}</div> : null}</td>
              <td data-label="Status"><StatusChip tone={o.status === "completed" ? "success" : o.status === "voided" || o.status === "cancelled" ? "neutral" : "warning"}>{orderStatusLabel(o.status)}</StatusChip></td>
            </tr>
          ))}
        </tbody>
      </table>
      <PagedControls page={page} pages={res.meta.pages} total={res.meta.total} limit={res.meta.limit} onPageChange={setPage} />
    </div>
  );
}

export function PointsTab({ id, points, worthPaise, canAdjust, onAdjust, refreshKey }: { id: string; points: number; worthPaise: number; canAdjust: boolean; onAdjust: () => void; refreshKey: number }) {
  const fetcher = useCallback((p: number) => { void refreshKey; return crmApi.ledger(id, p); }, [id, refreshKey]);
  const { page, setPage, res, error, load } = usePaged<LedgerRow>(fetcher);
  return (
    <div className="d-flex flex-column gap-3">
      <div className="cu-balance">
        <div><div style={{ opacity: 0.85, fontWeight: 600 }}>Points balance</div><div className="big">{points}</div><div style={{ opacity: 0.85 }}>Worth {formatRupees(worthPaise)} on a bill</div></div>
        {canAdjust && <Button variant="secondary" size="lg" leftIcon={<FaGift />} onClick={onAdjust}>Give or take points</Button>}
      </div>
      <div className="cu-card">
        <div className="cu-card-title mb-2">Points history</div>
        {error ? <ErrorState message={error} onRetry={() => void load()} /> : !res ? <LoadingState label="Loading points..." /> : res.data.length === 0 ? <EmptyState title="No points yet" description="Points are added when a bill with this customer is paid." /> : (
          <>
            <div className="cu-list">{res.data.map((r) => (
              <div key={r.id} className="cu-list-row">
                <div><div className="fw-semibold">{KIND_TEXT[r.kind] ?? r.kind}{r.bill_number ? <span className="text-secondary fw-normal"> · {r.bill_number}</span> : null}</div>
                  <div className="cu-sub">{formatDateTime(r.created_at)}{r.note ? ` · ${r.note}` : ""}</div></div>
                <div className="text-end"><div className={`fw-bold tabular-nums ${r.points > 0 ? "cu-good" : "cu-bad"}`} style={{ fontSize: "0.98rem" }}>{signed(r.points)}</div><div className="cu-sub">Balance {r.balance_after}</div></div>
              </div>
            ))}</div>
            <PagedControls page={page} pages={res.meta.pages} total={res.meta.total} limit={res.meta.limit} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}

export function CouponsTab({ id, used, canSend, hasContact, onSend }: { id: string; used: CustomerProfile["coupons_used"]; canSend: boolean; hasContact: boolean; onSend: () => void }) {
  const [mine, setMine] = useState<Coupon[] | null>(null);
  useEffect(() => { let live = true; void crmApi.coupons("all").then((r) => live && setMine(r.data.filter((c) => c.customer_id === id))).catch(() => live && setMine([])); return () => { live = false; }; }, [id]);
  return (
    <div className="d-flex flex-column gap-3">
      {canSend && (
        <div className="cu-card d-flex flex-wrap justify-content-between align-items-center gap-3">
          <div><div className="cu-card-title">Send a coupon</div><div className="cu-muted">Pick a live coupon, check the message, and send it to this guest on WhatsApp, SMS or email.</div>
            {!hasContact && <div className="cu-warn fw-semibold mt-1">No phone or email saved yet. Edit the customer to add one.</div>}</div>
          <Button size="lg" leftIcon={<FaWhatsapp />} onClick={onSend} disabled={!hasContact}>Send a coupon</Button>
        </div>
      )}
      <div className="cu-card">
        <div className="cu-card-title mb-2">Made just for this guest</div>
        {mine === null ? <LoadingState label="Loading..." /> : mine.length === 0 ? <div className="cu-muted">No personal coupon yet.</div> : (
          <div className="cu-list">{mine.map((c) => { const look = couponLook(c); return (
            <div key={c.id} className="cu-list-row"><div><div className="fw-bold">{c.code}</div><div className="cu-sub">{couponWhat(c)}{c.ends_at ? ` · till ${formatDate(c.ends_at)}` : ""}</div></div><StatusChip tone={look.tone}>{look.label}</StatusChip></div>
          ); })}</div>
        )}
      </div>
      <div className="cu-card">
        <div className="cu-card-title mb-2">Coupons used</div>
        {used.length === 0 ? <div className="cu-muted">This guest has not used a coupon yet.</div> : (
          <div className="cu-list">{used.map((u, i) => (
            <div key={`${u.code}-${i}`} className="cu-list-row"><div><div className="fw-bold">{u.code}</div><div className="cu-sub">{u.name}{u.bill_number ? ` · ${u.bill_number}` : ""} · {formatDate(u.used_at)}</div></div><div className="fw-bold tabular-nums cu-good">- {formatRupees(u.discount_paise)}</div></div>
          ))}</div>
        )}
      </div>
    </div>
  );
}
