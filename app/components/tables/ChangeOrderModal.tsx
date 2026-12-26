"use client";

import { useMemo, useState } from "react";
import { DiningTable } from "../../lib/api/diningApi";
import { orderToolsApi } from "../../lib/api/orderToolsApi";
import { formatRupees } from "../../lib/money";
import { TableGroup, groupGuests, groupItems, groupTotal, seatText, tableGroups } from "../../lib/tableText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import Modal from "../ui/Modal";

export type ChangeTab = "move" | "join" | "off" | "merge";

/** Move, join, take off or merge: the four things done to a running order from the Tables page. They are the same calls the counter uses. */
export default function ChangeOrderModal({ group, allTables, initialTab, onClose, onDone }: { group: TableGroup; allTables: DiningTable[]; initialTab: ChangeTab; onClose: () => void; onDone: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const [tab, setTab] = useState<ChangeTab>(initialTab);
  const [sel, setSel] = useState("");
  const [fromId, setFromId] = useState(group.joined ? "" : group.tables[0].id);
  const orderId = group.orderId as string;

  const free = useMemo(() => allTables.filter((t) => t.status === "free" && t.is_active && !t.is_blocked), [allTables]);
  const running = useMemo(() => tableGroups(allTables).filter((g) => g.orderId && g.orderId !== orderId && g.status === "occupied"), [allTables, orderId]);
  const tabs: { id: ChangeTab; label: string; show: boolean }[] = [
    { id: "move", label: "Move to a free table", show: true },
    { id: "join", label: "Join a free table", show: true },
    { id: "off", label: "Take a table off", show: group.joined },
    { id: "merge", label: "Merge with a running order", show: group.status === "occupied" },
  ];
  const pick = (t: ChangeTab) => { setTab(t); setSel(""); };
  const fromName = group.tables.find((t) => t.id === fromId)?.name ?? "";
  const target = tab === "merge" ? running.find((g) => g.key === sel) : tab === "off" ? undefined : free.find((t) => t.id === sel);
  const targetName = tab === "off" ? group.tables.find((t) => t.id === sel)?.name : tab === "merge" ? (target as TableGroup | undefined)?.name : (target as DiningTable | undefined)?.name;

  const needFrom = tab === "move" && group.joined && !fromId;
  const ready = !!sel && !needFrom;
  const help: Record<ChangeTab, string> = {
    move: group.joined ? `${group.name} sit together. Choose which table moves, then where it goes.` : "Pick the table the guests move to. The old table is free at once.",
    join: "Pick a free table to add. The bill stays one bill and the seats add up.",
    off: "Pick the table to free. The order stays on the other tables.",
    merge: "Pick a running order. Its items, guests and tables come in and that order closes.",
  };
  const summary = (() => {
    if (!ready) return { title: "Pick one to see what changes", text: "Nothing changes until you confirm." };
    if (tab === "move") return { title: `Move ${fromName} to ${targetName}`, text: `Order ${group.tables[0].seating?.order_no ?? ""} sits on ${targetName}. ${fromName} is free again.` };
    if (tab === "join") { const t = target as DiningTable; return { title: `${group.name} + ${t.name} on one bill`, text: `Seats go from ${group.seats} to ${group.seats + t.seats}. Guests and items stay as they are.` }; }
    if (tab === "off") return { title: `Free ${targetName} and keep the order`, text: `The order stays on ${group.tables.filter((t) => t.id !== sel).map((t) => t.name).join(" + ")}.` };
    const g = target as TableGroup;
    return { title: `Merge ${g.name} into ${group.name}`, text: `One bill: ${groupItems(group) + groupItems(g)} items, ${groupGuests(group) + groupGuests(g)} guests, ${formatRupees(groupTotal(group) + groupTotal(g))}. ${g.name} becomes free.` };
  })();

  const confirm = async () => {
    if (!ready) return;
    const call = () => {
      if (tab === "move") return orderToolsApi.transferTable(orderId, sel, fromId);
      if (tab === "join") return orderToolsApi.addTable(orderId, sel);
      if (tab === "off") return orderToolsApi.removeTable(orderId, sel);
      return orderToolsApi.merge(orderId, (target as TableGroup).orderId as string);
    };
    const done = { move: `Moved to ${targetName}.`, join: `${targetName} joined.`, off: `${targetName} is free.`, merge: "The bills are merged." }[tab];
    const ok = await run(call, { success: done, successTitle: "Done" });
    if (ok) { await onDone(); onClose(); }
  };
  const cta = { move: "Move order", join: "Join table", off: "Take table off", merge: "Merge bills" }[tab];

  return (
    <Modal open onClose={onClose} title="Change this order" size="lg" dismissible={!busy}
      description={`${group.name}, order ${group.tables[0].seating?.order_no ?? "-"}, ${formatRupees(groupTotal(group))}`}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void confirm()} loading={busy} disabled={!ready}>{cta}</Button></>}>
      <div className="d-flex flex-column gap-3">
        <div className="d-flex flex-wrap gap-2" role="group" aria-label="What to do">
          {tabs.filter((t) => t.show).map((t) => <button type="button" key={t.id} className="tb-chip" aria-pressed={tab === t.id} onClick={() => pick(t.id)}>{t.label}</button>)}
        </div>
        <div className="small text-secondary">{help[tab]}</div>
        {tab === "move" && group.joined && (
          <div><div className="small fw-bold mb-1">Which table moves?</div>
            <div className="tb-chips">{group.tables.map((t) => <button type="button" key={t.id} className="tb-chip" aria-pressed={fromId === t.id} onClick={() => setFromId(t.id)}>{t.name}</button>)}</div></div>
        )}
        <div className="tb-opts">
          {tab === "off" && group.tables.map((t) => <button type="button" key={t.id} className="tb-opt" aria-pressed={sel === t.id} onClick={() => setSel(sel === t.id ? "" : t.id)}><b>{t.name}</b><span>{seatText(t.seats)}</span><span className="text-warning">Joined now</span></button>)}
          {(tab === "move" || tab === "join") && free.map((t) => <button type="button" key={t.id} className="tb-opt" aria-pressed={sel === t.id} onClick={() => setSel(sel === t.id ? "" : t.id)}><b>{t.name}</b><span>{seatText(t.seats)}{t.floor_name ? `, ${t.floor_name}` : ""}</span><span style={{ color: "var(--brand-ink, #0f5e38)" }}>Free</span></button>)}
          {tab === "merge" && running.map((g) => <button type="button" key={g.key} className="tb-opt" aria-pressed={sel === g.key} onClick={() => setSel(sel === g.key ? "" : g.key)}><b>{g.name}</b><span>{seatText(g.seats)}, {groupItems(g)} items</span><span>{formatRupees(groupTotal(g))}</span></button>)}
        </div>
        {((tab === "move" || tab === "join") && free.length === 0) && <div className="fv-notice">No free table right now.</div>}
        {tab === "merge" && running.length === 0 && <div className="fv-notice">There is no other running order to merge with. A table with a printed bill cannot be merged.</div>}
        <div className="tb-sum"><b>{summary.title}</b><span>{summary.text}</span></div>
        {tab === "merge" && <div className="small" style={{ color: "var(--fv-amber)", fontWeight: 600 }}>A merged bill cannot be split back. The other order closes.</div>}
      </div>
    </Modal>
  );
}
