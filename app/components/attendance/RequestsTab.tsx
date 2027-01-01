"use client";

import { useCallback, useEffect, useState } from "react";
import { FaCheck, FaInfoCircle, FaPlus, FaTimes, FaUndo } from "react-icons/fa";
import type { AttendanceApi, CorrectionRequest, LeaveKind, LeaveRequest, RequestPage, RequestStatus } from "../../lib/api/attendanceApi";
import { ApiError } from "../../lib/apiClient";
import { attendanceErrorText, dateTimeText, LEAVE_KIND_TEXT, LEAVE_KINDS, rangeText, reasonOk, REQUEST_STATUS_TEXT, STATUS_TEXT, shortDay, timeOk } from "../../lib/attendanceText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import StatusChip from "../ui/StatusChip";
import LeaveDialog from "./LeaveDialog";
import { errText, Note, PersonCell } from "./shared";

const FILTERS: { id: RequestStatus | "all"; label: string }[] = [{ id: "pending", label: "Waiting" }, { id: "approved", label: "Approved" }, { id: "rejected", label: "Refused" }, { id: "all", label: "All" }];
const PAGE = 20;
type Part = "leave" | "corrections";

/** Leave and correction requests: what staff asked for and what the manager answered. Waiting ones come first. */
export default function RequestsTab({ api, refreshKey, canMark, today, waiting, hidden, onChanged }: { api: AttendanceApi; refreshKey: number; canMark: boolean; today: string; hidden: ReadonlySet<string>; waiting: { leave: number; corrections: number }; onChanged: () => void }) {
  const { busy, run } = useAction();
  const [part, setPart] = useState<Part>(waiting.corrections > 0 && waiting.leave === 0 ? "corrections" : "leave");
  const [status, setStatus] = useState<RequestStatus | "all">("pending");
  const [page, setPage] = useState(1);
  const [leave, setLeave] = useState<RequestPage<LeaveRequest> | null>(null);
  const [corr, setCorr] = useState<RequestPage<CorrectionRequest> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<{ kind: "leave"; item: LeaveRequest; approve: boolean } | { kind: "correction"; item: CorrectionRequest; approve: boolean } | null>(null);
  const [back, setBack] = useState<{ kind: "leave"; item: LeaveRequest } | { kind: "correction"; item: CorrectionRequest } | null>(null);
  const [backError, setBackError] = useState<string | null>(null);
  const [filing, setFiling] = useState(false);
  const [people, setPeople] = useState<{ id: string; name: string; description?: string }[]>([]);

  const load = useCallback(async () => {
    try {
      if (part === "leave") setLeave(await api.leaveList({ status, page, limit: PAGE })); else setCorr(await api.correctionList({ status, page, limit: PAGE }));
      setError(null);
    } catch (e) { setError(errText(e)); }
  }, [api, part, status, page]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  const openFile = async () => {
    try { const r = await api.staff({ status: "active", limit: 200 }); setPeople(r.data.map((s) => ({ id: s.id, name: s.name, description: s.code }))); setFiling(true); } catch (e) { setError(errText(e)); }
  };
  const takeBack = async (reason: string) => {
    if (!back) return;
    setBackError(null);
    const ok = await run(async () => { if (back.kind === "leave") await api.cancelLeave(back.item.id, reason); else await api.cancelCorrection(back.item.id, reason); return true; }, { silent: true, onError: setBackError, success: "Taken back" });
    if (ok) { setBack(null); onChanged(); void load(); }
  };

  const data = part === "leave" ? leave : corr;
  const items = ((data?.data ?? []) as (LeaveRequest | CorrectionRequest)[]).filter((r) => !hidden.has(r.employee.id));

  return (
    <div className="d-flex flex-column gap-3">
      <div className="at-how" role="note">
        <FaInfoCircle aria-hidden="true" className="mt-1 flex-shrink-0" />
        <span><b>Who asks, who answers.</b> A staff member asks from <b>My day</b>, after signing in with his own login: either for leave, or to say one of his days is wrong. The owner and managers answer here with Approve or Refuse. Nobody has to give permission for each request. This tab shows only while Requests is switched on in Setup.</span>
      </div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="d-flex flex-wrap gap-2" role="tablist" aria-label="Kind of request">
          <button type="button" role="tab" aria-selected={part === "leave"} className={`pos-pill ${part === "leave" ? "active" : ""}`} onClick={() => { setPart("leave"); setPage(1); }}>Leave{waiting.leave > 0 && <strong className="ms-2">{waiting.leave}</strong>}</button>
          <button type="button" role="tab" aria-selected={part === "corrections"} className={`pos-pill ${part === "corrections" ? "active" : ""}`} onClick={() => { setPart("corrections"); setPage(1); }}>Day fixes{waiting.corrections > 0 && <strong className="ms-2">{waiting.corrections}</strong>}</button>
        </div>
        {canMark && part === "leave" && <Button leftIcon={<FaPlus />} variant="secondary" onClick={() => void openFile()}>Write down a leave</Button>}
      </div>
      {waiting.leave + waiting.corrections > 0 && status !== "pending" && <Note tone="warning">{waiting.leave + waiting.corrections} {waiting.leave + waiting.corrections === 1 ? "request is" : "requests are"} waiting for your answer. <button type="button" className="btn btn-link p-0 align-baseline" style={{ fontSize: "inherit" }} onClick={() => { setStatus("pending"); setPage(1); }}>Show them</button></Note>}
      <div className="d-flex flex-wrap gap-2" aria-label="Show">
        {FILTERS.map((f) => <button key={f.id} type="button" aria-pressed={status === f.id} className={`pos-pill ${status === f.id ? "active" : ""}`} onClick={() => { setStatus(f.id); setPage(1); }}>{f.label}</button>)}
      </div>

      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : !data ? <LoadingState label="Opening requests..." /> : items.length === 0 ? (
        <EmptyState title={status === "pending" ? "Nothing is waiting" : "Nothing here"} description={part === "leave" ? "When a staff member asks for leave from his own login, it comes here for your answer. You can also write a leave down yourself with the button above." : "When a staff member says his day is wrong, it comes here for your answer."} />
      ) : (
        <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
          {part === "leave" ? (items as LeaveRequest[]).map((r) => (
            <li key={r.id} className={`at-req ${r.status}`}>
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <PersonCell name={r.employee.name} code={r.employee.code} line={`Asked ${dateTimeText(r.requested_at)}${r.filed_by_manager ? ` · written down by ${r.requested_by_name ?? "a manager"}` : ""}`} />
                <StatusChip tone={REQUEST_STATUS_TEXT[r.status].tone}>{REQUEST_STATUS_TEXT[r.status].title}</StatusChip>
              </div>
              <div className="d-flex flex-wrap align-items-center gap-2"><strong>{LEAVE_KIND_TEXT[r.kind].title}</strong><span>{rangeText(r.from_date, r.to_date)}</span><span className="text-secondary">· {r.days} working day{r.days === 1 ? "" : "s"}</span></div>
              <div style={{ fontSize: "0.9rem" }}>{r.reason}</div>
              {r.status !== "pending" && <div className="text-secondary" style={{ fontSize: "0.82rem" }}>{REQUEST_STATUS_TEXT[r.status].title} by {r.decided_by_name ?? "a manager"}{r.decided_at ? ` on ${dateTimeText(r.decided_at)}` : ""}{r.decision_note ? `: ${r.decision_note}` : ""}</div>}
              {canMark && (r.status === "pending" || r.status === "approved") && (
                <div className="d-flex flex-wrap gap-2">
                  {r.status === "pending" && <><Button size="sm" variant="success" leftIcon={<FaCheck />} onClick={() => setReply({ kind: "leave", item: r, approve: true })}>Approve</Button><Button size="sm" variant="danger-soft" leftIcon={<FaTimes />} onClick={() => setReply({ kind: "leave", item: r, approve: false })}>Refuse</Button></>}
                  <Button size="sm" variant="ghost" leftIcon={<FaUndo />} onClick={() => { setBackError(null); setBack({ kind: "leave", item: r }); }}>Take back</Button>
                </div>
              )}
            </li>
          )) : (items as CorrectionRequest[]).map((r) => (
            <li key={r.id} className={`at-req ${r.status}`}>
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <PersonCell name={r.employee.name} code={r.employee.code} line={`Asked ${dateTimeText(r.requested_at)}`} />
                <StatusChip tone={REQUEST_STATUS_TEXT[r.status].tone}>{REQUEST_STATUS_TEXT[r.status].title}</StatusChip>
              </div>
              <div className="d-flex flex-wrap align-items-center gap-2"><strong>{shortDay(r.work_date)}</strong><span>should be <strong>{STATUS_TEXT[r.wanted_status].title}</strong></span>{(r.in_time || r.out_time) && <span className="text-secondary">· {r.in_time ?? "?"} to {r.out_time ?? "?"}</span>}</div>
              <div style={{ fontSize: "0.9rem" }}>{r.reason}</div>
              {r.status !== "pending" && <div className="text-secondary" style={{ fontSize: "0.82rem" }}>{REQUEST_STATUS_TEXT[r.status].title} by {r.decided_by_name ?? "a manager"}{r.decided_at ? ` on ${dateTimeText(r.decided_at)}` : ""}{r.decision_note ? `: ${r.decision_note}` : ""}</div>}
              {canMark && r.status === "pending" && (
                <div className="d-flex flex-wrap gap-2">
                  <Button size="sm" variant="success" leftIcon={<FaCheck />} onClick={() => setReply({ kind: "correction", item: r, approve: true })}>Approve</Button>
                  <Button size="sm" variant="danger-soft" leftIcon={<FaTimes />} onClick={() => setReply({ kind: "correction", item: r, approve: false })}>Refuse</Button>
                  <Button size="sm" variant="ghost" leftIcon={<FaUndo />} onClick={() => { setBackError(null); setBack({ kind: "correction", item: r }); }}>Take back</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {data && data.meta.pages > 1 && <PagedControls page={page} pages={data.meta.pages} total={data.meta.total} limit={PAGE} onPageChange={setPage} />}

      {reply && <ReplyDialog key={reply.item.id} api={api} reply={reply} onClose={() => setReply(null)} onDone={() => { setReply(null); onChanged(); void load(); }} />}
      {filing && <LeaveDialog today={today} people={people} onClose={() => setFiling(false)} onSend={async (v) => {
        try { await api.fileLeave({ kind: v.kind, from_date: v.from_date, to_date: v.to_date, reason: v.reason, employee_id: v.employee_id!, approve_now: v.approve_now ?? true }); onChanged(); void load(); return null; } catch (e) { return errText(e); }
      }} />}
      <ConfirmDialog open={!!back} title={back?.kind === "leave" ? "Take this leave back?" : "Take this request back?"} description={back ? (back.kind === "leave" ? `${back.item.employee.name}: ${rangeText(back.item.from_date, back.item.to_date)}. ${back.item.status === "approved" ? "The days go back to what the punches say." : "He will see that it was taken back."}` : `${back.item.employee.name}: ${shortDay(back.item.work_date)}.`) : ""}
        confirmLabel="Take back" danger requireReason reasonSuggestions={["Asked by mistake", "Plans changed", "Asked twice"]} submitting={busy} error={backError} onCancel={() => setBack(null)} onConfirm={(x) => void takeBack(x.reason ?? "")} />
    </div>
  );
}

type Reply = { kind: "leave"; item: LeaveRequest; approve: boolean } | { kind: "correction"; item: CorrectionRequest; approve: boolean };

/** Yes or no to one request. A leave that does not fit the yearly allowance says so, and can be approved as unpaid leave or allowed anyway. */
function ReplyDialog({ api, reply, onClose, onDone }: { api: AttendanceApi; reply: Reply; onClose: () => void; onDone: () => void }) {
  const { busy, run } = useAction();
  const approve = reply.approve;
  const [note, setNote] = useState("");
  const [kind, setKind] = useState<LeaveKind>(reply.kind === "leave" ? reply.item.kind : "leave_unpaid");
  const [over, setOver] = useState(false); const [balanceError, setBalanceError] = useState(false);
  const [status, setStatus] = useState<"present" | "half_day" | "on_duty">(reply.kind === "correction" ? reply.item.wanted_status : "present");
  const [inTime, setInTime] = useState(reply.kind === "correction" ? reply.item.in_time ?? "" : ""); const [outTime, setOutTime] = useState(reply.kind === "correction" ? reply.item.out_time ?? "" : "");
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    if (!approve && !reasonOk(note)) return setError("Write why you are refusing. The person will see it.");
    if (reply.kind === "correction" && approve && ((inTime && !timeOk(inTime)) || (outTime && !timeOk(outTime)) || (outTime && !inTime))) return setError("Check the times. If you give the time he left, give the time he came too.");
    setError(null);
    const r = await run(async () => {
      if (reply.kind === "leave") await api.decideLeave(reply.item.id, { decision: approve ? "approve" : "reject", note: note.trim() || undefined, ...(approve ? { kind, allow_over: over || undefined } : {}) });
      else await api.decideCorrection(reply.item.id, { decision: approve ? "approve" : "reject", note: note.trim() || undefined, ...(approve ? { status, ...(inTime ? { in_time: inTime } : {}), ...(outTime ? { out_time: outTime } : {}) } : {}) });
      return true;
    }, { silent: true, onError: (m, e) => { if (e instanceof ApiError && e.code === "LEAVE_BALANCE") setBalanceError(true); setError(e instanceof ApiError ? attendanceErrorText(e.code, e.message, e.details) : m); } });
    if (r) onDone();
  };
  const person = reply.item.employee;

  return (
    <Modal open onClose={onClose} size="md" title={`${approve ? "Approve" : "Refuse"}: ${person.name}`} description={reply.kind === "leave" ? `${LEAVE_KIND_TEXT[reply.item.kind].title}, ${rangeText(reply.item.from_date, reply.item.to_date)}` : `Day ${shortDay(reply.item.work_date)}`} dismissible={!busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button variant={approve ? "success" : "danger"} loading={busy} onClick={() => void go()}>{approve ? "Approve" : "Refuse"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        <div className="pos-surface-muted rounded-3 p-3" style={{ fontSize: "0.9rem" }}>{reply.item.reason}</div>
        {approve && reply.kind === "leave" && (
          <>
            <div className="text-secondary" style={{ fontSize: "0.85rem" }}>You can approve it as another kind of leave, for example unpaid leave when no paid leave is left.</div>
            <div role="radiogroup" aria-label="Approve as" className="d-flex flex-wrap gap-2">{LEAVE_KINDS.map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} className={`pos-pill ${kind === k ? "active" : ""}`} onClick={() => { setKind(k); setError(null); setBalanceError(false); setOver(false); }}>{LEAVE_KIND_TEXT[k].title}</button>)}</div>
            {balanceError && (
              <label className="d-flex align-items-start gap-2" style={{ fontSize: "0.88rem" }}>
                <input type="checkbox" className="form-check-input mt-1" checked={over} onChange={(e) => setOver(e.target.checked)} />
                <span><strong>Allow more days than are left.</strong><span className="d-block text-secondary">The extra days still count against this kind of leave.</span></span>
              </label>
            )}
          </>
        )}
        {approve && reply.kind === "correction" && (
          <>
            <div role="radiogroup" aria-label="Mark him as" className="d-flex flex-wrap gap-2">{(["present", "half_day", "on_duty"] as const).map((s) => <button key={s} type="button" role="radio" aria-checked={status === s} className={`pos-pill ${status === s ? "active" : ""}`} onClick={() => setStatus(s)}>{STATUS_TEXT[s].title}</button>)}</div>
            <div className="row g-2">
              <div className="col-6"><FormField label="Came at" optional>{(p) => <input type="time" className="fv-input w-100" value={inTime} onChange={(e) => { setInTime(e.target.value); setError(null); }} {...p} />}</FormField></div>
              <div className="col-6"><FormField label="Left at" optional>{(p) => <input type="time" className="fv-input w-100" value={outTime} onChange={(e) => { setOutTime(e.target.value); setError(null); }} {...p} />}</FormField></div>
            </div>
            <Note>The day is marked by hand with these times. It is kept in the history with the reason he gave.</Note>
          </>
        )}
        <FormField label={approve ? "Note for him" : "Why are you refusing?"} required={!approve} optional={approve} hint={approve ? undefined : "He will see this."}>{(p) => <input className="fv-input w-100" maxLength={300} value={note} onChange={(e) => { setNote(e.target.value); setError(null); }} {...p} />}</FormField>
        {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.88rem" }}>{error}</div>}
      </div>
    </Modal>
  );
}
