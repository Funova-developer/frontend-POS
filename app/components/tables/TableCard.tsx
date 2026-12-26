"use client";

import { FaQrcode } from "react-icons/fa";
import type { DiningTable } from "../../lib/api/diningApi";
import { formatRupees } from "../../lib/money";
import { TableGroup, groupAttention, groupGuests, groupItems, groupTotal, minutesSince, seatText } from "../../lib/tableText";
import Button from "../ui/Button";
import SeatDrawing from "./SeatDrawing";

const LABEL: Record<string, string> = { free: "Free", occupied: "In use", billed: "Bill printed", blocked: "Blocked", inactive: "Switched off" };

export interface TableCardProps {
  group: TableGroup;
  now: number;
  canManage: boolean;
  canQr: boolean;
  canTransfer: boolean;
  /** Key of the group that is picked up, if any. */
  pickedKey: string | null;
  busy: boolean;
  onOpen: (g: TableGroup) => void;
  onPick: (g: TableGroup) => void;
  onDropOn: (g: TableGroup) => void;
  onEdit: (t: DiningTable) => void;
  onBlock: (t: DiningTable) => void;
  onUnblock: (t: DiningTable) => void;
  onQr: (t: DiningTable) => void;
}

export default function TableCard(p: TableCardProps) {
  const { group: g, now } = p;
  const first = g.tables[0];
  const s = first.seating;
  const running = g.status === "occupied" || g.status === "billed";
  const picking = p.pickedKey !== null;
  const isPicked = p.pickedKey === g.key;
  const warn = groupAttention(g, now);
  const open = minutesSince(s?.opened_at, now) ?? s?.minutes_open ?? 0;
  const canPick = p.canTransfer && running;
  const cls = ["tb-card", `tb-tone-${g.status}`, g.joined ? "joined" : "", g.status === "inactive" ? "off" : "", isPicked ? "dragging" : "", picking && !isPicked ? "target" : ""].filter(Boolean).join(" ");
  return (
    <article className={cls} draggable={canPick}
      onDragStart={canPick ? (e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", g.key); p.onPick(g); } : undefined}
      onDragOver={picking && !isPicked ? (e) => e.preventDefault() : undefined}
      onDrop={picking && !isPicked ? (e) => { e.preventDefault(); p.onDropOn(g); } : undefined}
      onClick={picking && !isPicked ? () => p.onDropOn(g) : undefined}>
      <div className="tb-card-head">
        <div>
          <div className="tb-name">{g.name}</div>
          <div className="tb-sub">{g.joined ? `Joined, one bill, ${seatText(g.seats)}` : `${seatText(g.seats)}, ${first.shape}`}</div>
        </div>
        <span className="tb-pill">{LABEL[g.status] ?? g.status}</span>
      </div>
      <SeatDrawing shape={first.shape} seats={g.seats} joined={g.joined} />
      {running && s && (
        <div className="tb-order">
          <div className="tb-order-top"><span>Order {s.order_no ?? "-"}, {groupItems(g)} {groupItems(g) === 1 ? "item" : "items"}</span><span>{formatRupees(groupTotal(g))}</span></div>
          <div className="tb-order-sub">{groupGuests(g) ? `${groupGuests(g)} guests, ` : ""}{open} min{s.captain_name ? `, captain ${s.captain_name}` : ""}</div>
        </div>
      )}
      {warn && <div className="tb-warn"><i />{warn}</div>}
      {first.is_blocked && first.blocked_reason && <div className="tb-note">{first.blocked_reason}</div>}
      {!picking && (
        <div className="tb-acts">
          {running && <Button size="sm" variant="soft" className="grow" onClick={() => p.onOpen(g)}>Manage</Button>}
          {canPick && <Button size="sm" variant="secondary" title="Pick this table up, then tap or drop it on another table" onClick={() => p.onPick(g)}>Pick up</Button>}
          {!g.joined && p.canQr && first.is_active && <Button size="sm" variant="secondary" aria-label={`QR code for ${first.name}`} leftIcon={<FaQrcode size={11} />} onClick={() => p.onQr(first)}>QR</Button>}
          {!g.joined && p.canManage && <Button size="sm" variant="secondary" onClick={() => p.onEdit(first)}>Edit</Button>}
          {!g.joined && p.canManage && (first.is_blocked
            ? <Button size="sm" variant="secondary" loading={p.busy} className="ms-auto" onClick={() => p.onUnblock(first)}>Unblock</Button>
            : first.is_active && g.status === "free" && <Button size="sm" variant="danger-soft" className="ms-auto" onClick={() => p.onBlock(first)}>Block</Button>)}
        </div>
      )}
    </article>
  );
}
