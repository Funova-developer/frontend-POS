"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaCamera, FaFileImport, FaPlus } from "react-icons/fa";
import type { AttendanceApi, BatchResult, PunchPage, PunchRow, Staff } from "../../lib/api/attendanceApi";
import { dateTimeText, parseImport, reasonOk, SOURCE_TEXT, timeText } from "../../lib/attendanceText";
import { todayYmd } from "../../lib/cashText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import StatusChip from "../ui/StatusChip";
import { errText, Note } from "./shared";

/** Every punch the outlet received, however it came. A manager can add a missed one (with a reason) or dismiss a wrong one. */
export default function PunchesTab({ api, refreshKey, canMark, canManage, hidden, onChanged }: { api: AttendanceApi; refreshKey: number; canMark: boolean; canManage: boolean; hidden: ReadonlySet<string>; onChanged: () => void }) {
  const { busy, run } = useAction();
  const [date, setDate] = useState(""); const [person, setPerson] = useState(""); const [lost, setLost] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PunchPage | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false); const [importing, setImporting] = useState(false);
  const [dismiss, setDismiss] = useState<PunchRow | null>(null); const [dismissError, setDismissError] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setData(await api.punches({ date: date || undefined, employee_id: person || undefined, unmatched: lost, page })); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, date, person, lost, page]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);
  useEffect(() => { void api.staff({ status: "all", limit: 200 }).then((r) => setStaff(r.data.filter((s) => !hidden.has(s.id)))).catch(() => setStaff([])); }, [api, refreshKey, hidden]);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);

  const changed = () => { onChanged(); void load(); };
  const ignore = async (reason?: string) => {
    if (!dismiss) return;
    const r = await run(() => api.ignorePunch(dismiss.id, reason ?? ""), { success: "Punch dismissed", silent: true, onError: setDismissError });
    if (r) { setDismiss(null); changed(); }
  };
  const showPhoto = async (p: PunchRow) => { const r = await run(() => api.selfie(p.id), { errorTitle: "Could not open the photo" }); if (r) setPhoto(URL.createObjectURL(r.blob)); };

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-end gap-2">
        <label className="d-flex flex-column text-secondary" style={{ fontSize: "0.75rem" }}>Day<input type="date" className="fv-input" value={date} max={todayYmd()} onChange={(e) => { setDate(e.target.value); setPage(1); }} /></label>
        <div style={{ width: 230 }}><Select value={person} onValueChange={(v) => { setPerson(v); setPage(1); }} aria-label="Person" options={[{ value: "", label: "Everyone" }, ...staff.map((s) => ({ value: s.id, label: s.name, description: s.code }))]} /></div>
        <button type="button" aria-pressed={lost} className={`pos-pill ${lost ? "active" : ""}`} onClick={() => { setLost(!lost); setPage(1); }}>Only punches nobody owns</button>
        {(date || person || lost) && <Button variant="ghost" size="sm" onClick={() => { setDate(""); setPerson(""); setLost(false); setPage(1); }}>Clear</Button>}
        <div className="ms-auto d-flex gap-2">
          {canManage && <Button variant="secondary" size="sm" leftIcon={<FaFileImport />} onClick={() => setImporting(true)}>Import a file</Button>}
          {canMark && <Button size="sm" leftIcon={<FaPlus />} onClick={() => setAdding(true)}>Add a missed punch</Button>}
        </div>
      </div>
      {lost && <Note tone="warning">These punches came from a machine, but no staff member has that machine number. Open the person in the Staff tab and write the machine number. Their punches are then matched by themselves.</Note>}

      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : !data ? <LoadingState label="Loading punches..." /> : data.data.length === 0 ? (
        <EmptyState title="No punches" description={date || person || lost ? "Nothing matches these filters." : "Punches appear here as staff punch in and out."} />
      ) : (
        <div className="table-responsive">
          <table className="pos-table w-100">
            <thead><tr><th>When</th><th>Person</th><th>In / out</th><th>How</th><th /></tr></thead>
            <tbody>
              {data.data.filter((p) => !p.employee_id || !hidden.has(p.employee_id)).map((p) => (
                <tr key={p.id} style={{ opacity: p.ignored ? 0.6 : 1 }}>
                  <td className="text-nowrap" style={{ fontVariantNumeric: "tabular-nums", textDecoration: p.ignored ? "line-through" : undefined }}>{dateTimeText(p.at)}</td>
                  <td>{p.employee_name ? <>{p.employee_name} <span className="text-secondary" style={{ fontSize: "0.78rem" }}>{p.employee_code}</span></> : <StatusChip tone="warning" dot={false}>Machine number {p.device_user_id ?? "?"}</StatusChip>}</td>
                  <td>{p.direction ? <StatusChip tone={p.direction === "in" ? "success" : "neutral"} dot={false}>{p.direction === "in" ? "In" : "Out"}</StatusChip> : "-"}</td>
                  <td>
                    <div>{SOURCE_TEXT[p.source].title}{p.created_by_name ? ` · ${p.created_by_name}` : ""}</div>
                    {p.geo_ok === false && <div style={{ fontSize: "0.76rem", color: "var(--fv-amber)" }}>Away from the outlet</div>}
                    {p.note && <div className="text-secondary" style={{ fontSize: "0.76rem" }}>“{p.note}”</div>}
                    {p.ignored && <div className="text-secondary" style={{ fontSize: "0.76rem" }}>Dismissed{p.ignored_by_name ? ` by ${p.ignored_by_name}` : ""}: {p.ignored_reason}</div>}
                  </td>
                  <td className="text-end text-nowrap">
                    {p.has_selfie && <Button size="sm" variant="ghost" leftIcon={<FaCamera />} onClick={() => void showPhoto(p)} disabled={busy}>Photo</Button>}
                    {canMark && !p.ignored && <Button size="sm" variant="danger-soft" onClick={() => { setDismissError(null); setDismiss(p); }}>Dismiss</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && data.meta.pages > 1 && <PagedControls page={page} pages={data.meta.pages} total={data.meta.total} limit={50} onPageChange={setPage} />}

      {adding && <AddPunch api={api} staff={staff.filter((s) => s.status === "active")} onClose={() => setAdding(false)} onDone={() => { setAdding(false); changed(); }} />}
      {importing && <ImportPunches api={api} onClose={() => setImporting(false)} onDone={changed} />}
      <ConfirmDialog open={!!dismiss} title="Dismiss this punch?" description={dismiss ? `The punch at ${timeText(dismiss.at)} stops counting for the day. It stays in the list, crossed out, with your reason.` : ""} confirmLabel="Dismiss" danger requireReason
        reasonSuggestions={["Punched by mistake", "Someone punched for him", "Wrong person"]} submitting={busy} error={dismissError} onCancel={() => setDismiss(null)} onConfirm={(x) => void ignore(x.reason)} />
      <Modal open={!!photo} onClose={() => setPhoto(null)} title="Photo taken with the punch" size="md">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo && <img src={photo} alt="Photo taken when he punched" className="w-100 rounded-3" />}
      </Modal>
    </div>
  );
}

function AddPunch({ api, staff, onClose, onDone }: { api: AttendanceApi; staff: Staff[]; onClose: () => void; onDone: () => void }) {
  const { busy, run } = useAction();
  const now = new Date(); const pad = (n: number) => String(n).padStart(2, "0");
  const [who, setWho] = useState(""); const [at, setAt] = useState(`${todayYmd()}T${pad(now.getHours())}:${pad(now.getMinutes())}`);
  const [dir, setDir] = useState<"" | "in" | "out">(""); const [reason, setReason] = useState(""); const [error, setError] = useState<string | null>(null);
  const save = async () => {
    if (!who) return setError("Choose the person.");
    if (!at || Number.isNaN(new Date(at).getTime())) return setError("Choose the day and time.");
    if (new Date(at).getTime() > Date.now() + 5 * 60_000) return setError("That time has not come yet.");
    if (!reasonOk(reason)) return setError("Write why this punch is being added. It is kept in the history.");
    const r = await run(() => api.addPunch({ employee_id: who, at: new Date(at).toISOString(), ...(dir ? { direction: dir } : {}), reason: reason.trim() }), { silent: true, onError: setError,
      success: "Punch added" });
    if (r) onDone();
  };
  return (
    <Modal open onClose={onClose} size="md" title="Add a missed punch" description="For a person who forgot to punch or a machine that was down." dismissible={!busy} dirty={reason.trim().length > 0}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Add the punch</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="Person" required>{() => <Select value={who} onValueChange={(v) => { setWho(v); setError(null); }} aria-label="Person" placeholder="Choose" options={staff.map((s) => ({ value: s.id, label: s.name, description: s.code }))} />}</FormField>
        <div className="row g-3">
          <div className="col-7"><FormField label="Day and time" required>{(p) => <input type="datetime-local" className="fv-input w-100" value={at} max={`${todayYmd()}T23:59`} onChange={(e) => { setAt(e.target.value); setError(null); }} {...p} />}</FormField></div>
          <div className="col-5"><FormField label="In or out" optional>{() => <Select value={dir} onValueChange={(v) => setDir(v as "" | "in" | "out")} aria-label="In or out" options={[{ value: "", label: "Work it out" }, { value: "in", label: "In" }, { value: "out", label: "Out" }]} />}</FormField></div>
        </div>
        <FormField label="Why?" required error={error} hint="For example: forgot to punch out, the machine was down.">{(p) => <input className="fv-input w-100" maxLength={300} value={reason} onChange={(e) => { setReason(e.target.value); setError(null); }} {...p} />}</FormField>
      </div>
    </Modal>
  );
}

function ImportPunches({ api, onClose, onDone }: { api: AttendanceApi; onClose: () => void; onDone: () => void }) {
  const { busy, run } = useAction();
  const [text, setText] = useState(""); const [res, setRes] = useState<BatchResult | null>(null); const [error, setError] = useState<string | null>(null);
  const parsed = useMemo(() => parseImport(text), [text]);
  const pick = async (f: File | undefined) => { if (!f) return; if (f.size > 2_000_000) return setError("The file is too big. Split it."); setText(await f.text()); setError(null); };
  const go = async () => {
    if (!parsed.rows.length) return setError("There is nothing to import yet.");
    const r = await run(() => api.importPunches(parsed.rows), { silent: true, onError: setError });
    if (r) { setRes(r); onDone(); }
  };
  const bad = res?.results.filter((x) => x.result === "rejected" || x.result === "unmatched") ?? [];
  return (
    <Modal open onClose={onClose} size="lg" title={res ? "Import finished" : "Import punches from a file"} description={res ? undefined : "For a machine that cannot send punches by itself."} dismissible={!busy}
      footer={res ? <Button onClick={onClose}>Close</Button> : <><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void go()} loading={busy} disabled={!parsed.rows.length}>Import {parsed.rows.length || ""} punch{parsed.rows.length === 1 ? "" : "es"}</Button></>}>
      {res ? (
        <div className="d-flex flex-column gap-3">
          <div className="row g-2 text-center">
            {[["Added", res.accepted], ["Already there", res.duplicate], ["Nobody owns", res.unmatched], ["Refused", res.rejected]].map(([k, v]) => <div key={String(k)} className="col-6 col-md-3"><div className="at-soft"><div className="fw-bold" style={{ fontSize: "1.5rem" }}>{v}</div><div className="text-secondary" style={{ fontSize: "0.8rem" }}>{k}</div></div></div>)}
          </div>
          {bad.length > 0 && <Note tone="warning"><div className="fw-semibold mb-1">Lines that were not added:</div><ul className="mb-0 ps-3">{bad.slice(0, 15).map((b) => <li key={b.index}>Line {b.index + 1}: {b.result === "unmatched" ? "no staff member has this code or machine number" : b.reason ?? "refused"}</li>)}</ul>{bad.length > 15 && <div>and {bad.length - 15} more</div>}</Note>}
          <div className="text-secondary" style={{ fontSize: "0.85rem" }}>Sending the same file again is safe. Punches that are already there are not added twice.</div>
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.85rem" }}>{error}</div>}
          <Note>One punch on each line: the staff code (EMP-0007) or the machine number, then the day and time, then optionally in or out.<br /><code>EMP-0007, 2026-12-25 09:02, in</code><br /><code>17, 2026-12-25 18:10</code></Note>
          <div><input type="file" accept=".csv,.txt,text/csv,text/plain" className="form-control" aria-label="Choose a file" onChange={(e) => void pick(e.target.files?.[0])} /></div>
          <FormField label="Or paste the lines here" optional>{(p) => <textarea className="fv-input w-100" rows={6} spellCheck={false} value={text} onChange={(e) => { setText(e.target.value); setError(null); }} style={{ fontFamily: "monospace", fontSize: "0.82rem" }} {...p} />}</FormField>
          {text.trim() && <div style={{ fontSize: "0.88rem" }}><strong>{parsed.rows.length}</strong> line{parsed.rows.length === 1 ? "" : "s"} understood{parsed.problems.length > 0 && <>, <span className="text-danger">{parsed.problems.length} with a problem</span></>}.
            {parsed.problems.slice(0, 5).map((p) => <div key={p} className="text-danger" style={{ fontSize: "0.8rem" }}>{p}</div>)}</div>}
        </div>
      )}
    </Modal>
  );
}
