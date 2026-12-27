"use client";

import { useCallback, useEffect, useState } from "react";
import { FaBell, FaCheck, FaHandPaper, FaMoneyBillWave, FaReceipt } from "react-icons/fa";
import { type GuestOrderRow, type GuestRequest, type QrStats, type StaffPayment, type QrApi } from "../../lib/api/qrApi";
import { ApiError } from "../../lib/apiClient";
import { formatRupees } from "../../lib/money";
import { distanceText, laneText, paymentLook, qrErrorText, waitText } from "../../lib/qrText";
import { useToast } from "../../context/ToastContext";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { ATTENTION_EVENTS, beep, useLiveStream } from "../../lib/useLiveStream";
import { AskModal, Section } from "./shared";

const REJECT_REASONS = ["Item is finished", "Kitchen is very busy", "We are closing", "Please ask the waiter"];
const KIND_LABEL: Record<GuestRequest["kind"], string> = { waiter: "Wants the waiter", bill: "Wants the bill", water: "Wants water", other: "Needs help" };

type Ask =
  | { kind: "reject-order"; order: GuestOrderRow }
  | { kind: "reject-pay"; pay: StaffPayment }
  | { kind: "confirm-pay"; pay: StaffPayment }
  | { kind: "refunded"; pay: StaffPayment };

