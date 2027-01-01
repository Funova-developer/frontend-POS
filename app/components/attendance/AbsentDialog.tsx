"use client";

import { useState } from "react";
import type { AttendanceApi } from "../../lib/api/attendanceApi";
import { reasonOk } from "../../lib/attendanceText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import { PersonCell } from "./shared";

const CHIPS = ["Sick", "Personal work", "Did not inform", "Family function"];

/** Absent is the one tap that asks "why": pick a reason chip or write one. Present and Half day need no question. */
type Target = "present" | "half_day" | "absent";
const TITLE: Record<Target, string> = { present: "Mark present", half_day: "Mark half day", absent: "Mark absent" };
const CHIPS_FOR: Record<Target, string[]> = {
  present: ["Punch was missed", "Marked wrongly before", "Came after all", "Machine was down"],
  half_day: ["Came late", "Left early", "Not well", "Personal work"],
  absent: CHIPS,
};
/** Every change that is not the first mark of a day asks why, and the answer is kept in the history of the day. */
export default function AbsentDialog({ api, person, date, status = "absent", was, onClose, onDone }: {
  api: AttendanceApi; person: { employee_id: string; name: string; code: string }; date: string; status?: Target; was?: string; onClose: () => void; onDone: () => void;
}) {
  const { busy, run } = useAction();
  const [chip, setChip] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const reason = [chip, text.trim()].filter(Boolean).join(": ");
  const save = async () => {
    if (!reasonOk(reason)) return setError("Pick a reason or write a few letters.");
    setError(null);
    const r = await run(() => api.mark(person.employee_id, date, { status, reason }), { success: TITLE[status].replace("Mark ", "Marked "), silent: true, onError: setError });
    if (r) { onDone(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} size="sm" title={TITLE[status]} description={was ? `Now: ${was}. The change and the reason are kept in the history of the day.` : "The reason is kept in the history of the day."} dismissible={!busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button variant={status === "absent" ? "danger" : "primary"} onClick={() => void save()} loading={busy}>{TITLE[status]}</Button></>}>
      <div className="d-flex flex-column gap-3">
        <PersonCell name={person.name} code={person.code} />
        <div className="d-flex flex-wrap gap-2" role="group" aria-label="Reason">
          {CHIPS_FOR[status].map((c) => <button key={c} type="button" aria-pressed={chip === c} className={`pos-pill ${chip === c ? "active" : ""}`} onClick={() => setChip(chip === c ? null : c)}>{c}</button>)}
        </div>
        <input className="fv-input w-100" placeholder="Anything to add (optional)" aria-label="Note" value={text} onChange={(e) => setText(e.target.value)} maxLength={200} />
        {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.88rem" }}>{error}</div>}
      </div>
    </Modal>
  );
}
