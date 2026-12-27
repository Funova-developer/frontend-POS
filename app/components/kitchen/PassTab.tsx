"use client";

import { useCallback, useState } from "react";
import { FaCheck } from "react-icons/fa";
import { type KdsApi, type KdsExpoOrder } from "../../lib/api/kdsApi";
import { ApiError } from "../../lib/apiClient";
import { useToast } from "../../context/ToastContext";
import { minutesText, ORDER_TYPE, skippedText } from "../../lib/kitchenText";
import Button from "../ui/Button";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { usePolling } from "../qr/shared";

/** The pass: for every order, which dishes are ready and which are still cooking, so the waiter takes a full plate set. */
export default function PassTab({ api, canOperate }: { api: KdsApi; canOperate: boolean }) {
  const [orders, setOrders] = useState<KdsExpoOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();
  const load = useCallback(async () => {
    try { setOrders((await api.expo()).data); setError(null); } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the pass."); }
  }, [api]);
  usePolling(load, 5000);

  const handOver = async (o: KdsExpoOrder) => {
    setBusy(o.order_id);
    try {
      const r = await api.act({ action: "serve", item_ids: o.ready.map((i) => i.id) });
      if (r.applied.length) toast.success(`${r.applied.length} dish${r.applied.length === 1 ? "" : "es"} handed over.`, "Done");
      else toast.warning(r.skipped[0] ? skippedText(r.skipped[0].reason) : "Nothing to hand over.", "Not done");
    } catch (e) { toast.error(e instanceof ApiError ? e.message : "Could not do that. Try again.", "Not done"); }
    finally { setBusy(null); void load(); }
  };

  if (error && !orders) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!orders) return <LoadingState label="Loading the pass..." />;
  if (orders.length === 0) return <EmptyState title="Nothing at the pass" description="Dishes that are ready or still cooking show up here, order by order." />;
  return (
    <div className="row g-3">
      {orders.map((o) => (
        <div className="col-12 col-md-6 col-xl-4" key={o.order_id}>
          <article className="pos-surface p-3 h-100">
            <div className="d-flex justify-content-between gap-2">
              <div>
                <div className="fw-bold">{o.tables.length ? o.tables.join(", ") : ORDER_TYPE[o.order_type]}{o.order_no ? ` · #${o.order_no}` : ""}</div>
                <div className="text-secondary" style={{ fontSize: "0.78rem" }}>{ORDER_TYPE[o.order_type]}{o.captain ? ` · ${o.captain}` : ""}</div>
              </div>
              {o.complete ? <StatusChip tone="success">All ready</StatusChip> : <StatusChip tone="warning">{o.cooking.length} still cooking</StatusChip>}
            </div>
            {o.ready.length > 0 && (<>
              <div className="fw-semibold mt-3 mb-1" style={{ fontSize: "0.82rem" }}>Ready{o.waiting_minutes > 0 ? ` · waiting ${minutesText(o.waiting_minutes)}` : ""}</div>
              <ul className="list-unstyled mb-0" style={{ fontSize: "0.9rem" }}>{o.ready.map((i) => <li key={i.id}><b>{i.quantity}×</b> {i.name}{i.variant ? ` (${i.variant})` : ""}</li>)}</ul>
            </>)}
            {o.cooking.length > 0 && (<>
              <div className="fw-semibold mt-3 mb-1" style={{ fontSize: "0.82rem" }}>Still cooking · about {minutesText(o.eta_minutes)} more</div>
              <ul className="list-unstyled mb-0 text-secondary" style={{ fontSize: "0.88rem" }}>{o.cooking.map((i) => <li key={i.id}><b>{i.quantity}×</b> {i.name}</li>)}</ul>
            </>)}
            {canOperate && o.ready.length > 0 && <Button className="mt-3" size="sm" variant="success" leftIcon={<FaCheck />} loading={busy === o.order_id} onClick={() => void handOver(o)}>Hand over {o.complete ? "everything" : "what is ready"}</Button>}
          </article>
        </div>
      ))}
    </div>
  );
}