/** What needs a person right now: guest orders to accept, calls to answer, payments to check. */
export default function LiveTab({ api, outletId, canSeePayments, canManage }: { api: QrApi; outletId: string | null; canSeePayments: boolean; canManage: boolean }) {
  const [orders, setOrders] = useState<GuestOrderRow[] | null>(null);
  const [calls, setCalls] = useState<GuestRequest[] | null>(null);
  const [pays, setPays] = useState<StaffPayment[]>([]);
  const [stats, setStats] = useState<QrStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [priceFor, setPriceFor] = useState<GuestOrderRow | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const { run, busy } = useAction();
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      const [o, c, p, s] = await Promise.all([
        api.orders("pending"), api.requests(),
        canSeePayments ? api.payments("waiting") : Promise.resolve({ data: [] as StaffPayment[] }),
        canManage ? api.stats(7).catch(() => null) : Promise.resolve(null),
      ]);
      setOrders(o.data); setCalls(c.data); setPays(p.data); setStats(s); setError(null);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load. Check your internet and try again."); }
  }, [api, canSeePayments, canManage]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  const [sound, setSound] = useState(true);
  const live = useLiveStream({ outletId: outletId, channels: ["service"], onChange: () => void load(), onEvent: (t) => { if (sound && ATTENTION_EVENTS.has(t)) beep(); }, pollSeconds: 15 });

  const accept = async (o: GuestOrderRow, confirmPrice = false) => {
    let needPrice = false;
    const ok = await run(() => api.accept(o.id, confirmPrice ? { confirm_price_change: true } : {}), {
      success: `${o.table?.name ?? "Pickup"} order sent to the kitchen.`, successTitle: "Accepted", silent: true,
      onError: (m, e) => { if (e instanceof ApiError && e.code === "PRICE_CHANGED") needPrice = true; else toast.error(qrErrorText(e instanceof ApiError ? e.code : undefined, m)); },
    });
    if (needPrice) setPriceFor(o);
    if (ok !== undefined || needPrice) await load();
  };

  const closeAsk = () => { setAsk(null); setFormError(null); };
  const submitAsk = async (text: string) => {
    if (!ask) return;
    const fail = (m: string, e: unknown) => setFormError(qrErrorText(e instanceof ApiError ? e.code : undefined, m));
    let ok: unknown;
    if (ask.kind === "reject-order") ok = await run(() => api.reject(ask.order.id, text), { success: "The guest was told.", successTitle: "Order rejected", onError: fail, silent: true });
    if (ask.kind === "reject-pay") ok = await run(() => api.rejectPayment(ask.pay.id, text), { success: "Marked as not received.", successTitle: "Saved", onError: fail, silent: true });
    if (ask.kind === "confirm-pay") ok = await run(() => api.confirmPayment(ask.pay.id, text || undefined), { success: "The order went to the kitchen.", successTitle: "Payment confirmed", onError: fail, silent: true });
    if (ask.kind === "refunded") ok = await run(() => api.refunded(ask.pay.id, text || undefined), { success: "Noted.", successTitle: "Marked as refunded", onError: fail, silent: true });
    if (ok !== undefined) { closeAsk(); await load(); }
  };

  const callAction = async (c: GuestRequest, what: "seen" | "done") => {
    const ok = await run(() => (what === "seen" ? api.requestSeen(c.id) : api.requestDone(c.id)), { successTitle: "Saved", success: what === "seen" ? "The guest sees you are coming." : "Done." });
    if (ok !== undefined) await load();
  };

  if (error && orders === null) return <ErrorState message={error} onRetry={() => void load()} />;
  if (orders === null || calls === null) return <LoadingState label="Loading what guests sent..." />;

  const refundDue = pays.filter((p) => p.needs_refund);
  const toCheck = pays.filter((p) => !p.needs_refund);
  const quiet = orders.length === 0 && calls.length === 0 && pays.length === 0;

  return (
    <div>
      <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
        <span className="d-inline-flex align-items-center gap-2 text-secondary" style={{ fontSize: "0.8rem" }} role="status">
          <span style={{ width: 9, height: 9, borderRadius: 99, background: live ? "#1c9a52" : "#e0902a", boxShadow: live ? "0 0 0 4px rgba(28,154,82,.18)" : "none" }} aria-hidden />
          {live ? "Live: new orders show up the moment they come." : "Checking every few seconds."}
        </span>
        <button type="button" className="pos-pill" aria-pressed={sound} onClick={() => { setSound((v) => !v); if (!sound) beep(); }}>{sound ? "Sound on" : "Sound off"}</button>
      </div>
      {stats ? (
        <div className="d-flex flex-wrap gap-2 mb-3" aria-label="Last 7 days">
          {[["Visits", String(stats.visits)], ["Orders", String(stats.orders)], ["Accepted", String(stats.accepted)], ["Sales", formatRupees(stats.accepted_value_paise)], ["Answered in", stats.avg_accept_seconds === null ? "-" : waitText(stats.avg_accept_seconds)]].map(([k, v]) => (
            <div key={k} className="pos-surface-muted rounded-3 px-3 py-2" style={{ minWidth: 100 }}>
              <div className="text-secondary" style={{ fontSize: "0.72rem" }}>{k} · 7 days</div>
              <div className="fw-bold tabular-nums">{v}</div>
            </div>
          ))}
        </div>
      ) : null}
      {quiet ? <EmptyState title="All quiet" description="New guest orders, calls and payments show up here by themselves." /> : null}

      {refundDue.length > 0 && (
        <Section title="Give money back" subtitle="The guest paid but the order could not go through. Refund them in your payment app, then mark it done." aside={<StatusChip tone="danger">{refundDue.length}</StatusChip>}>
          {refundDue.map((p) => (
            <div key={p.id} className="d-flex flex-wrap justify-content-between align-items-center gap-2 border-top py-2">
              <div>
                <div className="fw-semibold">{formatRupees(p.amount_paise)} <span className="text-secondary fw-normal">to {p.guest ?? "the guest"}{p.table ? ` · ${p.table}` : ""}</span></div>
                <div className="text-secondary small">{p.provider === "razorpay" ? "Paid by Razorpay. Refund it in the Razorpay dashboard." : "Paid to your UPI id. Send it back from your bank app."}{p.reference ? ` Reference ${p.reference}.` : ""}</div>
              </div>
              <Button size="sm" variant="warning-soft" leftIcon={<FaCheck size={11} />} onClick={() => setAsk({ kind: "refunded", pay: p })}>I gave it back</Button>
            </div>
          ))}
        </Section>
      )}

      {toCheck.length > 0 && (
        <Section title="Check the payment" subtitle="Open your bank app and see if this money came in." aside={<StatusChip tone="warning">{toCheck.length}</StatusChip>}>
          {toCheck.map((p) => {
            const look = paymentLook(p);
            const manual = p.provider === "manual_upi" && p.status === "awaiting_confirmation";
            return (
              <div key={p.id} className="d-flex flex-wrap justify-content-between align-items-center gap-2 border-top py-2">
                <div>
                  <div className="fw-semibold d-flex align-items-center gap-2"><FaMoneyBillWave className="text-secondary flex-shrink-0" />{formatRupees(p.amount_paise)} <span className="text-secondary fw-normal">from {p.guest ?? "a guest"}{p.table ? ` · ${p.table}` : p.kind === "pickup" ? " · pickup" : ""}</span></div>
                  <div className="text-secondary small">{p.waiting_seconds !== null ? `Waiting ${waitText(p.waiting_seconds)}. ` : ""}{p.note ? `Guest says: ${p.note}` : p.reference ? `Reference ${p.reference}` : ""}</div>
                </div>
                <div className="d-flex align-items-center gap-2">
                  <StatusChip tone={look.tone}>{look.label}</StatusChip>
                  {manual && <>
                    <Button size="sm" variant="danger-soft" onClick={() => setAsk({ kind: "reject-pay", pay: p })}>Not received</Button>
                    <Button size="sm" variant="success" leftIcon={<FaCheck size={11} />} onClick={() => setAsk({ kind: "confirm-pay", pay: p })}>Money came</Button>
                  </>}
                </div>
              </div>
            );
          })}
        </Section>
      )}

      {orders.length > 0 && (
        <Section title="Orders to accept" subtitle="Guests sent these from their phone. Nothing reaches the kitchen until you accept." aside={<StatusChip tone="info">{orders.length}</StatusChip>}>
          <div className="d-flex flex-column gap-3">
            {orders.map((o) => <OrderCard key={o.id} o={o} busy={busy} onAccept={() => void accept(o)} onReject={() => setAsk({ kind: "reject-order", order: o })} />)}
          </div>
        </Section>
      )}

      {calls.length > 0 && (
        <Section title="Guests are calling" aside={<StatusChip tone="warning">{calls.length}</StatusChip>}>
          {calls.map((c) => {
            const lane = laneText(c.lane, c.distance_m);
            return (
              <div key={c.id} className="d-flex flex-wrap justify-content-between align-items-center gap-2 border-top py-2">
                <div>
                  <div className="fw-semibold d-flex align-items-center gap-2">{c.kind === "bill" ? <FaReceipt className="text-secondary flex-shrink-0" /> : c.kind === "waiter" ? <FaHandPaper className="text-secondary flex-shrink-0" /> : <FaBell className="text-secondary flex-shrink-0" />}{c.table.name} <span className="text-secondary fw-normal">· {KIND_LABEL[c.kind]}</span></div>
                  <div className="text-secondary small d-flex flex-wrap align-items-center gap-2">
                    <span>{waitText(c.waiting_seconds)}{c.note ? ` · "${c.note}"` : ""}{c.status === "seen" ? ` · ${c.handled_by ?? "someone"} is coming` : ""}</span>
                    {c.lane && c.lane !== "near" && c.lane !== "not_checked" ? <StatusChip tone={lane.tone}>{lane.label}{c.distance_m !== null ? ` · ${distanceText(c.distance_m)}` : ""}</StatusChip> : null}
                  </div>
                </div>
                <div className="d-flex gap-2">
                  {c.status === "open" && <Button size="sm" variant="secondary" onClick={() => void callAction(c, "seen")}>I am coming</Button>}
                  <Button size="sm" variant="success-soft" leftIcon={<FaCheck size={11} />} onClick={() => void callAction(c, "done")}>Done</Button>
                </div>
              </div>
            );
          })}
        </Section>
      )}

      <AskModal open={ask?.kind === "reject-order"} title="Reject this order" description="The guest sees your reason on their phone." label="Reason" required placeholder="For example: item is finished" suggestions={REJECT_REASONS}
        confirmLabel="Reject order" danger busy={busy} error={formError} onCancel={closeAsk} onConfirm={(t) => void submitAsk(t)} />
      <AskModal open={ask?.kind === "reject-pay"} title="Money did not come" description="The order will not go to the kitchen and the guest is told." label="What happened" required placeholder="For example: nothing in the bank app" suggestions={["Nothing in the bank app", "Amount is different"]}
        confirmLabel="Not received" danger busy={busy} error={formError} onCancel={closeAsk} onConfirm={(t) => void submitAsk(t)} />
      <AskModal open={ask?.kind === "confirm-pay"} title="Money came in" description="The order goes to the kitchen now. The amount is added to the table bill as already paid." label="Bank reference" placeholder="UTR or last digits (optional)"
        confirmLabel="Confirm payment" busy={busy} error={formError} onCancel={closeAsk} onConfirm={(t) => void submitAsk(t)} />
      <AskModal open={ask?.kind === "refunded"} title="Money given back" description="This only notes it here. Make sure you have already refunded the guest." label="Note" placeholder="How you refunded (optional)"
        confirmLabel="Yes, refunded" busy={busy} error={formError} onCancel={closeAsk} onConfirm={(t) => void submitAsk(t)} />
      <Modal open={priceFor !== null} onClose={() => setPriceFor(null)} title="Prices changed" size="sm" description="A dish costs something else now than when the guest ordered."
        footer={<><Button variant="secondary" onClick={() => setPriceFor(null)}>Look again</Button><Button loading={busy} onClick={async () => { const o = priceFor; setPriceFor(null); if (o) await accept(o, true); }}>Accept at today&apos;s prices</Button></>}>
        <p className="mb-0">The guest will see the new total on their phone.</p>
      </Modal>
    </div>
  );
}

