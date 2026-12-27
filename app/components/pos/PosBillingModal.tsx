"use client";

import React, { useEffect, useState } from "react";
import {
  FaCheckCircle,
  FaGift,
  FaMoneyBillWave,
  FaPlus,
  FaPrint,
  FaShieldAlt,
  FaTimes,
  FaUserPlus,
} from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import { posCoreApi } from "../../lib/api/posCoreApi";
import {
  formatPaise,
  newUuid,
  PaymentMethod,
  PosCustomer,
  PosOrder,
  rupeesToPaise,
} from "../../lib/api/posTypes";
import { ApiError, tokenStorage } from "../../lib/apiClient";
import { crmApi, type LoyaltySettings } from "../../lib/api/crmApi";
import { useFeatures } from "../../lib/useFeatures";
import { checkRows, equalRows, newRow, toPayments, type PayRow } from "../../lib/paymentRows";

interface PosBillingModalProps {
  order: PosOrder;
  registerId?: string;
  onClose: () => void;
  onCompleted: (order: PosOrder) => void;
}

export default function PosBillingModal({
  order,
  registerId,
  onClose,
  onCompleted,
}: PosBillingModalProps) {
  const toast = useToast();
  const [discountPercent, setDiscountPercent] = useState("0");
  const [discountReason, setDiscountReason] = useState("Customer discount");
  const [tipRupees, setTipRupees] = useState("0");
  const [complimentary, setComplimentary] = useState(false);
  const [includeUnsent, setIncludeUnsent] = useState(false);
  const [preview, setPreview] = useState<{
    subtotal_paise: number;
    discount_paise: number;
    tax_paise: number;
    service_charge_paise: number;
    tip_paise: number;
    total_paise: number;
  } | null>(null);

  // Customer search
  const [custQuery, setCustQuery] = useState("");
  const [customers, setCustomers] = useState<PosCustomer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<PosCustomer | null>(null);
  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");
  const [showNewCust, setShowNewCust] = useState(false);

  // Offers: a coupon code and loyalty points, only when the business plan has them
  const features = useFeatures();
  const [couponCode, setCouponCode] = useState("");
  const [pointsText, setPointsText] = useState("");
  const [loyalty, setLoyalty] = useState<LoyaltySettings | null>(null);
  const hasLoyalty = features.on("loyalty");
  useEffect(() => {
    if (!hasLoyalty) return;
    let live = true;
    void crmApi.loyaltySettings().then((v) => { if (live) setLoyalty(v); }).catch(() => undefined);
    return () => { live = false; };
  }, [hasLoyalty]);

  // Payment
  const [rows, setRows] = useState<PayRow[]>(() => [newRow("cash", order.due_paise ?? order.total_paise)]);
  const [approvalId, setApprovalId] = useState("");
  const [needsApproval, setNeedsApproval] = useState(false);
  const [approvalReason, setApprovalReason] = useState("Discount exceeds cashier limit");
  const [changePaise, setChangePaise] = useState<number | null>(null);
  const [currentOrder, setCurrentOrder] = useState<PosOrder>(order);
  const [busy, setBusy] = useState(false);

  /** What is still to be paid: the rest of a bill that is already made, or the previewed total. */
  const dueNow = currentOrder.status === "open"
    ? (preview?.total_paise ?? currentOrder.total_paise)
    : (currentOrder.due_paise ?? currentOrder.total_paise);
  const resetRows = (paise: number) => setRows([newRow("cash", paise)]);
  const setRow = (key: string, patch: Partial<PayRow>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const baseCheck = checkRows(rows, dueNow);
  // an order that is not billed yet is settled in one go: part payments are taken after "Generate Bill"
  const check = currentOrder.status === "open" && !baseCheck.problem && !baseCheck.covers
    ? { ...baseCheck, problem: "The rows are less than the bill. Press Generate Bill first to take a part payment, or add the rest here." }
    : baseCheck;

  const buildBillPayload = () => {
    const pct = Number(discountPercent) || 0;
    const code = couponCode.trim().toUpperCase();
    const pts = /^\d+$/.test(pointsText.trim()) ? Number(pointsText) : 0;
    return {
      coupon_code: code || undefined,
      redeem_points: selectedCustomer && pts > 0 ? pts : undefined,
      discount: pct > 0 ? { percent: pct } : undefined,
      discount_reason: pct > 0 ? discountReason.trim() || "Counter discount" : undefined,
      complimentary,
      complimentary_reason: complimentary ? discountReason.trim() || "Complimentary" : undefined,
      service_charge: "auto" as const,
      tip_paise: rupeesToPaise(tipRupees) || undefined,
      customer_id: selectedCustomer?.id || undefined,
      include_unsent: includeUnsent,
      approval_id: approvalId.trim() || undefined,
    };
  };

  const handlePreview = async () => {
    setBusy(true);
    try {
      const p = await posCoreApi.previewBill(currentOrder.id, buildBillPayload());
      setPreview(p);
      resetRows(p.total_paise);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Preview failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleSearchCustomers = async () => {
    if (!custQuery.trim()) return;
    try {
      const res = await posCoreApi.searchCustomers(custQuery.trim());
      setCustomers(res);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Customer search failed.");
    }
  };

  const handleCreateCustomer = async () => {
    if (!newCustName.trim() || !newCustPhone.trim()) {
      toast.error("Name and phone are required.");
      return;
    }
    try {
      const c = await posCoreApi.createCustomer(
        { name: newCustName.trim(), phone: newCustPhone.trim() },
        newUuid()
      );
      setSelectedCustomer(c);
      setShowNewCust(false);
      toast.success("Customer added", c.name);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not create customer.");
    }
  };

  const handleRequestApproval = async () => {
    setBusy(true);
    try {
      const req = await posCoreApi.requestApproval(
        {
          action: "order.discount",
          subject_type: "order",
          subject_id: currentOrder.id,
          reason: approvalReason.trim() || "Manager approval needed",
          payload: { discount_percent: Number(discountPercent) || 0, complimentary },
        },
        newUuid()
      );
      setApprovalId(req.id);
      toast.success("Approval requested", `ID: ${req.id.slice(0, 8)} — ask manager to approve.`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not request approval.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBill = async () => {
    setBusy(true);
    try {
      const billed = await posCoreApi.createBill(
        currentOrder.id,
        {
          ...buildBillPayload(),
          expected_version: currentOrder.version,
        },
        newUuid()
      );
      setCurrentOrder(billed);
      setNeedsApproval(false);
      resetRows(billed.due_paise ?? billed.total_paise);
      toast.success("Bill generated", billed.bill_no ? `Bill #${billed.bill_no}` : undefined);
    } catch (err) {
      if (err instanceof ApiError && err.code === "APPROVAL_REQUIRED") {
        setNeedsApproval(true);
        toast.error("Manager approval required", err.message);
      } else {
        toast.error(err instanceof ApiError ? err.message : "Could not create bill.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (check.problem) {
      toast.error(check.problem);
      return;
    }
    setBusy(true);
    try {
      const payments = toPayments(rows, newUuid);
      const res = currentOrder.status === "open"
        ? await posCoreApi.settleOrder(currentOrder.id, { bill: buildBillPayload(), payments, register_id: registerId }, newUuid())
        : await posCoreApi.addPayments(currentOrder.id, { payments, register_id: registerId }, newUuid());
      setCurrentOrder(res.order);
      if (res.change_due_paise) setChangePaise(res.change_due_paise);
      if (res.order.status === "completed") {
        toast.success("Paid in full");
        onCompleted(res.order);
      } else {
        toast.success("Part payment recorded", `${formatPaise(res.order.due_paise ?? 0)} still to pay`);
        resetRows(res.order.due_paise ?? 0);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "APPROVAL_REQUIRED") {
        setNeedsApproval(true);
        toast.error("Manager approval required", err.message);
      } else {
        toast.error(err instanceof ApiError ? err.message : "Payment failed.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleViewPrintBill = async () => {
    const url = posCoreApi.getBillDocumentUrl(currentOrder.id, "html", "en");
    const token = tokenStorage.getAccessToken();
    try {
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null) as { error?: string; message?: string } | null;
        throw new Error(errBody?.error || errBody?.message || `Failed to load bill (${res.status})`);
      }
      const html = await res.text();
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const blobUrl = URL.createObjectURL(blob);
      const win = window.open(blobUrl, "_blank", "noopener,noreferrer");
      if (!win) {
        toast.error("Pop-up blocked. Please allow pop-ups to view the bill.");
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open bill.");
    }
  };

  return (
    <div
      className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.65)", zIndex: 1090, backdropFilter: "blur(4px)" }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="pos-card p-4 w-100"
        style={{ maxWidth: 680, borderRadius: 20, maxHeight: "90vh", overflowY: "auto" }}
      >
        <div className="d-flex justify-content-between align-items-center mb-3 pb-2 border-bottom">
          <div>
            <h2 className="h5 fw-bold mb-0">
              Bill &amp; Payment · Order #{currentOrder.order_no || currentOrder.id.slice(0, 6)}
            </h2>
            <div className="small text-secondary">
              Status: <strong className="text-uppercase">{currentOrder.status}</strong>
              {currentOrder.bill_no ? ` · Bill #${currentOrder.bill_no}` : ""}
            </div>
          </div>
          <button type="button" onClick={onClose} className="btn btn-sm border-0 p-1">
            <FaTimes size={16} />
          </button>
        </div>

        <div className="row g-3">
          {/* Left: Bill Controls & Customer */}
          <div className="col-12 col-md-6 d-flex flex-column gap-3">
            <div className="pos-surface-muted p-3 rounded-3 d-flex flex-column gap-2">
              <div className="fw-semibold small">Adjustments</div>
              <div className="row g-2">
                <div className="col-6">
                  <label className="form-label small mb-1">Discount (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    className="pos-input w-100 px-2 py-1"
                    value={discountPercent}
                    onChange={(e) => setDiscountPercent(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className="form-label small mb-1">Tip (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    className="pos-input w-100 px-2 py-1"
                    value={tipRupees}
                    onChange={(e) => setTipRupees(e.target.value)}
                  />
                </div>
              </div>
              {(Number(discountPercent) > 0 || complimentary) && (
                <div>
                  <label className="form-label small mb-1">Discount / Comp Reason (3–200 chars)</label>
                  <input
                    type="text"
                    minLength={3}
                    maxLength={200}
                    className="pos-input w-100 px-2 py-1 small"
                    value={discountReason}
                    onChange={(e) => setDiscountReason(e.target.value)}
                  />
                </div>
              )}
              <div className="d-flex flex-wrap gap-3 mt-1 small">
                <label className="d-flex align-items-center gap-1" style={{ cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={complimentary}
                    onChange={(e) => setComplimentary(e.target.checked)}
                  />
                  Complimentary
                </label>
                <label className="d-flex align-items-center gap-1" style={{ cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={includeUnsent}
                    onChange={(e) => setIncludeUnsent(e.target.checked)}
                  />
                  Include unsent items
                </label>
              </div>
              <div className="d-flex gap-2 mt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handlePreview()}
                  className="pos-btn-icon flex-grow-1 py-1 small"
                >
                  Preview Bill
                </button>
                {currentOrder.status === "open" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCreateBill()}
                    className="pos-btn-primary flex-grow-1 py-1 small"
                  >
                    Generate Bill
                  </button>
                )}
              </div>
            </div>

            {/* Customer attach */}
            <div className="pos-surface-muted p-3 rounded-3 d-flex flex-column gap-2">
              <div className="d-flex justify-content-between align-items-center">
                <span className="fw-semibold small">Customer</span>
                <button
                  type="button"
                  onClick={() => setShowNewCust((v) => !v)}
                  className="btn btn-sm btn-link p-0 text-decoration-none small d-inline-flex align-items-center gap-1 fw-semibold"
                  style={{ color: "var(--accent)" }}
                >
                  <FaUserPlus size={12} />
                  <span>New</span>
                </button>
              </div>
              {selectedCustomer ? (
                <div
                  className="d-flex justify-content-between align-items-center p-2 rounded border small"
                  style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)" }}
                >
                  <span>
                    <strong>{selectedCustomer.name}</strong> ({selectedCustomer.phone}){hasLoyalty ? ` · ${selectedCustomer.loyalty_points ?? 0} pts` : ""}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm btn-link text-danger p-0"
                    onClick={() => setSelectedCustomer(null)}
                  >
                    Clear
                  </button>
                </div>
              ) : showNewCust ? (
                <div className="d-flex flex-column gap-2">
                  <input
                    type="text"
                    placeholder="Customer name"
                    className="pos-input px-2 py-1 small"
                    value={newCustName}
                    onChange={(e) => setNewCustName(e.target.value)}
                  />
                  <input
                    type="tel"
                    placeholder="Phone"
                    className="pos-input px-2 py-1 small"
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => void handleCreateCustomer()}
                    className="pos-btn-primary py-1 small"
                  >
                    Save Customer
                  </button>
                </div>
              ) : (
                <div className="d-flex gap-2 align-items-stretch">
                  <input
                    type="text"
                    className="pos-input flex-grow-1 px-2 py-1 small"
                    style={{ minWidth: 0 }}
                    placeholder="Search name or phone..."
                    value={custQuery}
                    onChange={(e) => setCustQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSearchCustomers();
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => void handleSearchCustomers()}
                    className="pos-btn-icon px-3 py-1 small fw-semibold flex-shrink-0"
                  >
                    Find
                  </button>
                </div>
              )}
              {customers.length > 0 && !selectedCustomer && (
                <div className="d-flex flex-column gap-1">
                  {customers.slice(0, 3).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedCustomer(c);
                        setCustomers([]);
                      }}
                      className="pos-btn-icon px-2 py-1 small text-start"
                    >
                      {c.name} · {c.phone}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {currentOrder.status === "open" && (features.on("coupons") || hasLoyalty) && (() => {
              const manual = Number(discountPercent) > 0 || complimentary;
              const pv = loyalty?.point_value_paise ?? 0;
              const balance = selectedCustomer?.loyalty_points ?? 0;
              const room = loyalty ? Math.floor(((preview?.subtotal_paise ?? currentOrder.subtotal_paise) * loyalty.max_redeem_percent) / 100 / Math.max(pv, 1)) : 0;
              const most = Math.max(0, Math.min(balance, room));
              return (
                <div className="pos-surface-muted p-3 rounded-3 d-flex flex-column gap-2">
                  <div className="fw-semibold small d-flex align-items-center gap-1"><FaGift style={{ color: "var(--accent)" }} /> Offers</div>
                  {manual && <div className="small text-secondary">A discount or complimentary is already set. Clear it to use a coupon or points.</div>}
                  {features.on("coupons") && (
                    <div>
                      <label className="form-label small mb-1" htmlFor="bill-coupon">Coupon code</label>
                      <input id="bill-coupon" type="text" className="pos-input w-100 px-2 py-1 text-uppercase" placeholder="For example DIWALI10" disabled={manual} maxLength={30}
                        value={couponCode} onChange={(e) => { setCouponCode(e.target.value); setPreview(null); }} />
                    </div>
                  )}
                  {hasLoyalty && (
                    <div>
                      <label className="form-label small mb-1" htmlFor="bill-points">Spend loyalty points</label>
                      {!selectedCustomer ? <div className="small text-secondary">Pick a customer above to use their points.</div> : (
                        <>
                          <div className="d-flex gap-2">
                            <input id="bill-points" type="text" inputMode="numeric" className="pos-input flex-fill px-2 py-1" placeholder="0" disabled={manual} value={pointsText}
                              onChange={(e) => { setPointsText(e.target.value); setPreview(null); }} />
                            <button type="button" className="pos-pill" style={{ minHeight: 34, fontSize: "0.76rem" }} disabled={manual || most <= 0} onClick={() => { setPointsText(String(most)); setPreview(null); }}>Use most</button>
                          </div>
                          <div className="small text-secondary mt-1">
                            {selectedCustomer.name} has <strong>{balance}</strong> points{pv ? ` (worth ${formatPaise(balance * pv)})` : ""}.
                            {loyalty ? ` At least ${loyalty.min_redeem_points} to spend, and at most ${loyalty.max_redeem_percent}% of the bill.` : ""}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  <div className="small text-secondary">Press <strong>Preview Bill</strong> to see the discount before you generate the bill.</div>
                </div>
              );
            })()}

            {needsApproval && (
              <div className="alert alert-warning p-3 mb-0 small d-flex flex-column gap-2">
                <div className="fw-semibold d-flex align-items-center gap-1">
                  <FaShieldAlt /> Manager Approval Required
                </div>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Reason"
                  value={approvalReason}
                  onChange={(e) => setApprovalReason(e.target.value)}
                />
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Approval ID (auto-filled when requested)"
                  value={approvalId}
                  onChange={(e) => setApprovalId(e.target.value)}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRequestApproval()}
                  className="btn btn-sm btn-dark"
                >
                  Request Manager Approval
                </button>
              </div>
            )}
          </div>

          {/* Right: Totals & Payment */}
          <div className="col-12 col-md-6 d-flex flex-column gap-3">
            <div className="pos-surface-muted p-3 rounded-3 small d-flex flex-column gap-1">
              <div className="d-flex justify-content-between">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  {formatPaise(preview?.subtotal_paise ?? currentOrder.subtotal_paise)}
                </span>
              </div>
              <div className="d-flex justify-content-between">
                <span>Discount</span>
                <span className="tabular-nums text-success">
                  -{formatPaise(preview?.discount_paise ?? currentOrder.discount_paise)}
                </span>
              </div>
              <div className="d-flex justify-content-between">
                <span>Tax</span>
                <span className="tabular-nums">
                  {formatPaise(preview?.tax_paise ?? currentOrder.tax_paise)}
                </span>
              </div>
              <div className="d-flex justify-content-between">
                <span>Tip</span>
                <span className="tabular-nums">
                  {formatPaise(preview?.tip_paise ?? currentOrder.tip_paise)}
                </span>
              </div>
              <hr className="my-1" />
              <div className="d-flex justify-content-between h6 fw-bold mb-0">
                <span>Total Payable</span>
                <span className="tabular-nums">
                  {formatPaise(preview?.total_paise ?? currentOrder.total_paise)}
                </span>
              </div>
            </div>

            {changePaise !== null && changePaise > 0 && (
              <div className="alert alert-success py-2 px-3 small mb-0">
                <FaCheckCircle className="me-1" />
                Return Change: <strong>{formatPaise(changePaise)}</strong>
              </div>
            )}

            <form onSubmit={handlePay} className="pos-surface-muted p-3 rounded-3 d-flex flex-column gap-2">
              <div className="fw-semibold small d-flex align-items-center gap-1">
                <FaMoneyBillWave style={{ color: "var(--accent)" }} /> Payment
              </div>
              {(currentOrder.payments ?? []).filter((p) => !p.refund_of && p.kind !== "refund" && p.kind !== "advance_refund").length > 0 && (
                <div className="small border rounded-3 p-2 bg-white">
                  <div className="fw-semibold mb-1">Paid so far</div>
                  {(currentOrder.payments ?? []).filter((p) => !p.refund_of && p.kind !== "refund" && p.kind !== "advance_refund").map((p) => (
                    <div key={p.id} className="d-flex justify-content-between">
                      <span className="text-uppercase">{p.method}{p.reference ? ` · ${p.reference}` : ""}</span>
                      <span className="tabular-nums">{formatPaise(p.amount_paise)}</span>
                    </div>
                  ))}
                </div>
              )}

              {rows.map((r, i) => (
                <div key={r.key} className="border rounded-3 p-2 bg-white d-flex flex-column gap-2">
                  <div className="d-flex align-items-center justify-content-between">
                    <span className="small fw-semibold">Payment {i + 1}</span>
                    {rows.length > 1 && (
                      <button type="button" className="text-danger small" style={{ background: "none", border: 0, cursor: "pointer" }}
                        onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}>
                        <FaTimes size={9} className="me-1" />Remove
                      </button>
                    )}
                  </div>
                  <div className="d-flex flex-wrap gap-1">
                    {(["cash", "upi", "card", "wallet", "other"] as PaymentMethod[]).map((m) => (
                      <button key={m} type="button" onClick={() => setRow(r.key, { method: m })}
                        className={`pos-pill text-uppercase ${r.method === m ? "active" : ""}`} style={{ fontSize: "0.74rem", minHeight: 34 }}>
                        {m}
                      </button>
                    ))}
                  </div>
                  <div className="d-flex gap-2">
                    <div className="flex-fill">
                      <label className="form-label small mb-1">Amount (₹)</label>
                      <input type="text" inputMode="decimal" className="pos-input w-100 px-3 py-2 fw-bold tabular-nums" value={r.amount}
                        onChange={(e) => setRow(r.key, { amount: e.target.value })} aria-label={`Amount for payment ${i + 1}`} />
                    </div>
                    {r.method !== "cash" && (
                      <div className="flex-fill">
                        <label className="form-label small mb-1">Reference / UTR</label>
                        <input type="text" className="pos-input w-100 px-3 py-2" placeholder="UPI ref / card last 4" value={r.reference}
                          onChange={(e) => setRow(r.key, { reference: e.target.value })} />
                      </div>
                    )}
                  </div>
                </div>
              ))}

              <div className="d-flex flex-wrap align-items-center gap-2">
                <button type="button" className="pos-pill" style={{ fontSize: "0.76rem", minHeight: 34 }}
                  onClick={() => setRows((all) => [...all, newRow(all.some((x) => x.method === "upi") ? "card" : "upi", check.remainingPaise)])}>
                  <FaPlus size={9} className="me-1" /> Add another payment
                </button>
                <span className="small text-secondary">Split equally:</span>
                {[2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" className="pos-pill" style={{ fontSize: "0.74rem", minHeight: 30, padding: "0 12px" }}
                    title={`${n} payments of about ${formatPaise(Math.floor(dueNow / n))} each`} onClick={() => setRows(equalRows(dueNow, n))}>
                    {n}
                  </button>
                ))}
              </div>

              <div className="rounded-3 p-2 small" style={{ background: check.covers ? "var(--accent-soft, #e6f4ea)" : "#fff7e6" }}>
                <div className="d-flex justify-content-between"><span>Bill to pay</span><strong className="tabular-nums">{formatPaise(dueNow)}</strong></div>
                <div className="d-flex justify-content-between"><span>Entered</span><span className="tabular-nums">{formatPaise(check.enteredPaise)}</span></div>
                <div className="d-flex justify-content-between">
                  <span>{check.covers ? "Left to pay" : "Left to pay"}</span>
                  <strong className="tabular-nums">{formatPaise(check.remainingPaise)}</strong>
                </div>
                {check.changePaise > 0 && (
                  <div className="d-flex justify-content-between text-success"><span>Give back (cash)</span><strong className="tabular-nums">{formatPaise(check.changePaise)}</strong></div>
                )}
                {check.problem && <div className="text-danger mt-1">{check.problem}</div>}
                {!check.problem && !check.covers && currentOrder.status !== "open" && <div className="text-secondary mt-1">Less than the bill: this is recorded as a part payment. The bill stays open for the rest.</div>}
              </div>
              <button
                type="submit"
                disabled={busy || currentOrder.status === "completed" || !!check.problem}
                className="pos-btn-primary w-100 py-2 mt-1 fw-semibold"
                style={{ minHeight: 46 }}
              >
                {currentOrder.status === "completed"
                  ? "Paid in Full"
                  : check.covers
                    ? (currentOrder.status === "open" ? "Settle & Pay Now" : "Take payment")
                    : "Record part payment"}
              </button>

              {currentOrder.id && (
                <button
                  type="button"
                  onClick={() => void handleViewPrintBill()}
                  className="pos-btn-icon w-100 py-2 text-center small d-flex align-items-center justify-content-center gap-2"
                >
                  <FaPrint size={12} /> View / Print Bill
                </button>
              )}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
