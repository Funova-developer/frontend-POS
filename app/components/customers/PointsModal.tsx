"use client";

import { useState } from "react";
import { crmApi } from "../../lib/api/crmApi";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";

/** Give points to a guest, or take some back, with a reason that shows in their history. */
export default function PointsModal({ id, name, balance, onClose, onDone }: { id: string; name: string; balance: number; onClose: () => void; onDone: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const [mode, setMode] = useState<"give" | "take">("give");
  const [points, setPoints] = useState("");
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const n = /^\d+$/.test(points.trim()) ? Number(points) : 0;
  const pointsErr = n > 0 ? (mode === "take" && n > balance ? `${name} has only ${balance} points.` : null) : "Type how many points, like 50.";
  const noteErr = note.trim().length >= 3 ? null : "Write a reason (at least 3 letters). It shows in the history.";

  const save = async () => {
    setTouched(true);
    if (pointsErr || noteErr) return;
    const ok = await run(() => crmApi.adjustPoints(id, mode === "give" ? n : -n, note.trim()), { success: mode === "give" ? `${n} points given.` : `${n} points taken.`, successTitle: "Points updated" });
    if (ok) { await onDone(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={`Points for ${name}`} description={`Now ${balance} points.`} size="sm" dismissible={!busy} dirty={!!points || !!note}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Save</Button></>}>
      <div className="d-flex flex-column gap-3">
        <div className="cu-points-pills">
          <button type="button" className={`pos-pill ${mode === "give" ? "active" : ""}`} onClick={() => setMode("give")}>Give points</button>
          <button type="button" className={`pos-pill ${mode === "take" ? "active" : ""}`} onClick={() => setMode("take")}>Take points</button>
        </div>
        <FormField label="Points" required error={touched ? pointsErr : null}>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={points} onChange={(e) => setPoints(e.target.value)} placeholder="50" autoFocus />}</FormField>
        <FormField label="Reason" required error={touched ? noteErr : null} hint="For example: birthday gift, or fixing a wrong bill.">{(p) => <input className="fv-input" {...p} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />}</FormField>
      </div>
    </Modal>
  );
}