function OrderCard({ o, busy, onAccept, onReject }: { o: GuestOrderRow; busy: boolean; onAccept: () => void; onReject: () => void }) {
  const lane = laneText(o.lane, o.distance_m);
  const paid = o.payment?.status === "paid";
  return (
    <div className="rounded-3 border p-3">
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
        <div>
          <div className="fw-bold">{o.kind === "pickup" ? "Pickup" : o.table?.name ?? "Table"} <span className="text-secondary fw-normal">· {o.participant.nickname ?? "Guest"}{o.participant.phone ? ` · ${o.participant.phone}` : ""}</span></div>
          <div className="text-secondary small">{waitText(o.age_seconds)} ago{o.note ? ` · "${o.note}"` : ""}</div>
        </div>
        <div className="d-flex flex-wrap gap-2 align-items-center">
          {o.kind === "table" && o.lane ? <StatusChip tone={lane.tone}>{lane.label}{lane.detail ? ` · ${lane.detail}` : ""}</StatusChip> : null}
          {o.payment ? <StatusChip tone={paid ? "success" : "warning"}>{paid ? "Paid " + formatRupees(o.payment.amount_paise) : "Payment pending"}</StatusChip> : null}
        </div>
      </div>
      <ul className="list-unstyled my-2 mb-2" style={{ fontSize: "0.9rem" }}>
        {o.lines.filter((l) => !l.removed).map((l) => (
          <li key={l.line} className="d-flex justify-content-between gap-2">
            <span><strong>{l.quantity} ×</strong> {l.name}{l.variant_name ? ` (${l.variant_name})` : ""}{l.note ? <span className="text-secondary"> · {l.note}</span> : null}</span>
            <span className="tabular-nums text-secondary">{formatRupees(l.total_paise)}</span>
          </li>
        ))}
      </ul>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div className="fw-bold tabular-nums">Total {formatRupees(o.total_paise)}</div>
        <div className="d-flex gap-2">
          <Button size="sm" variant="danger-soft" disabled={busy} onClick={onReject}>Reject</Button>
          <Button size="sm" variant="success" disabled={busy} leftIcon={<FaCheck size={11} />} onClick={onAccept}>Accept and send to kitchen</Button>
        </div>
      </div>
    </div>
  );
}
