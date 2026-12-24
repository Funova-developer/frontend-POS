"use client";

import { useMemo, useState } from "react";
import { FaMinus, FaPlus, FaTimes, FaUserPlus } from "react-icons/fa";
import Button from "../../ui/Button";
import { formatPaise } from "../../../lib/api/posTypes";
import type { PosOrder } from "../../../lib/api/posTypes";
import { orderToolsApi, type SplitResult } from "../../../lib/api/orderToolsApi";
import { partOfLine, quantityLeft } from "../../../lib/splitMath";
import { Actions, Back, PanelTitle } from "./panels";

const MAX_BILLS = 8;

/**
 * Separate bills for one table: "Rohan pays for his own food". Each new bill gets its own bill number, GST and payments.
 * The first bill keeps whatever nobody took.
 */
export default function SplitPanel({
  order, busy, error, onBack, onSplit,
}: {
  order: PosOrder;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onSplit: (parts: Array<{ label: string; lines: Array<{ item_id: string; quantity: number }> }>) => Promise<SplitResult | void>;
}) {
  const items = useMemo(() => order.items.filter((i) => i.status !== "cancelled"), [order.items]);
  // extra bills: label + how many of each line it takes
  const [bills, setBills] = useState<Array<{ label: string; take: Record<string, number> }>>([{ label: "", take: {} }]);

  const qty = (i: (typeof items)[number]) => Number(i.quantity ?? i.qty ?? 1);
  const takenFrom = (itemId: string) => bills.map((b) => b.take[itemId] ?? 0);
  const setTake = (bi: number, itemId: string, q: number) =>
    setBills((all) => all.map((b, k) => (k === bi ? { ...b, take: { ...b.take, [itemId]: q } } : b)));

  const billTotal = (bi: number) =>
    items.reduce((s, i) => s + partOfLine(i.line_total_paise, qty(i), bills[bi].take[i.id] ?? 0), 0);
  const movedTotal = bills.reduce((sum, _b, k) => sum + billTotal(k), 0);
  const itemsTotal = items.reduce((s, i) => s + i.line_total_paise, 0);
  const left = (i: (typeof items)[number]) => quantityLeft(qty(i), takenFrom(i.id));
  const overTaken = items.some((i) => takenFrom(i.id).reduce((a, b) => a + b, 0) > qty(i));
  const keepsSomething = items.some((i) => left(i) > 0);
  const emptyBill = bills.some((_, k) => billTotal(k) === 0 && !Object.values(bills[k].take).some((q) => q > 0));
  const ready = !overTaken && keepsSomething && !emptyBill && bills.length > 0;

  const wholeStep = (i: (typeof items)[number]) => (Number.isInteger(qty(i)) ? 1 : 0.5);

  return (
    <>
      <Back onClick={onBack} />
      <PanelTitle
        title="Split the bill"
        hint="Make a separate bill for each person or group. Everyone gets their own bill number and pays on their own. The table stays busy until every bill is paid."
      />
      <div className="ot-list mb-3">
        <div className="ot-row" style={{ fontWeight: 700, background: "var(--bg-surface-muted)" }}>
          <span>Item</span>
          <span className="ms-auto d-flex gap-3 align-items-center">
            <span style={{ minWidth: 70, textAlign: "center" }}>Stays here</span>
            {bills.map((b, k) => <span key={k} style={{ minWidth: 104, textAlign: "center" }}>{b.label.trim() || `Bill ${k + 2}`}</span>)}
          </span>
        </div>
        {items.map((i) => (
          <div key={i.id} className="ot-row">
            <span>
              {qty(i)}× {i.name}{i.variant_name ? ` (${i.variant_name})` : ""}
              <span className="text-secondary ms-2">{formatPaise(i.line_total_paise)}</span>
            </span>
            <span className="ms-auto d-flex gap-3 align-items-center">
              <span style={{ minWidth: 70, textAlign: "center", fontWeight: 700 }}>{left(i)}</span>
              {bills.map((b, k) => {
                const mine = b.take[i.id] ?? 0;
                const room = left(i);
                return (
                  <span key={k} className="d-inline-flex align-items-center justify-content-center gap-1" style={{ minWidth: 104 }}>
                    <button type="button" className="fv-chip" style={{ border: 0, cursor: "pointer", opacity: mine <= 0 ? 0.4 : 1 }}
                      disabled={mine <= 0} aria-label={`Take one less for ${b.label || `Bill ${k + 2}`}`}
                      onClick={() => setTake(k, i.id, Math.max(0, mine - wholeStep(i)))}><FaMinus size={9} /></button>
                    <span style={{ minWidth: 22, textAlign: "center", fontWeight: 700 }}>{mine}</span>
                    <button type="button" className="fv-chip" style={{ border: 0, cursor: "pointer", opacity: room <= 0 ? 0.4 : 1 }}
                      disabled={room <= 0} aria-label={`Give one more to ${b.label || `Bill ${k + 2}`}`}
                      onClick={() => setTake(k, i.id, mine + Math.min(wholeStep(i), room))}><FaPlus size={9} /></button>
                  </span>
                );
              })}
            </span>
          </div>
        ))}
      </div>

      <div className="d-flex flex-wrap gap-3 mb-3">
        {bills.map((b, k) => (
          <div key={k} className="flex-fill" style={{ minWidth: 190 }}>
            <label className="small fw-semibold d-flex justify-content-between">
              <span>Name of bill {k + 2}</span>
              {bills.length > 1 && (
                <button type="button" className="text-danger small" style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }} onClick={() => setBills((a) => a.filter((_, x) => x !== k))}>
                  <FaTimes size={9} className="me-1" />Remove
                </button>
              )}
            </label>
            <input className="fv-input" maxLength={40} placeholder={`e.g. Rohan (default: Bill ${k + 2})`} value={b.label}
              onChange={(e) => setBills((a) => a.map((x, y) => (y === k ? { ...x, label: e.target.value } : x)))} />
            <div className="small text-secondary mt-1">Comes to about {formatPaise(billTotal(k))} <span title="Tax is worked out again on the new bill">+ tax</span></div>
          </div>
        ))}
        {bills.length < MAX_BILLS && (
          <div className="d-flex align-items-end">
            <Button size="sm" variant="secondary" onClick={() => setBills((a) => [...a, { label: "", take: {} }])}><FaUserPlus className="me-1" /> Add a bill</Button>
          </div>
        )}
      </div>

      <div className="small text-secondary">
        {movedTotal > 0 ? `${formatPaise(movedTotal)} of ${formatPaise(itemsTotal)} moves to the new bills.` : "Tap + under a bill to give it items."}
        {" "}Prices shown are before the final tax rounding.
      </div>
      {!keepsSomething && <div className="text-danger small mt-2">Leave at least one item on this bill.</div>}
      {emptyBill && <div className="text-danger small mt-2">Every new bill needs at least one item. Remove the empty one.</div>}
      {error && <div className="text-danger small mt-2">{error}</div>}
      <Actions>
        <Button variant="secondary" onClick={onBack}>Cancel</Button>
        <Button loading={busy} disabled={!ready} onClick={() => void onSplit(
          bills.map((b, k) => ({
            label: b.label.trim() || `Bill ${k + 2}`,
            lines: Object.entries(b.take).filter(([, q]) => q > 0).map(([item_id, quantity]) => ({ item_id, quantity })),
          })),
        )}>
          Make {bills.length} new bill{bills.length === 1 ? "" : "s"}
        </Button>
      </Actions>
    </>
  );
}
