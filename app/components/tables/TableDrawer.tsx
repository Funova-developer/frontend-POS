"use client";

import { FaArrowsAltH, FaLayerGroup, FaMinusCircle, FaPlusCircle, FaQrcode } from "react-icons/fa";
import { DiningTable } from "../../lib/api/diningApi";
import { formatRupees } from "../../lib/money";
import { TableGroup, groupAttention, groupItems, groupTaken, groupTotal, minutesSince, seatText } from "../../lib/tableText";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import SeatDrawing from "./SeatDrawing";
import type { ChangeTab } from "./ChangeOrderModal";

/** One running table (or joined tables): the numbers of its order and what can be done with it. */
export default function TableDrawer({ group, now, canTransfer, canManage, canQr, onClose, onChange, onEdit, onQr }: {
  group: TableGroup; now: number; canTransfer: boolean; canManage: boolean; canQr: boolean;
  onClose: () => void; onChange: (tab: ChangeTab) => void; onEdit: (t: DiningTable) => void; onQr: (t: DiningTable) => void;
}) {
  const first = group.tables[0];
  const s = first.seating;
  const warn = groupAttention(group, now);
  const idle = minutesSince(s?.last_activity_at, now);
  const open = minutesSince(s?.opened_at, now) ?? s?.minutes_open ?? 0;
  const billed = group.status === "billed";
  const tiles: { tab: ChangeTab; icon: React.ReactNode; title: string; desc: string; show: boolean }[] = [
    { tab: "move", icon: <FaArrowsAltH />, title: "Move to another table", desc: group.joined ? "One of the tables of this party sits somewhere else." : "The guests changed seats. The old table is free at once.", show: !billed },
    { tab: "join", icon: <FaPlusCircle />, title: "Join another table", desc: "A big party sits at more than one table.", show: !billed },
    { tab: "off", icon: <FaMinusCircle />, title: "Take a table off", desc: "Free one table and keep the order on the others.", show: group.joined && !billed },
    { tab: "merge", icon: <FaLayerGroup />, title: "Merge with another order", desc: "Two parties sit together. Their bills become one.", show: !billed },
  ];
  return (
    <Modal open onClose={onClose} title={group.name} size="lg" description={`${first.floor_name}, order ${s?.order_no ?? "-"}`}
      footer={<Button onClick={onClose}>Done</Button>}>
      <div className="tb-drawer">
        <div className="d-flex flex-column gap-2">
          <div className={`tb-drawer-pic tb-tone-${group.status}`}>
            <SeatDrawing shape={first.shape} seats={group.seats} joined={group.joined} scale={1.15} occupied guests={groupTaken(group)} />
            <div className="fw-bold">{group.name}, {seatText(group.seats)}</div>
            <span className="tb-pill">{billed ? "Bill printed" : group.joined ? "Joined, one bill" : "In use"}</span>
          </div>
          <div className="tb-facts" style={{ gridTemplateColumns: "1fr" }}>
            <div><span>Captain</span><b>{s?.captain_name ?? "Not set"}</b></div>
            <div><span>Last activity</span><b>{idle === null ? "-" : idle < 1 ? "just now" : `${idle} min ago`}</b></div>
          </div>
        </div>
        <div className="d-flex flex-column gap-3">
          <div className="tb-kpis">
            <div className="tb-kpi"><span>Guests</span><b>{groupTaken(group) !== null ? `${groupTaken(group)} of ${group.seats}` : "Not entered"}</b></div>
            <div className="tb-kpi"><span>Items</span><b>{groupItems(group)}</b></div>
            <div className="tb-kpi"><span>Bill so far</span><b>{formatRupees(groupTotal(group))}</b></div>
            <div className="tb-kpi"><span>Open for</span><b>{open} min</b></div>
          </div>
          {warn && <div className="fv-notice fv-notice-warn" role="status">{warn}</div>}
          {canTransfer ? (
            billed ? <div className="fv-notice">The bill is printed. Take the payment, or re-open the bill at the counter to change tables.</div> : (
              <>
                <div className="fw-bold">What do you want to do with this order?</div>
                <div className="tb-tiles">
                  {tiles.filter((t) => t.show).map((t) => <button type="button" key={t.tab} className="tb-tile" onClick={() => onChange(t.tab)}><b>{t.title}</b><span>{t.desc}</span></button>)}
                </div>
              </>
            )
          ) : <div className="fv-notice">Your role can see this table but not move or merge it. That needs the Transfer permission.</div>}
          <div className="d-flex flex-wrap gap-2 align-items-center">
            {group.tables.map((t) => (
              <div key={t.id} className="d-flex gap-1 align-items-center">
                {canManage && <Button size="sm" variant="secondary" onClick={() => onEdit(t)}>Edit {group.joined ? t.name : "table"}</Button>}
                {canQr && <Button size="sm" variant="secondary" leftIcon={<FaQrcode size={11} />} aria-label={`QR code for ${t.name}`} onClick={() => onQr(t)}>QR{group.joined ? ` ${t.name}` : ""}</Button>}
              </div>
            ))}
            <span className="small text-secondary">A table with a running order cannot be blocked.</span>
          </div>
        </div>
      </div>
    </Modal>
  );
}
