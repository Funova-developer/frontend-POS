"use client";

import { useState } from "react";
import type { AttendanceApi, BulkResult, SettableStatus } from "../../lib/api/attendanceApi";
import { longDay, reasonOk, SETTABLE_ORDER, STATUS_TEXT } from "../../lib/attendanceText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { Note, Swatch } from "./shared";

/** Mark many people for one day in one go (a holiday, a power cut, a machine that was down all day). */
export default function BulkDialog({ api, date, ids, names, onClose, onDone }: {
  api: AttendanceApi; date: string; ids: string[]; names: string[]; onClose: () => void; onDone: () => void;
}) {
  const { busy, run } = useAction();
  const [status, setStatus] = useState<SettableStatus>("present");
  const [note, setNote] = useState(""); const [reason, setReason] = useState(""); const [skip, setSkip] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BulkResult | null>(null);

  const go = async () => {
    if (!reasonOk(reason)) return setError("Write why you are marking them. It is kept in the history.");
    setError(null);
    const r = await run(() => api.bulk({ date, employee_ids: ids, status, note: note.trim() || undefined, reason: reason.trim(), skip_marked: skip }), { silent: true, onError: (m) => setError(m) });
    if (r) { setResult(r); onDone(); }
  };
  const failed = result?.results.filter((x) => x.result === "failed") ?? [];
  const nameOf = (id: string) => names[ids.indexOf(id)] ?? "A person";

  return (
    <Modal open onClose={onClose} size="md" title={result ? "Done" : `Mark ${ids.length} ${ids.length === 1 ? "person" : "people"}`} description={longDay(date)} dismissible={!busy} dirty={!result && reason.trim().length > 0}
      footer={result ? <Button onClick={onClose}>Close</Button> : <><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void go()} loading={busy}>Mark them as {STATUS_TEXT[status].title.toLowerCase()}</Button></>}>
      {result ? (
        <div className="d-flex flex-column gap-3">
          <div className="row g-2 text-center">
            {[["Marked", result.done], ["Left as they were", result.skipped], ["Could not do", result.failed]].map(([k, v]) => (
              <div key={String(k)} className="col-4"><div className="pos-surface-muted rounded-3 p-3"><div className="fw-bold" style={{ fontSize: "1.5rem" }}>{v}</div><div className="text-secondary" style={{ fontSize: "0.8rem" }}>{k}</div></div></div>
            ))}
          </div>
          {failed.length > 0 && (
            <Note tone="danger"><div className="fw-semibold mb-1">These could not be marked:</div><ul className="mb-0 ps-3">{failed.map((f) => <li key={f.employee_id}>{nameOf(f.employee_id)}: {f.reason ?? "not allowed"}</li>)}</ul></Note>
          )}
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          <div className="text-secondary" style={{ fontSize: "0.88rem" }}>{names.slice(0, 6).join(", ")}{names.length > 6 ? ` and ${names.length - 6} more` : ""}</div>
          <div className="d-flex flex-wrap gap-2" role="radiogroup" aria-label="Status">
            {SETTABLE_ORDER.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={status === s} className={`pos-pill d-inline-flex align-items-center gap-2 ${status === s ? "active" : ""}`} onClick={() => setStatus(s)}><Swatch status={s} size={20} />{STATUS_TEXT[s].title}</button>
            ))}
          </div>
          <label className="d-flex align-items-start gap-2" style={{ fontSize: "0.88rem" }}>
            <input type="checkbox" className="form-check-input mt-1" checked={skip} onChange={(e) => setSkip(e.target.checked)} />
            <span><strong>Do not change days a manager already marked.</strong><span className="d-block text-secondary">Recommended. Turn it off only if you want to overwrite them.</span></span>
          </label>
          <FormField label="Note" optional>{(p) => <input className="fv-input w-100" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} {...p} />}</FormField>
          <FormField label="Why?" required error={error} hint="For example: power cut, machine was down, festival.">{(p) => <input className="fv-input w-100" maxLength={300} value={reason} onChange={(e) => { setReason(e.target.value); setError(null); }} {...p} />}</FormField>
        </div>
      )}
    </Modal>
  );
}
