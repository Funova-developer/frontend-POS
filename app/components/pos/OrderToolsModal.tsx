"use client";

import { useMemo, useState } from "react";
import {
  FaArrowsAltH, FaBan, FaTools, FaCoins, FaExchangeAlt, FaLayerGroup, FaMinusCircle, FaPlusCircle,
  FaCut, FaPrint, FaReceipt, FaRedo, FaTrashAlt, FaUndo, FaUserEdit,
} from "react-icons/fa";
import Modal from "../ui/Modal";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import StatusChip from "../ui/StatusChip";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { ApiError } from "../../lib/apiClient";
import { errorMessage, useAction } from "../../lib/useAction";
import { formatRupees, paiseToInput, rupeesToPaise } from "../../lib/money";
import { formatPaise } from "../../lib/api/posTypes";
import type { PaymentMethod, PosOrder, PosTable } from "../../lib/api/posTypes";
import { orderToolsApi, customersApi, type CustomerFull } from "../../lib/api/orderToolsApi";
import { posCoreApi } from "../../lib/api/posCoreApi";
import SplitPanel from "./tools/SplitPanel";
import ApprovalPanel, { type ApprovalGate } from "./tools/ApprovalPanel";
import {
  Actions, Back, MethodSelect, OrderPicker, PanelTitle, ReasonField, TablePicker, reasonOk,
} from "./tools/panels";

type View =
  | "menu" | "transfer" | "addTable" | "removeTable" | "moveItems" | "merge" | "advance" | "details"
  | "split" | "cancelOrder" | "reopen" | "cancelBill" | "refund" | "void";

interface Props {
  order: PosOrder;
  outletId: string;
  /** Every table of the outlet, with status. */
  tables: PosTable[];
  /** Open orders of the outlet (to merge with or move items to). */
  runningOrders: PosOrder[];
  /** The till of the open shift. Cash taken or given back goes through it. */
  registerId?: string;
  onClose: () => void;
  /** The order after a change. null when it is gone from the running list. */
  onChanged: (order: PosOrder, others?: PosOrder[]) => void;
}

const STATUS_TONE: Record<string, "success" | "warning" | "danger" | "info" | "neutral"> = {
  open: "info", billed: "warning", completed: "success", partially_refunded: "warning",
  refunded: "neutral", cancelled: "danger", voided: "danger",
};
const STATUS_TEXT: Record<string, string> = {
  open: "Open", billed: "Billed, not paid", completed: "Paid", partially_refunded: "Part refunded",
  refunded: "Refunded", cancelled: "Cancelled", voided: "Voided",
};

