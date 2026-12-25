"use client";

import { useMemo, useState } from "react";
import type { CorrectionIn } from "../../lib/api/attendanceApi";
import { addDays, correctionProblems, STATUS_TEXT } from "../../lib/attendanceText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { Note } from "./shared";

const WANTED = ["present", "half_day", "on_duty"] as const;

/** "My day is wrong": a staff member says he came, and when. A manager checks it and says yes or no. */
export default function CorrectionDialog({ today, onClose, onSend }: { today: string; onClose: () => void; onSend: (v: CorrectionIn) => Promise<string | null> }) {
  const { busy, run } = useAction();
  const [date, setDate] = useState(addDays(today, -1));
  const [wanted, setWanted] = useState<(typeof WANTED)[number]>("present");
  const [inTime, setInTime] = useState(""); const [outTime, setOutTime] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const problems = useMemo(() => correctionProblems({ work_date: date, in_time: inTime, out_time: outTime, reason }, today), [date, inTime, outTime, reason, today]);

  const send = async () => {
    setShown(true);
    if (problems.length) return;
    setError(null);
    await run(async () => { const e = await onSend({ work_date: date, wanted_status: wanted, ...(inTime ? { in_time: inTime } : {}), ...(outTime ? { out_time: outTime } : {}), reason: reason.trim() }); if (e) setError(e); else onClose(); }, { silent: true, onError: setError });
  };

  return (
    <Modal open onClose={onClose} size="md" title="My day is wrong" description="Tell your manager what really happened. He will check and say yes or no." dismissible={!busy} dirty={reason.trim().length > 0}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void send()} loading={busy}>Send</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="Which day?" required hint="Up to 31 days back.">{(p) => <input type="date" className="fv-input w-100" value={date} max={today} onChange={(e) => { setDate(e.target.value); setError(null); }} {...p} />}</FormField>
        <div role="radiogroup" aria-label="What it should be" className="d-flex flex-wrap gap-2">
          {WANTED.map((w) => <button key={w} type="button" role="radio" aria-checked={wanted === w} className={`pos-pill ${wanted === w ? "active" : ""}`} onClick={() => setWanted(w)}>{STATUS_TEXT[w].title}</button>)}
        </div>
        <div className="row g-2">
          <div className="col-6"><FormField label="I came at" optional>{(p) => <input type="time" className="fv-input w-100" value={inTime} onChange={(e) => { setInTime(e.target.value); setError(null); }} {...p} />}</FormField></div>
          <div className="col-6"><FormField label="I left at" optional>{(p) => <input type="time" className="fv-input w-100" value={outTime} onChange={(e) => { setOutTime(e.target.value); setError(null); }} {...p} />}</FormField></div>
        </div>
        <FormField label="What happened?" required hint="For example: the counter machine was off, I forgot to punch out.">{(p) => <input className="fv-input w-100" maxLength={300} value={reason} onChange={(e) => { setReason(e.target.value); setError(null); }} {...p} />}</FormField>
        {shown && problems.length > 0 && <Note tone="danger"><ul className="mb-0 ps-3">{problems.map((p) => <li key={p}>{p}</li>)}</ul></Note>}
        {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.88rem" }}>{error}</div>}
      </div>
    </Modal>
  );
}
