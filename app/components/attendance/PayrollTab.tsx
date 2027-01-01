"use client";

import { useCallback, useEffect, useState } from "react";
import { FaCheckCircle, FaFileCsv, FaFileExcel, FaPrint, FaReceipt } from "react-icons/fa";
import type { AttendanceApi, PayLine, PayPreview, Payslip, RunStatus } from "../../lib/api/attendanceApi";
import { addDays, addMonths, minutesText, monthLabel, PAY_TYPE_TEXT, PAY_WARNING_TEXT } from "../../lib/attendanceText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import Modal from "../ui/Modal";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { Kpi } from "./AttKit";
import { Advances, Adjustments, MonthNav, PayRates } from "./PayPeople";
import { errText, Note, PersonCell, saveBlob } from "./shared";

const PARTS = ["run", "rates", "advances", "extras"] as const;
type Part = (typeof PARTS)[number];
const PART_TEXT: Record<Part, string> = { run: "Monthly pay", rates: "Who gets how much", advances: "Advances", extras: "Bonus and deductions" };
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** Payroll, in the order an owner does it: say how each person is paid, then every month work the pay out, check it and mark it paid. */
export default function PayrollTab({ api, refreshKey, today, outletName, canManage, canPay, onChanged }: {
  api: AttendanceApi; refreshKey: number; today: string; outletName: string; canManage: boolean; canPay: boolean; onChanged: () => void;
}) {
  const [part, setPart] = useState<Part>("run");
  // Salary is usually paid for the month that just ended.
  const [month, setMonth] = useState(() => addMonths(today.slice(0, 7), -1));
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap gap-2" role="tablist" aria-label="Payroll">
        {PARTS.map((p) => <button key={p} type="button" role="tab" aria-selected={part === p} className={`pos-pill ${part === p ? "active" : ""}`} onClick={() => setPart(p)}>{PART_TEXT[p]}</button>)}
      </div>
      {part === "run" && <RunPanel api={api} refreshKey={refreshKey} today={today} outletName={outletName} month={month} onMonth={setMonth} canManage={canManage} canPay={canPay} onRates={() => setPart("rates")} onChanged={onChanged} />}
      {part === "rates" && <PayRates api={api} refreshKey={refreshKey} canManage={canManage} onChanged={onChanged} />}
      {part === "advances" && <Advances api={api} refreshKey={refreshKey} canManage={canManage} onChanged={onChanged} />}
      {part === "extras" && <Adjustments api={api} refreshKey={refreshKey} canManage={canManage} month={month} onMonth={setMonth} today={today} onChanged={onChanged} />}
    </div>
  );
}

const STEPS: Array<{ key: RunStatus | "none"; title: string; help: string }> = [
  { key: "none", title: "Work it out", help: "From attendance and pay" },
  { key: "checked", title: "Check it", help: "Look at every line" },
  { key: "paid", title: "Mark as paid", help: "After you paid the staff" },
];
const stepOf = (s: RunStatus | null): number => (s === "paid" ? 3 : s === "checked" ? 2 : 1);

