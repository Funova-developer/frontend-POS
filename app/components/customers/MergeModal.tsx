"use client";

import { useEffect, useState } from "react";
import { type CustomerRow, customerBookApi } from "../../lib/api/customerBookApi";
import { displayName } from "../../lib/customerText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import { CuAvatar } from "./Bits";

/** Join a duplicate into this guest: its bills, points and account move here, and the duplicate disappears. */
export default function MergeModal({ id, name, onClose, onDone }: { id: string; name: string; onClose: () => void; onDone: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<CustomerRow[]>([]);
  const [from, setFrom] = useState<CustomerRow | null>(null);
  useEffect(() => {
    const t = setTimeout(() => { void customerBookApi.list({ search: q.trim() || undefined, limit: 8 }).then((r) => setRows(r.data.filter((c) => c.id !== id))).catch(() => setRows([])); }, 300);
    return () => clearTimeout(t);
  }, [q, id]);
  const go = async () => {
    if (!from) return;
    const ok = await run(() => customerBookApi.merge(id, from.id), { success: `${displayName(from)} was joined into ${name}.`, successTitle: "Merged" });
    if (ok) { await onDone(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} size="md" title="Join a duplicate" description={`Pick the duplicate. Its bills, points and account move to ${name}, and the duplicate disappears.`} dismissible={!busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button variant="danger" onClick={() => void go()} loading={busy} disabled={!from}>Join into {name}</Button></>}>
      <div className="d-flex flex-column gap-3">
        <input className="fv-input" placeholder="Search the duplicate by name or phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the duplicate" autoFocus />
        <div className="d-flex flex-column gap-2">
          {rows.length === 0 && <div className="cu-muted">Nobody found.</div>}
          {rows.map((r) => (
            <button key={r.id} type="button" className={`cu-pick-card ${from?.id === r.id ? "active" : ""}`} onClick={() => setFrom(r)}>
              <div className="d-flex align-items-center gap-3"><CuAvatar name={displayName(r)} seed={r.id} size={38} /><div><div className="cu-name">{displayName(r)}</div><div className="cu-sub">{r.phone ?? "No phone"} · {r.visits} {r.visits === 1 ? "visit" : "visits"}</div></div></div>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
