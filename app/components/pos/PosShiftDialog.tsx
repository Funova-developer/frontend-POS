"use client";

import React, { useEffect, useState } from "react";
import { FaCashRegister, FaCoins, FaTimes } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import { posCoreApi } from "../../lib/api/posCoreApi";
import {
  formatPaise,
  PosCashMovement,
  PosRegister,
  PosShift,
  rupeesToPaise,
} from "../../lib/api/posTypes";
import { ApiError } from "../../lib/apiClient";

interface PosShiftDialogProps {
  open: boolean;
  mode: "open" | "movement" | "close";
  registers: PosRegister[];
  activeShift: PosShift | null;
  onClose: () => void;
  onUpdated: (shift: PosShift | null) => void;
}

const MOVEMENT_LABEL: Record<PosCashMovement["kind"], string> = {
  paid_in: "Cash put in",
  paid_out: "Cash paid out",
  drop: "Dropped to the safe",
  expense: "Petty expense",
};

export default function PosShiftDialog({
  open,
  mode,
  registers,
  activeShift,
  onClose,
  onUpdated,
}: PosShiftDialogProps) {
  const toast = useToast();
  const [registerId, setRegisterId] = useState(registers[0]?.id || "");
  const [amountRupees, setAmountRupees] = useState("0");
  const [movementKind, setMovementKind] = useState<
    "paid_in" | "paid_out" | "drop" | "expense"
  >("paid_in");
  const [reason, setReason] = useState("");
  const [closeResult, setCloseResult] = useState<PosShift | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [movements, setMovements] = useState<PosCashMovement[]>([]);
  const [drawerPaise, setDrawerPaise] = useState<number | null>(null);
  const shiftId = activeShift?.id;
  const registerOfShift = activeShift?.register_id;
  const loadMovements = React.useCallback(async () => {
    if (!shiftId) return;
    try {
      const [list, cur] = await Promise.all([
        posCoreApi.listCashMovements(shiftId),
        registerOfShift ? posCoreApi.getCurrentShift(registerOfShift) : Promise.resolve(null),
      ]);
      setMovements(list);
      setDrawerPaise(cur?.expected_cash_paise ?? null);
    } catch {
      // The form still works without the list.
    }
  }, [shiftId, registerOfShift]);
  useEffect(() => {
    if (!open || mode !== "movement") return;
    const t = setTimeout(() => void loadMovements(), 0);
    return () => clearTimeout(t);
  }, [open, mode, loadMovements]);

  if (!open) return null;

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const paise = rupeesToPaise(amountRupees);
    if (paise < 0) {
      setError("Opening cash cannot be negative.");
      return;
    }
    const regId = registerId || registers[0]?.id;
    if (!regId) {
      setError("Select a register to open a shift.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const shift = await posCoreApi.openShift({
        register_id: regId,
        opening_cash_paise: paise,
      });
      toast.success("Cash shift opened", `Opening: ${formatPaise(paise)}`);
      onUpdated(shift);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not open shift.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) return;
    const paise = rupeesToPaise(amountRupees);
    if (paise <= 0 || !reason.trim()) {
      setError("Enter a positive amount and reason.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await posCoreApi.addCashMovement(activeShift.id, {
        kind: movementKind,
        amount_paise: paise,
        reason: reason.trim(),
      });
      toast.success(MOVEMENT_LABEL[movementKind], `${formatPaise(paise)} noted in the drawer.`);
      setReason("");
      setAmountRupees("0");
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === "NOT_ENOUGH_CASH") {
        const inDrawer = (err.details as { in_drawer_paise?: number } | undefined)?.in_drawer_paise;
        setError(`There is only ${formatPaise(inDrawer ?? 0)} cash in the drawer. Take out less, or put cash in first.`);
        void loadMovements();
      } else {
        setError(err instanceof ApiError ? err.message : "Failed to record movement.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) return;
    const counted = rupeesToPaise(amountRupees);
    if (counted < 0) {
      setError("Counted cash cannot be negative.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const closed = await posCoreApi.closeShift(activeShift.id, {
        closing_cash_paise: counted,
        note: reason.trim() || undefined,
      });
      setCloseResult(closed);
      toast.success("Shift closed");
      onUpdated(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not close shift.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.65)", zIndex: 1080, backdropFilter: "blur(4px)" }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="pos-surface p-4 w-100"
        style={{
          maxWidth: 460,
          borderRadius: 18,
          boxShadow: "0 24px 64px rgba(15, 23, 42, 0.28)",
        }}
      >
        <div className="d-flex justify-content-between align-items-center mb-3 pb-2 border-bottom">
          <div className="d-flex align-items-center gap-2">
            <FaCashRegister size={16} style={{ color: "var(--accent)" }} />
            <h2 className="h6 fw-bold mb-0">
              {mode === "open"
                ? "Open Cash Shift"
                : mode === "movement"
                ? "Cash In / Out"
                : "Close Cash Shift"}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setCloseResult(null);
              onClose();
            }}
            className="pos-btn-icon p-1 d-flex align-items-center justify-content-center"
            style={{ width: 32, height: 32 }}
            aria-label="Close"
          >
            <FaTimes size={13} />
          </button>
        </div>

        {error && (
          <div className="alert alert-danger py-2 px-3 small mb-3" role="alert">
            {error}
          </div>
        )}

        {closeResult ? (
          <div className="d-flex flex-column gap-3">
            <div className="pos-surface-muted p-3 rounded-3 d-flex flex-column gap-2 small">
              <div className="d-flex justify-content-between">
                <span>Opening Cash</span>
                <strong>{formatPaise(closeResult.opening_cash_paise)}</strong>
              </div>
              <div className="d-flex justify-content-between">
                <span>Expected Cash</span>
                <strong>{formatPaise(closeResult.expected_cash_paise)}</strong>
              </div>
              <div className="d-flex justify-content-between">
                <span>Counted Cash</span>
                <strong>{formatPaise(closeResult.closing_cash_paise ?? closeResult.counted_cash_paise)}</strong>
              </div>
              <hr className="my-1" />
              <div className="d-flex justify-content-between">
                <span>{(closeResult.difference_paise ?? closeResult.short_over_paise ?? 0) < 0 ? "Cash is short by" : (closeResult.difference_paise ?? closeResult.short_over_paise ?? 0) > 0 ? "Cash is over by" : "Cash matches"}</span>
                <strong
                  className={
                    (closeResult.difference_paise ?? closeResult.short_over_paise ?? 0) === 0 ? "text-success" : "text-danger"
                  }
                >
                  {formatPaise(Math.abs(closeResult.difference_paise ?? closeResult.short_over_paise ?? 0))}
                </strong>
              </div>
            </div>
            {(closeResult.unpaid_bills ?? 0) > 0 && (
              <div className="alert alert-warning py-2 px-3 small mb-0" role="alert">
                {closeResult.unpaid_bills} {closeResult.unpaid_bills === 1 ? "bill is" : "bills are"} still unpaid. Settle them before the day ends.
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setCloseResult(null);
                onClose();
              }}
              className="pos-btn-primary w-100 py-2"
            >
              Done
            </button>
          </div>
        ) : (
          <form
            onSubmit={
              mode === "open"
                ? handleOpenShift
                : mode === "movement"
                ? handleMovement
                : handleCloseShift
            }
            className="d-flex flex-column gap-3"
          >
            {mode === "open" && registers.length > 0 && (
              <div>
                <label className="form-label small fw-semibold">Register</label>
                <select
                  className="pos-input w-100 px-3 py-2"
                  value={registerId || registers[0]?.id || ""}
                  onChange={(e) => setRegisterId(e.target.value)}
                >
                  {registers.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {mode === "movement" && (
              <div className="pos-surface-muted p-3 rounded-3 small d-flex flex-column gap-2">
                <div className="d-flex justify-content-between">
                  <span>Cash in the drawer now</span>
                  <strong>{drawerPaise === null ? "..." : formatPaise(drawerPaise)}</strong>
                </div>
                {movements.length > 0 && (
                  <div className="d-flex flex-column gap-1 pt-2 border-top" style={{ maxHeight: 130, overflowY: "auto" }}>
                    {movements.map((m) => (
                      <div key={m.id} className="d-flex justify-content-between gap-2">
                        <span className="text-secondary">{MOVEMENT_LABEL[m.kind]} · {m.reason}</span>
                        <strong className={m.kind === "paid_in" ? "text-success" : undefined}>{m.kind === "paid_in" ? "+" : "-"}{formatPaise(m.amount_paise)}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {mode === "movement" && (
              <div>
                <label className="form-label small fw-semibold">Movement Type</label>
                <select
                  className="pos-input w-100 px-3 py-2"
                  value={movementKind}
                  onChange={(e) => setMovementKind(e.target.value as typeof movementKind)}
                >
                  <option value="paid_in">Paid In (Add Cash)</option>
                  <option value="paid_out">Paid Out</option>
                  <option value="drop">Safe Drop</option>
                  <option value="expense">Petty Expense</option>
                </select>
              </div>
            )}

            <div>
              <label className="form-label small fw-semibold">
                {mode === "open"
                  ? "Opening Cash (₹)"
                  : mode === "movement"
                  ? "Amount (₹)"
                  : "Counted Drawer Cash (₹)"}
              </label>
              <div className="input-group">
                <span className="input-group-text">
                  <FaCoins size={12} />
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-control tabular-nums"
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                />
              </div>
            </div>

            {mode !== "open" && (
              <div>
                <label className="form-label small fw-semibold">
                  {mode === "movement" ? "Reason *" : "Closing Note (optional)"}
                </label>
                <input
                  type="text"
                  className="pos-input w-100 px-3 py-2"
                  placeholder={mode === "movement" ? "e.g. Ice purchase or safe drop" : "Optional note"}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="pos-btn-primary w-100 py-2 fw-semibold"
              style={{ minHeight: 44 }}
            >
              {submitting
                ? "Processing..."
                : mode === "open"
                ? "Open Shift"
                : mode === "movement"
                ? "Record Cash Movement"
                : "Count & Close Shift"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