export default function OrderToolsModal({ order, outletId, tables, runningOrders, registerId, onClose, onChanged }: Props) {
  const { can } = useAuth();
  const toast = useToast();
  const { busy, run } = useAction();
  const [view, setView] = useState<View>("menu");
  const [gate, setGate] = useState<(ApprovalGate & { retry: (approvalId: string) => Promise<void> }) | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // form state, one set for all panels (only one panel is open at a time)
  const [toTable, setToTable] = useState("");
  const [fromTable, setFromTable] = useState("");
  const [reason, setReason] = useState("");
  const [pickedItems, setPickedItems] = useState<string[]>([]);
  const [moveTo, setMoveTo] = useState<"order" | "table">("order");
  const [targetOrder, setTargetOrder] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [covers, setCovers] = useState(order.guests ? String(order.guests) : "");
  const [note, setNote] = useState(order.note ?? "");
  const [custQuery, setCustQuery] = useState("");
  const [custResults, setCustResults] = useState<CustomerFull[]>([]);
  const [customer, setCustomer] = useState<{ id: string | null; name: string } | null>(null);

  const status = order.status;
  const oid = outletId;
  const liveItems = order.items.filter((i) => i.status !== "cancelled");
  const orderTables = useMemo(() => order.tables ?? [], [order.tables]);
  const paid = order.paid_paise ?? 0;
  const refundable = Math.max(0, paid - (order.refunded_paise ?? 0));
  const isDine = (order.order_type ?? order.channel) === "dine_in";
  const others = runningOrders.filter((o) => o.id !== order.id && o.status === "open");
  const otherDine = others.filter((o) => (o.order_type ?? o.channel) === "dine_in");

  const ownTable = useMemo(() => new Set(orderTables.map((t) => t.id)), [orderTables]);
  const freeTable = (t: PosTable) => t.status === "free" && !ownTable.has(t.id);

  const needTransfer = can("order.transfer", oid);
  const tiles = [
    { id: "transfer" as View, show: status === "open" && needTransfer && isDine, icon: <FaExchangeAlt />, title: "Move to another table", desc: "The guests changed seats. The old table is free at once." },
    { id: "addTable" as View, show: status === "open" && needTransfer && isDine, icon: <FaPlusCircle />, title: "Join another table", desc: "A big party sits at more than one table." },
    { id: "removeTable" as View, show: status === "open" && needTransfer && isDine && orderTables.length > 1, icon: <FaMinusCircle />, title: "Take a table off", desc: "Free one of the tables of this order." },
    { id: "moveItems" as View, show: status === "open" && needTransfer && liveItems.length > 0, icon: <FaArrowsAltH />, title: "Move items", desc: "Split the bill: send some items to another order or table." },
    { id: "split" as View, show: status === "open" && can("bill.create", oid) && liveItems.length > 0, icon: <FaCut />, title: "Split the bill", desc: "Separate bills for each person or group, each with its own bill number. The table stays busy until all are paid." },
    { id: "merge" as View, show: status === "open" && needTransfer && isDine && otherDine.length > 0, icon: <FaLayerGroup />, title: "Merge with another order", desc: "Two parties sit together. Their items come here." },
    { id: "advance" as View, show: status === "open" && can("payment.take", oid), icon: <FaCoins />, title: "Take an advance", desc: "Money taken before the bill. It is counted when the bill is paid." },
    { id: "details" as View, show: status === "open" && can("order.create", oid), icon: <FaUserEdit />, title: "Guests, note, customer", desc: "Change how many guests, add a note or attach a customer." },
    { id: "cancelOrder" as View, show: status === "open" && can("order.create", oid), icon: <FaBan />, title: "Cancel this order", desc: "Frees the tables. Items the kitchen already has need a manager.", danger: true },
    { id: "reopen" as View, show: status === "billed" && can("bill.create", oid), icon: <FaRedo />, title: "Re-open the bill", desc: "Guests want to add something. The bill number is kept.", approval: !can("order.reopen", oid) },
    { id: "cancelBill" as View, show: status === "billed" && can("bill.create", oid), icon: <FaBan />, title: "Cancel the bill", desc: "Nobody paid. The number stays used and shows as cancelled.", danger: true, approval: !can("bill.cancel", oid) },
    { id: "refund" as View, show: (status === "completed" || status === "partially_refunded") && can("payment.take", oid) && refundable > 0, icon: <FaUndo />, title: "Give money back", desc: "A refund of part or all of what was paid.", approval: !can("payment.refund", oid) },
    { id: "void" as View, show: status === "completed" && can("order.void", oid), icon: <FaTrashAlt />, title: "Void the sale", desc: "Cancel a finished sale. Stock goes back. Use for mistakes.", danger: true },
  ].filter((t) => t.show);

  const canReprint = (status === "billed" || status === "completed" || status === "partially_refunded") && can("bill.create", oid);

  /** Runs an action. When the server says a manager must approve, the approval screen opens and the action is repeated with the yes. */
  const guarded = async (summary: string, why: string, fn: (approvalId?: string) => Promise<void>) => {
    try {
      await fn();
    } catch (err) {
      if (err instanceof ApiError && err.code === "APPROVAL_REQUIRED") {
        const d = (err.details ?? {}) as { approval_action?: string; subject_id?: string };
        setGate({ action: d.approval_action ?? "", subjectId: d.subject_id ?? order.id, reason: why, summary, retry: async (id) => fn(id) });
        return;
      }
      throw err;
    }
  };

  const finish = (updated: PosOrder, message: string, more?: PosOrder[]) => {
    toast.success(message);
    onChanged(updated, more);
    onClose();
  };

  const go = (v: View) => {
    setView(v);
    setFormError(null);
    setReason("");
    setToTable("");
    setFromTable("");
    setPickedItems([]);
    setTargetOrder("");
    setAmount(v === "refund" ? paiseToInput(refundable) : "");
    setReference("");
    setMethod("cash");
  };

  const submit = (fn: () => Promise<void>) =>
    void run(fn, { silent: true, onError: (m) => setFormError(m) });

  const showCustomerSearch = async () => {
    if (!custQuery.trim()) return;
    try {
      setCustResults((await customersApi.list({ search: custQuery.trim(), limit: 6 })).data);
    } catch (err) {
      setFormError(errorMessage(err, "Customer search failed."));
    }
  };

  // ---------- panels ----------
  const body = (() => {
    if (gate) {
      return (
        <ApprovalPanel
          gate={gate}
          onBack={() => setGate(null)}
          onApproved={(id) => {
            const retry = gate.retry;
            setGate(null);
            void run(() => retry(id), { silent: true, onError: (m) => setFormError(m) });
          }}
        />
      );
    }

    if (view === "transfer") {
      const choices = tables;
      return (
        <>
          <Back onClick={() => go("menu")} />
          <PanelTitle title="Move to another table" hint={`Now at ${order.table_name ?? "no table"}. Pick a free table.`} />
          {orderTables.length > 1 && (
            <div className="mb-3">
              <div className="small fw-semibold mb-2">Which of the tables moves?</div>
              <div className="d-flex gap-2 flex-wrap">
                {orderTables.map((t) => (
                  <button key={t.id} type="button" className="ot-table-btn" style={{ minWidth: 70 }} aria-pressed={fromTable === t.id} onClick={() => setFromTable(t.id)}>{t.name}</button>
                ))}
              </div>
            </div>
          )}
          <TablePicker tables={choices} value={toTable} onChange={setToTable} isFree={freeTable} />
          {formError && <div className="text-danger small mt-3">{formError}</div>}
          <Actions>
            <Button variant="secondary" onClick={() => go("menu")}>Cancel</Button>
            <Button loading={busy} disabled={!toTable || (orderTables.length > 1 && !fromTable)} onClick={() => submit(async () => {
              const u = await orderToolsApi.transferTable(order.id, toTable, orderTables.length > 1 ? fromTable : undefined);
              finish(u, `Moved to ${u.table_name ?? "the new table"}`);
            })}>Move</Button>
          </Actions>
        </>
      );
    }

    if (view === "addTable") {
      return (
        <>
          <Back onClick={() => go("menu")} />
          <PanelTitle title="Join another table" hint="The table stays with this order. One bill for all the tables." />
          <TablePicker tables={tables} value={toTable} onChange={setToTable} isFree={freeTable} />
          {formError && <div className="text-danger small mt-3">{formError}</div>}
          <Actions>
            <Button variant="secondary" onClick={() => go("menu")}>Cancel</Button>
            <Button loading={busy} disabled={!toTable} onClick={() => submit(async () => {
              const u = await orderToolsApi.addTable(order.id, toTable);
              finish(u, `Tables: ${u.table_name}`);
            })}>Join table</Button>
          </Actions>
        </>
      );
    }

    if (view === "removeTable") {
      return (
        <>
          <Back onClick={() => go("menu")} />
          <PanelTitle title="Take a table off" hint="The table becomes free at once. The order keeps its other tables." />
          <div className="d-flex gap-2 flex-wrap">
            {orderTables.map((t) => (
              <button key={t.id} type="button" className="ot-table-btn" style={{ minWidth: 80 }} aria-pressed={toTable === t.id} onClick={() => setToTable(t.id)}>
                {t.name}<small>{t.floor_name}</small>
              </button>
            ))}
          </div>
          {formError && <div className="text-danger small mt-3">{formError}</div>}
          <Actions>
            <Button variant="secondary" onClick={() => go("menu")}>Cancel</Button>
            <Button loading={busy} disabled={!toTable} onClick={() => submit(async () => {
              const u = await orderToolsApi.removeTable(order.id, toTable);
              finish(u, `Table taken off. Now: ${u.table_name}`);
            })}>Take it off</Button>
          </Actions>
        </>
      );
    }

    if (view === "moveItems") {
      const toggle = (id: string) => setPickedItems((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
      const ready = pickedItems.length > 0 && (moveTo === "order" ? !!targetOrder : !!toTable);
      return (
        <>
          <Back onClick={() => go("menu")} />
          <PanelTitle title="Move items" hint="Tick the items that go. The kitchen state of each item stays the same." />
          <div className="ot-list mb-3">
            {liveItems.map((i) => (
              <label key={i.id} className={`ot-row ot-pick ${pickedItems.includes(i.id) ? "ot-on" : ""}`}>
                <input type="checkbox" checked={pickedItems.includes(i.id)} onChange={() => toggle(i.id)} />
                <span>{i.quantity ?? i.qty}× {i.name}{i.variant_name ? ` (${i.variant_name})` : ""}</span>
                <span className="ot-amt">{formatPaise(i.line_total_paise)}</span>
              </label>
            ))}
          </div>
          <div className="d-flex gap-2 mb-3">
            <Button size="sm" variant={moveTo === "order" ? "primary" : "secondary"} onClick={() => setMoveTo("order")}>To another order</Button>
            <Button size="sm" variant={moveTo === "table" ? "primary" : "secondary"} onClick={() => setMoveTo("table")}>To a free table</Button>
          </div>
          {moveTo === "order" ? (
            <OrderPicker orders={others} value={targetOrder} onChange={setTargetOrder} empty="There is no other open order. Pick a free table instead." />
          ) : (
            <TablePicker tables={tables} value={toTable} onChange={setToTable} isFree={(t) => t.status === "free"} />
          )}
          {formError && <div className="text-danger small mt-3">{formError}</div>}
          <Actions>
            <Button variant="secondary" onClick={() => go("menu")}>Cancel</Button>
            <Button loading={busy} disabled={!ready} onClick={() => submit(async () => {
              const r = await orderToolsApi.moveItems(order.id, pickedItems, moveTo === "order" ? { toOrderId: targetOrder } : { toTableId: toTable });
              finish(r.from, `${pickedItems.length} item${pickedItems.length === 1 ? "" : "s"} moved`, [r.to]);
            })}>Move {pickedItems.length || ""} item{pickedItems.length === 1 ? "" : "s"}</Button>
          </Actions>
        </>
      );
    }

    if (view === "split") {
      return (
        <SplitPanel
          order={order}
          busy={busy}
          error={formError}
          onBack={() => go("menu")}
          onSplit={async (parts) => submit(async () => {
            const r = await orderToolsApi.split(order.id, parts);
            finish(r.order, `${r.parts.length} new bill${r.parts.length === 1 ? "" : "s"} made`, r.parts);
          })}
        />
      );
    }

    if (view === "merge") {
      return (
        <>
          <Back onClick={() => go("menu")} />
          <PanelTitle title="Merge with another order" hint="Items, tables and guests of the chosen order come into this one. The chosen order is closed." />
          <OrderPicker orders={otherDine} value={targetOrder} onChange={setTargetOrder} empty="No other dine-in order is open." />
          {formError && <div className="text-danger small mt-3">{formError}</div>}
          <Actions>
            <Button variant="secondary" onClick={() => go("menu")}>Cancel</Button>
            <Button loading={busy} disabled={!targetOrder} onClick={() => submit(async () => {
              const u = await orderToolsApi.merge(order.id, targetOrder);
              finish(u, "Orders merged");
            })}>Merge</Button>
          </Actions>
        </>
      );
    }

    if (view === "advance" || view === "refund") {
      const isRefund = view === "refund";
      const paise = rupeesToPaise(amount);
      const limit = isRefund ? refundable : null;
      const err = amount && paise === null ? "Type an amount like 250 or 250.50" : paise !== null && paise <= 0 ? "Amount must be more than zero" : limit !== null && paise !== null && paise > limit ? `You can give back at most ${formatRupees(limit)}` : null;
      const valid = paise !== null && paise > 0 && !err && (!isRefund || reasonOk(reason));
      const doIt = async (approvalId?: string) => {
        if (paise === null) return;
        if (isRefund) {
          const u = await orderToolsApi.refund(order.id, { amount_paise: paise, method, reason: reason.trim(), register_id: registerId, ...(approvalId ? { approval_id: approvalId } : {}) });
          finish(u, `${formatRupees(paise)} given back`);
        } else {
          const u = await orderToolsApi.advance(order.id, { method, amount_paise: paise, reference: reference.trim() || undefined, register_id: registerId });
          finish(u, `Advance of ${formatRupees(paise)} taken`);
        }
      };
      return (
        <>
          <Back onClick={() => go("menu")} />
          <PanelTitle
            title={isRefund ? "Give money back" : "Take an advance"}
            hint={isRefund ? `Paid ${formatRupees(paid)}${order.refunded_paise ? `, already given back ${formatRupees(order.refunded_paise)}` : ""}. You can give back ${formatRupees(refundable)} more.` : "The advance is taken off the bill when it is paid. It shows as Advance on the bill."}
          />
          <div className="row g-3">
            <div className="col-12 col-sm-6">
              <FormField label="Amount (₹)" required error={err}>
                {(p) => <input className="fv-input" {...p} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />}
              </FormField>
            </div>
            <div className="col-12 col-sm-6"><MethodSelect value={method} onChange={(v) => setMethod(v as PaymentMethod)} label={isRefund ? "Give back by" : "Paid by"} /></div>
            {!isRefund && method !== "cash" && (
              <div className="col-12"><FormField label="Reference" optional hint="UPI id, card slip number or similar.">{(p) => <input className="fv-input" {...p} value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80} />}</FormField></div>
            )}
            {isRefund && (
              <div className="col-12"><ReasonField value={reason} onChange={setReason} suggestions={["Guest not happy", "Wrong item", "Billed twice", "Wrong amount"]} /></div>
            )}
          </div>
          {method === "cash" && !registerId && <div className="small text-danger mt-3">Open a cash shift first. Cash goes through the till.</div>}
          {formError && <div className="text-danger small mt-3">{formError}</div>}
          <Actions>
            <Button variant="secondary" onClick={() => go("menu")}>Cancel</Button>
            <Button loading={busy} disabled={!valid || (method === "cash" && !registerId)} onClick={() => submit(() => guarded(`Give back ${formatRupees(paise)} on bill ${order.bill_no ?? "#" + order.order_no}`, reason.trim() || "Refund", doIt))}>
              {isRefund ? `Give back ${paise ? formatRupees(paise) : ""}` : `Take ${paise ? formatRupees(paise) : "advance"}`}
            </Button>
          </Actions>
        </>
      );
    }

    if (view === "void" || view === "cancelOrder" || view === "cancelBill" || view === "reopen") {
      const cfg = {
        void: { title: "Void the sale", hint: "The sale is cancelled, stock goes back, and the bill number stays used. This cannot be undone.", button: "Void the sale", danger: true, sugg: ["Wrong order", "Billed by mistake", "Guest left", "Test sale"], ok: "Sale voided" },
        cancelOrder: { title: "Cancel this order", hint: "The order ends and the tables are free. Items the kitchen already has need a manager's yes.", button: "Cancel the order", danger: true, sugg: ["Guests left", "Wrong table", "Entered by mistake", "Duplicate order"], ok: "Order cancelled" },
        cancelBill: { title: "Cancel the bill", hint: "Nobody paid for it. The bill number stays used and shows as cancelled in reports.", button: "Cancel the bill", danger: true, sugg: ["Wrong bill", "Guest changed mind", "Billed by mistake"], ok: "Bill cancelled" },
        reopen: { title: "Re-open the bill", hint: "The order goes back to open so items can be added. The bill number is kept for it.", button: "Re-open", danger: false, sugg: ["Guests want to add items", "Wrong discount", "Wrong customer"], ok: "Bill re-opened" },
      }[view];
      const doIt = async (approvalId?: string) => {
        const r = reason.trim();
        const u = view === "void" ? await orderToolsApi.voidOrder(order.id, r) : view === "cancelOrder" ? await orderToolsApi.cancelOrder(order.id, r, approvalId) : view === "cancelBill" ? await orderToolsApi.cancelBill(order.id, r, approvalId) : await orderToolsApi.reopen(order.id, r, approvalId);
        finish(u, cfg.ok);
      };
      return (
        <>
          <Back onClick={() => go("menu")} />
          <PanelTitle title={cfg.title} hint={cfg.hint} />
          <ReasonField value={reason} onChange={setReason} suggestions={cfg.sugg} />
          {formError && <div className="text-danger small mt-3">{formError}</div>}
          <Actions>
            <Button variant="secondary" onClick={() => go("menu")}>Go back</Button>
            <Button variant={cfg.danger ? "danger" : "primary"} loading={busy} disabled={!reasonOk(reason)} onClick={() => submit(() => guarded(`${cfg.title}: ${order.bill_no ?? "#" + order.order_no}`, reason.trim(), doIt))}>{cfg.button}</Button>
          </Actions>
        </>
      );
    }

    if (view === "details") {
      return (
        <>
          <Back onClick={() => go("menu")} />
          <PanelTitle title="Guests, note, customer" />
          <div className="row g-3">
            <div className="col-12 col-sm-4">
              <FormField label="Guests" optional>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={covers} onChange={(e) => setCovers(e.target.value.replace(/\D/g, "").slice(0, 3))} />}</FormField>
            </div>
            <div className="col-12 col-sm-8">
              <FormField label="Note for the order" optional>{(p) => <input className="fv-input" {...p} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Birthday, allergy, window seat" />}</FormField>
            </div>
            <div className="col-12">
              <FormField label="Customer" optional hint={customer ? undefined : order.customer_name ? `Now: ${order.customer_name}` : "Walk-in guest"}>
                {(p) => (
                  <div className="d-flex gap-2">
                    <input className="fv-input" {...p} placeholder="Name or phone" value={custQuery} onChange={(e) => setCustQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void showCustomerSearch(); } }} />
                    <Button variant="secondary" onClick={() => void showCustomerSearch()}>Search</Button>
                  </div>
                )}
              </FormField>
              {customer && <div className="mt-2"><StatusChip tone="success">{customer.id ? customer.name : "Walk-in guest"}</StatusChip></div>}
              {custResults.length > 0 && (
                <div className="ot-list mt-2">
                  {custResults.map((c) => (
                    <div key={c.id} className="ot-row ot-pick" onClick={() => { setCustomer({ id: c.id, name: c.name }); setCustResults([]); }}>
                      <span className="fw-semibold">{c.name}</span><span className="text-secondary small">{c.phone}</span>
                    </div>
                  ))}
                </div>
              )}
              {(order.customer_id || customer?.id) && <button type="button" className="ot-back mt-2" onClick={() => setCustomer({ id: null, name: "Walk-in guest" })}>Make it a walk-in guest</button>}
            </div>
          </div>
          {formError && <div className="text-danger small mt-3">{formError}</div>}
          <Actions>
            <Button variant="secondary" onClick={() => go("menu")}>Cancel</Button>
            <Button loading={busy} onClick={() => submit(async () => {
              const body: { covers?: number | null; note?: string | null; customer_id?: string | null } = {};
              const n = covers ? Number(covers) : null;
              if (n !== (order.guests ?? null)) body.covers = n;
              if ((note.trim() || null) !== (order.note ?? null)) body.note = note.trim() || null;
              if (customer) body.customer_id = customer.id;
              if (Object.keys(body).length === 0) { go("menu"); return; }
              finish(await orderToolsApi.patch(order.id, body), "Order updated");
            })}>Save</Button>
          </Actions>
        </>
      );
    }

    // ---------- menu ----------
    const money = (label: string, v: number | undefined) => (
      <div><div className="ot-k">{label}</div><div className="ot-v">{formatPaise(v ?? 0)}</div></div>
    );
    return (
      <>
        <div className="ot-summary">
          <div>
            <div className="ot-k">Order</div>
            <div className="ot-v">#{order.order_no ?? order.id.slice(0, 5)}{order.bill_no ? ` · ${order.bill_no}` : ""}</div>
          </div>
          <div><div className="ot-k">Where</div><div className="ot-v">{order.table_name ? `Table ${order.table_name}` : order.channel === "takeaway" ? "Takeaway" : order.channel === "delivery" ? "Delivery" : "Counter"}</div></div>
          {money("Total", order.total_paise)}
          {money("Paid", paid)}
          <StatusChip tone={STATUS_TONE[status] ?? "neutral"}>{STATUS_TEXT[status] ?? status}</StatusChip>
        </div>

        {tiles.length === 0 && !canReprint ? (
          <div className="text-center text-secondary py-4 small">
            {status === "open" ? "Your role cannot change this order." : "Nothing more can be done with this order. It is finished."}
          </div>
        ) : (
          <>
            <div className="ot-section">What do you want to do?</div>
            <div className="ot-grid">
              {tiles.map((t) => (
                <button key={t.id} type="button" className={`ot-tile ${t.danger ? "ot-danger" : ""}`} onClick={() => go(t.id)}>
                  <span className="ot-ico">{t.icon}</span>
                  <span>
                    <div className="ot-t">{t.title}</div>
                    <div className="ot-d">{t.desc}</div>
                    {t.approval && <span className="ot-badge">Needs a manager&apos;s yes</span>}
                  </span>
                </button>
              ))}
              {canReprint && (
                <button type="button" className="ot-tile" onClick={() => submit(async () => {
                  await posCoreApi.reprintBill(order.id);
                  toast.success("The bill is sent to the printer");
                })}>
                  <span className="ot-ico"><FaPrint /></span>
                  <span><div className="ot-t">Print the bill again</div><div className="ot-d">Prints a copy marked as a duplicate.</div></span>
                </button>
              )}
            </div>
          </>
        )}
        {formError && <div className="text-danger small mt-3">{formError}</div>}

        {(order.payments?.length ?? 0) > 0 && (
          <>
            <div className="ot-section">Money on this order</div>
            <div className="ot-list">
              {order.payments!.map((p) => (
                <div key={p.id} className="ot-row">
                  <span className="text-secondary" style={{ width: 70 }}>{p.kind === "refund" ? "Refund" : p.kind === "advance" ? "Advance" : "Payment"}</span>
                  <span className="text-capitalize">{p.method.replace("_", " ")}</span>
                  {p.reason && <span className="text-secondary small">· {p.reason}</span>}
                  <span className="ot-amt" style={p.kind === "refund" ? { color: "var(--fv-red)" } : undefined}>
                    {p.kind === "refund" ? "−" : ""}{formatPaise(p.amount_paise - (p.change_paise ?? 0))}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
        {order.void_reason || order.cancel_reason ? (
          <div className="small text-secondary mt-3"><FaReceipt className="me-2" />Reason: {order.void_reason ?? order.cancel_reason}</div>
        ) : null}
      </>
    );
  })();

  return (
    <Modal open onClose={onClose} title="Order tools" size="lg" dismissible={!busy} icon={<FaTools />}>
      {body}
    </Modal>
  );
}
