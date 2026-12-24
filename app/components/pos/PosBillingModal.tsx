"use client";

import React, { useState } from "react";
import {
  FaCheckCircle,
  FaMoneyBillWave,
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
import { ApiError } from "../../lib/apiClient";
import { splitEvenly } from "../../lib/splitMath";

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

  // Payment
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [payAmountRupees, setPayAmountRupees] = useState(
    ((order.due_paise ?? order.total_paise) / 100).toFixed(2)
  );
  const [reference, setReference] = useState("");
  const [approvalId, setApprovalId] = useState("");
  const [needsApproval, setNeedsApproval] = useState(false);
  const [approvalReason, setApprovalReason] = useState("Discount exceeds cashier limit");
  const [changePaise, setChangePaise] = useState<number | null>(null);
  const [currentOrder, setCurrentOrder] = useState<PosOrder>(order);
  const [busy, setBusy] = useState(false);

  const buildBillPayload = () => {
    const pct = Number(discountPercent) || 0;
    return {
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
      setPayAmountRupees((p.total_paise / 100).toFixed(2));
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
      setPayAmountRupees(((billed.due_paise ?? billed.total_paise) / 100).toFixed(2));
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
    const amountPaise = rupeesToPaise(payAmountRupees);
    if (amountPaise <= 0) {
      toast.error("Enter a positive payment amount.");
      return;
    }
    setBusy(true);
    try {
      if (currentOrder.status === "open") {
        const res = await posCoreApi.settleOrder(
          currentOrder.id,
          {
            bill: buildBillPayload(),
            payments: [
              {
                id: newUuid(),
                method,
                amount_paise: amountPaise,
                reference: reference.trim() || undefined,
              },
            ],
            register_id: registerId,
          },
          newUuid()
        );
        setCurrentOrder(res.order);
        if (res.change_due_paise) setChangePaise(res.change_due_paise);
        toast.success("Order settled & paid");
        if (res.order.status === "completed") onCompleted(res.order);
      } else {
        const res = await posCoreApi.addPayments(
          currentOrder.id,
          {
            payments: [
              {
                id: newUuid(),
                method,
                amount_paise: amountPaise,
                reference: reference.trim() || undefined,
              },
            ],
            register_id: registerId,
          },
          newUuid()
        );
        setCurrentOrder(res.order);
        if (res.change_due_paise) setChangePaise(res.change_due_paise);
        toast.success("Payment recorded");
        if (res.order.status === "completed") onCompleted(res.order);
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
                  className="btn btn-sm btn-link p-0 text-decoration-none small"
                >
                  <FaUserPlus size={11} className="me-1" /> New
                </button>
              </div>
              {selectedCustomer ? (
                <div className="d-flex justify-content-between align-items-center bg-white p-2 rounded border small">
                  <span>
                    <strong>{selectedCustomer.name}</strong> ({selectedCustomer.phone})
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
                <div className="input-group input-group-sm">
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Search name or phone..."
                    value={custQuery}
                    onChange={(e) => setCustQuery(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => void handleSearchCustomers()}
                    className="btn btn-outline-secondary"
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
                      className="btn btn-sm btn-light text-start border"
                    >
                      {c.name} · {c.phone}
                    </button>
                  ))}
                </div>
              )}
            </div>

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
              <div className="d-flex flex-wrap gap-1">
                {(["cash", "upi", "card", "wallet", "other"] as PaymentMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(m)}
                    className={`pos-pill text-uppercase ${method === m ? "active" : ""}`}
                    style={{ fontSize: "0.74rem", minHeight: 38 }}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div>
                <label className="form-label small mb-1">Amount Tendered (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="pos-input w-100 px-3 py-2 fw-bold tabular-nums"
                  value={payAmountRupees}
                  onChange={(e) => setPayAmountRupees(e.target.value)}
                />
                {(() => {
                  const due = currentOrder.due_paise ?? currentOrder.total_paise ?? 0;
                  if (due <= 0) return null;
                  return (
                    <div className="d-flex flex-wrap align-items-center gap-2 mt-2">
                      <span className="small text-secondary w-100">Split equally between how many people?</span>
                      {[2, 3, 4, 5, 6].map((n) => (
                        <button
                          key={n}
                          type="button"
                          className="pos-pill"
                          style={{ fontSize: "0.74rem", minHeight: 30, padding: "0 12px" }}
                          title={`Each person pays about ₹${(splitEvenly(due, n)[0] / 100).toFixed(2)}. Take one payment, then the next.`}
                          onClick={() => setPayAmountRupees((splitEvenly(due, n)[0] / 100).toFixed(2))}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>
              {method !== "cash" && (
                <div>
                  <label className="form-label small mb-1">Reference / UTR (manual confirm)</label>
                  <input
                    type="text"
                    className="pos-input w-100 px-3 py-2"
                    placeholder="UPI ref / Card last 4"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={busy || currentOrder.status === "completed"}
                className="pos-btn-primary w-100 py-2 mt-1 fw-semibold"
                style={{ minHeight: 46 }}
              >
                {currentOrder.status === "completed"
                  ? "Paid in Full"
                  : currentOrder.status === "open"
                  ? "Settle & Pay Now"
                  : "Record Payment"}
              </button>

              {currentOrder.id && (
                <a
                  href={posCoreApi.getBillDocumentUrl(currentOrder.id, "html", "en")}
                  target="_blank"
                  rel="noreferrer"
                  className="pos-btn-icon w-100 py-2 text-center text-decoration-none small d-flex align-items-center justify-content-center gap-2"
                >
                  <FaPrint size={12} /> View / Print Bill
                </a>
              )}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