function RunPanel({ api, refreshKey, today, outletName, month, onMonth, canManage, canPay, onRates, onChanged }: {
  api: AttendanceApi; refreshKey: number; today: string; outletName: string; month: string; onMonth: (m: string) => void; canManage: boolean; canPay: boolean; onRates: () => void; onChanged: () => void;
}) {
  const [data, setData] = useState<PayPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [slip, setSlip] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const { busy, run } = useAction();
  const load = useCallback(async () => { try { setData(await api.payPreview(month)); setError(null); } catch (e) { setError(errText(e)); } }, [api, month]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  const lastDay = addDays(`${addMonths(month, 1)}-01`, -1);
  const over = today > lastDay;
  const status = data?.run_status ?? null;
  const step = stepOf(status);
  const noPay = data ? data.lines.filter((l) => l.warnings.includes("NO_PAY_SET")) : [];
  const after = () => { void load(); onChanged(); };

  if (error && !data) return <ErrorState message={error} onRetry={() => void load()} />;
  return (
    <div className="d-flex flex-column gap-3">
      <MonthNav month={month} max={today.slice(0, 7)} onChange={(m) => { setData(null); onMonth(m); }} />
      {!data ? <LoadingState label="Working out the pay..." /> : data.lines.length === 0 ? (
        <EmptyState title="Nobody to pay" description="Add staff in the Team tab, mark their attendance, and set how each person is paid." />
      ) : (
        <>
          <ol className="at-steps" aria-label="Steps">
            {STEPS.map((s, i) => <li key={s.title} className={step > i + 1 || (status === "paid" && i < 3) ? "done" : step === i + 1 ? "now" : ""}><span className="at-step-n">{step > i + 1 || status === "paid" ? <FaCheckCircle /> : i + 1}</span><span><strong>{s.title}</strong><small>{s.help}</small></span></li>)}
          </ol>
          <div className="row g-3">
            <div className="col-6 col-lg-3"><Kpi icon={<FaReceipt />} label="To pay" value={formatRupees(data.total_net_paise)} hint={`${data.people_count} ${data.people_count === 1 ? "person" : "people"}`} tone="good" /></div>
            <div className="col-6 col-lg-3"><Kpi icon={<FaReceipt />} label="Salary and wages" value={formatRupees(data.lines.reduce((x, l) => x + l.base_paise, 0))} hint="For days and hours that count" /></div>
            <div className="col-6 col-lg-3"><Kpi icon={<FaReceipt />} label="Overtime and bonus" value={formatRupees(data.lines.reduce((x, l) => x + l.overtime_paise + l.bonus_paise, 0))} hint="Added to the pay" tone="info" /></div>
            <div className="col-6 col-lg-3"><Kpi icon={<FaReceipt />} label="Taken back" value={formatRupees(data.lines.reduce((x, l) => x + l.deduction_paise + l.advance_recovery_paise, 0))} hint="Advances and deductions" tone="warn" /></div>
          </div>
          {noPay.length > 0 && <Note tone="warning">{noPay.length} {noPay.length === 1 ? "person has" : "people have"} no pay set ({noPay.slice(0, 3).map((l) => l.name).join(", ")}{noPay.length > 3 ? "..." : ""}). <button type="button" className="btn btn-link p-0 align-baseline" style={{ fontSize: "inherit" }} onClick={onRates}>Set their pay</button></Note>}
          {status === "paid" ? <Note tone="success">This month is paid. It is final and its attendance is locked.</Note> : !over ? <Note tone="info">{monthLabel(month)} is not over yet, so this is what the pay looks like today. It can be marked paid after {lastDay}.</Note> : null}
          <div className="at-list table-responsive">
            <table className="pos-table w-100 at-table">
              <thead><tr><th>Person</th><th className="text-end">Days counted</th><th className="text-end">Pay</th><th className="text-end">Overtime</th><th className="text-end">Bonus</th><th className="text-end">Less</th><th className="text-end">Net</th><th /></tr></thead>
              <tbody>{data.lines.map((l) => <Row key={l.employee_id} l={l} canSlip={!!data.run_id} onSlip={() => setSlip(l.employee_id)} />)}</tbody>
            </table>
          </div>
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div className="d-flex flex-wrap gap-2">
              {data.run_id && <><Button variant="secondary" leftIcon={<FaFileExcel />} disabled={busy} onClick={() => void run(() => api.runFile(data.run_id!, "xlsx"), { errorTitle: "Could not download" }).then((r) => { if (r) saveBlob(r.blob, r.filename || `payroll-${month}.xlsx`); })}>Excel</Button>
                <Button variant="secondary" leftIcon={<FaFileCsv />} disabled={busy} onClick={() => void run(() => api.runFile(data.run_id!, "csv"), { errorTitle: "Could not download" }).then((r) => { if (r) saveBlob(r.blob, r.filename || `payroll-${month}.csv`); })}>CSV</Button></>}
            </div>
            {canManage && status !== "paid" && (
              <div className="d-flex flex-wrap gap-2">
                <Button variant={status ? "secondary" : "primary"} loading={busy} onClick={() => void run(() => api.makeRun(month), { success: status ? "Worked out again" : "Payroll worked out", onSuccess: after })}>{status ? "Work out again" : "Work out the payroll"}</Button>
                {status === "draft" && <Button loading={busy} disabled={noPay.length > 0} onClick={() => void run(() => api.checkRun(data.run_id!), { success: "Checked", onSuccess: after })}>I have checked it</Button>}
                {status === "checked" && canPay && <Button loading={busy} disabled={!over} title={over ? undefined : `After ${lastDay}`} onClick={() => setSure(true)}>Mark as paid</Button>}
              </div>
            )}
          </div>
          {status === "checked" && !canPay && <Note>Only the owner can mark a payroll as paid.</Note>}
        </>
      )}
      <ConfirmDialog open={sure} title={`Mark ${monthLabel(month)} as paid?`} description={data ? `You paid ${formatRupees(data.total_net_paise)} to ${data.people_count} people. Advances will be taken back, and the attendance of this month will be locked. A paid month cannot be changed.` : ""} confirmLabel="Yes, it is paid" submitting={busy} hint="This is final."
        onCancel={() => setSure(false)} onConfirm={() => { if (!data?.run_id) return; void run(() => api.payRunPaid(data.run_id!), { success: "Marked as paid", onSuccess: () => { setSure(false); after(); } }).then((r) => { if (!r) setSure(false); }); }} />
      {slip && data?.run_id && <SlipDialog api={api} runId={data.run_id} employeeId={slip} outletName={outletName} onClose={() => setSlip(null)} />}
    </div>
  );
}

function Row({ l, canSlip, onSlip }: { l: PayLine; canSlip: boolean; onSlip: () => void }) {
  const less = l.deduction_paise + l.advance_recovery_paise;
  return (
    <tr>
      <td><PersonCell name={l.name} code={l.code} line={l.pay_type ? `${PAY_TYPE_TEXT[l.pay_type].title} · ${formatRupees(l.rate_paise)}` : undefined} />{l.warnings.map((w) => <div key={w} style={{ fontSize: "0.74rem", color: "var(--fv-amber)" }}>{PAY_WARNING_TEXT[w]}</div>)}</td>
      <td className="text-end at-num">{l.pay_type === "hourly" ? minutesText(l.worked_minutes - l.overtime_minutes) : `${l.payable_days} of ${l.days_in_month}`}</td>
      <td className="text-end at-num">{formatRupees(l.base_paise)}</td>
      <td className="text-end at-num">{l.overtime_paise ? formatRupees(l.overtime_paise) : "-"}</td>
      <td className="text-end at-num">{l.bonus_paise ? formatRupees(l.bonus_paise) : "-"}</td>
      <td className="text-end at-num" title={`Deductions ${formatRupees(l.deduction_paise)}, advance ${formatRupees(l.advance_recovery_paise)}`}>{less ? `-${formatRupees(less)}` : "-"}</td>
      <td className="text-end at-num fw-bold">{formatRupees(l.net_paise)}</td>
      <td className="text-end">{canSlip && <Button size="sm" variant="ghost" onClick={onSlip}>Payslip</Button>}</td>
    </tr>
  );
}

function SlipDialog({ api, runId, employeeId, outletName, onClose }: { api: AttendanceApi; runId: string; employeeId: string; outletName: string; onClose: () => void }) {
  const [s, setS] = useState<Payslip | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { let live = true; void api.payslip(runId, employeeId).then((r) => { if (live) setS(r); }).catch((e) => { if (live) setError(errText(e)); }); return () => { live = false; }; }, [api, runId, employeeId]);
  const lines = (l: PayLine): Array<[string, string, boolean?]> => [
    [l.pay_type === "hourly" ? "Pay for hours worked" : l.pay_type === "daily" ? `Wage for ${l.payable_days} days` : `Salary for ${l.payable_days} of ${l.days_in_month} days`, formatRupees(l.base_paise)],
    ...(l.overtime_paise ? [[`Overtime ${minutesText(l.overtime_minutes)}`, formatRupees(l.overtime_paise)] as [string, string]] : []),
    ...(l.bonus_paise ? [["Bonus", formatRupees(l.bonus_paise)] as [string, string]] : []),
    ...(l.deduction_paise ? [["Deductions", `-${formatRupees(l.deduction_paise)}`] as [string, string]] : []),
    ...(l.advance_recovery_paise ? [["Advance taken back", `-${formatRupees(l.advance_recovery_paise)}`] as [string, string]] : []),
    ["Net pay", formatRupees(l.net_paise), true],
  ];
  const print = () => {
    if (!s) return;
    const w = window.open("", "_blank"); if (!w) return;
    const rows = lines(s.line).map(([a, b, bold]) => `<tr${bold ? ' class="t"' : ""}><td>${esc(a)}</td><td style="text-align:right">${esc(b)}</td></tr>`).join("");
    w.document.write(`<!doctype html><title>Payslip ${esc(s.line.name)} ${esc(s.run.month)}</title><style>body{font:14px system-ui,sans-serif;margin:32px;color:#14201b;max-width:520px}h1{font-size:20px;margin:0}p{color:#5b6b63;margin:2px 0 16px}table{width:100%;border-collapse:collapse}td{padding:8px 0;border-bottom:1px solid #e3e8e5}.t td{font-weight:700;font-size:16px;border-bottom:2px solid #14201b}.n{margin-top:16px;color:#8a5a00}</style><h1>${esc(outletName)}</h1><p>Payslip for ${esc(monthLabel(s.run.month))}</p><p><strong>${esc(s.line.name)}</strong> (${esc(s.line.code)})${s.line.designation ? ` · ${esc(s.line.designation)}` : ""}</p><table>${rows}</table>${s.notes.map((n) => `<div class="n">${esc(n)}</div>`).join("")}`);
    w.document.close(); w.focus(); w.print();
  };
  return (
    <Modal open onClose={onClose} size="sm" title={s ? `Payslip of ${s.line.name}` : "Payslip"} description={s ? monthLabel(s.run.month) : undefined}
      footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button leftIcon={<FaPrint />} onClick={print} disabled={!s}>Print or PDF</Button></>}>
      {error ? <ErrorState message={error} /> : !s ? <LoadingState label="Opening the payslip..." /> : (
        <div className="d-flex flex-column gap-2">
          {lines(s.line).map(([a, b, bold]) => <div key={a} className="d-flex justify-content-between" style={{ fontWeight: bold ? 800 : 400, fontSize: bold ? "1.1rem" : "0.95rem", borderTop: bold ? "2px solid var(--border-color)" : undefined, paddingTop: bold ? 8 : 0 }}><span>{a}</span><span className="at-num">{b}</span></div>)}
          {s.notes.map((n) => <Note key={n} tone="warning">{n}</Note>)}
        </div>
      )}
    </Modal>
  );
}
