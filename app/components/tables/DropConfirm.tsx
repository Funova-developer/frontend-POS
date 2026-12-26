"use client";

import { orderToolsApi } from "../../lib/api/orderToolsApi";
import { formatRupees } from "../../lib/money";
import { DropPlan, groupGuests, groupItems, groupTotal } from "../../lib/tableText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import Modal from "../ui/Modal";

/** Asks once before a picked-up table is merged into another or moved to a free table. */
export default function DropConfirm({ plan, onClose, onDone }: { plan: Exclude<DropPlan, { kind: "none" }>; onClose: () => void; onDone: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const merge = plan.kind === "merge";
  const from = plan.from;
  const go = async () => {
    const ok = await run(() => (plan.kind === "merge"
      ? orderToolsApi.merge(plan.into.orderId as string, from.orderId as string)
      : orderToolsApi.transferTable(from.orderId as string, plan.to.id, from.tables[0].id)),
      { success: merge ? "The bills are merged." : `Moved to ${plan.kind === "move" ? plan.to.name : ""}.`, successTitle: "Done" });
    if (ok) { await onDone(); onClose(); }
  };
  const items = groupItems(from) + (plan.kind === "merge" ? groupItems(plan.into) : 0);
  const guests = groupGuests(from) + (plan.kind === "merge" ? groupGuests(plan.into) : 0);
  const total = groupTotal(from) + (plan.kind === "merge" ? groupTotal(plan.into) : 0);
  const title = plan.kind === "merge" ? `Merge ${from.name} into ${plan.into.name}?` : `Move ${from.name} to ${plan.to.name}?`;
  return (
    <Modal open onClose={onClose} title={title} size="sm" dismissible={!busy}
      description={plan.kind === "merge" ? `Both orders become one bill on ${plan.into.name}. ${from.name} becomes free.` : `The running order shows on ${plan.to.name} and ${from.name} is free. The kitchen is not told again.`}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void go()} loading={busy}>{merge ? "Merge into one bill" : "Move order"}</Button></>}>
      <div className="d-flex flex-column gap-2">
        <div className="tb-facts">
          <div><span>Items</span><b>{items}</b></div>
          <div><span>Guests</span><b>{guests || "-"}</b></div>
          <div><span>{merge ? "Tables" : "New table"}</span><b>{plan.kind === "merge" ? `${from.name} + ${plan.into.name}` : plan.to.name}</b></div>
          <div><span>{merge ? "One bill" : "Bill so far"}</span><b>{formatRupees(total)}</b></div>
        </div>
        {merge && <div className="small" style={{ color: "var(--fv-amber)", fontWeight: 600 }}>A merged bill cannot be split back.</div>}
      </div>
    </Modal>
  );
}
