"use client";

import { useCallback, useEffect, useState } from "react";
import { FaDownload, FaFileInvoice, FaReceipt, FaSearch } from "react-icons/fa";
import type { BillType, Category, Expense, ExpenseApi, PaidFrom, Summary } from "../../lib/api/expenseApi";
import { BILL_ORDER, BILL_TEXT, PAID_FROM_ORDER, PAID_FROM_TEXT, shortDay } from "../../lib/expenseText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import { Money, Stat } from "../cash/shared";
import Button from "../ui/Button";
import Select from "../ui/Select";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import { BillChip, errText, PeriodBar, saveBlob, StatusBadge, usePeriod } from "./shared";

const STATUS = [{ value: "posted", label: "Active" }, { value: "voided", label: "Cancelled" }, { value: "", label: "Active and cancelled" }];

/** Every expense of the outlet for a period, with what it came to, filters, and the files the accountant asks for. */
export default function ListTab({ api, refreshKey, categories, canCreate, onOpen, onNew }: {
  api: ExpenseApi; refreshKey: number; categories: Category[]; canCreate: boolean; onOpen: (id: string) => void; onNew: () => void;
}) {
  const { busy, run } = useAction();
  const per = usePeriod("month");
  const { range } = per;
  const [q, setQ] = useState(""); const [qNow, setQNow] = useState("");
  const [category, setCategory] = useState(""); const [bill, setBill] = useState(""); const [paid, setPaid] = useState(""); const [status, setStatus] = useState("posted");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Expense[] | null>(null);
  const [meta, setMeta] = useState({ pages: 1, total: 0, limit: 30, total_amount_paise: 0 });
  const [sum, setSum] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { const t = setTimeout(() => { setQNow(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  const filtered = !!(qNow || category || bill || paid || status !== "posted" || per.period !== "month");

  const load = useCallback(async () => {
    try {
      const base = { from: range.from || undefined, to: range.to || undefined };
      const [list, s] = await Promise.all([
        api.list({ ...base, page, limit: meta.limit, q: qNow || undefined, category_id: category || undefined, bill_type: (bill || undefined) as BillType | undefined, paid_from: (paid || undefined) as PaidFrom | undefined, status: (status || undefined) as "posted" | "voided" | undefined }),
        api.summary(base),
      ]);
      setRows(list.data); setMeta((m) => ({ ...m, pages: list.meta.pages, total: list.meta.total, total_amount_paise: list.meta.total_amount_paise })); setSum(s); setError(null);
    } catch (e) { setError(errText(e)); }
  }, [api, range.from, range.to, page, meta.limit, qNow, category, bill, paid, status]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);
  useEffect(() => { const t = setTimeout(() => setPage(1), 0); return () => clearTimeout(t); }, [range.from, range.to, category, bill, paid, status]);

  const download = (register: "all" | "gst") => run(() => api.exportCsv({ from: range.from || undefined, to: range.to || undefined, register }), { errorTitle: "Could not download" }).then((r) => { if (r) saveBlob(r.blob, r.filename.endsWith(".csv") ? r.filename : `${r.filename}.csv`); });
  const clear = () => { setQ(""); setQNow(""); setCategory(""); setBill(""); setPaid(""); setStatus("posted"); per.setPeriod("month"); };

  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows || !sum) return <LoadingState label="Loading expenses..." />;
  const gstTotal = sum.gst.cgst_paise + sum.gst.sgst_paise + sum.gst.igst_paise;

  return (
    <div className="d-flex flex-column gap-3">
      <PeriodBar state={per} />
      <div className="row g-3">
        <div className="col-6 col-lg-3"><Stat icon={<FaReceipt />} label="Spent" value={<Money paise={sum.total_paise} />} hint={`${sum.count} expense${sum.count === 1 ? "" : "s"}`} /></div>
        <div className="col-6 col-lg-3"><Stat icon={<FaFileInvoice />} label="GST in the bills" value={<Money paise={gstTotal} />} hint="CGST, SGST and IGST together" /></div>
        <div className="col-6 col-lg-3"><Stat icon={<FaReceipt />} label="Without a bill" value={<Money paise={sum.no_bill.amount_paise} />} hint={`${sum.no_bill.count} expense${sum.no_bill.count === 1 ? "" : "s"}`} tone={sum.no_bill.amount_paise > 0 && sum.total_paise > 0 && sum.no_bill.amount_paise * 4 > sum.total_paise ? "warning" : undefined} /></div>
        <div className="col-6 col-lg-3"><Stat icon={<FaReceipt />} label="Cancelled" value={sum.voided.count} hint={sum.voided.count ? `${formatRupees(sum.voided.amount_paise)} not counted` : "None"} /></div>
      </div>

      <div className="d-flex flex-wrap gap-2 align-items-end">
        <div className="position-relative" style={{ width: 240 }}>
          <FaSearch className="position-absolute text-secondary" style={{ left: 12, top: 13 }} size={12} aria-hidden="true" />
          <input type="search" className="fv-input w-100" style={{ paddingLeft: 32 }} placeholder="Search what, who, bill no." aria-label="Search expenses" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div style={{ width: 200 }}><Select value={category} onValueChange={setCategory} aria-label="Category" options={[{ value: "", label: "Every category" }, ...categories.map((c) => ({ value: c.id, label: c.name, description: c.group_name ?? undefined }))]} /></div>
        <div style={{ width: 170 }}><Select value={bill} onValueChange={setBill} aria-label="Bill" options={[{ value: "", label: "Any bill" }, ...BILL_ORDER.map((b) => ({ value: b, label: BILL_TEXT[b].title }))]} /></div>
        <div style={{ width: 200 }}><Select value={paid} onValueChange={setPaid} aria-label="Paid from" options={[{ value: "", label: "Any way of paying" }, ...PAID_FROM_ORDER.map((p) => ({ value: p, label: PAID_FROM_TEXT[p].title }))]} /></div>
        <div style={{ width: 190 }}><Select value={status} onValueChange={setStatus} aria-label="Status" options={STATUS} /></div>
        {filtered && <Button variant="ghost" size="sm" onClick={clear}>Clear</Button>}
        <div className="ms-auto d-flex gap-2">
          <Button variant="secondary" size="sm" leftIcon={<FaDownload />} onClick={() => void download("all")} loading={busy}>Spreadsheet</Button>
          <Button variant="secondary" size="sm" leftIcon={<FaFileInvoice />} onClick={() => void download("gst")} loading={busy}>GST purchase register</Button>
        </div>
      </div>

      {!rows.length ? (
        <EmptyState title={filtered ? "No expense matches" : "No expenses in this period"} description={filtered ? "Try another period or clear the filters." : "Write down what the outlet spends: gas, vegetables, rent, salary. Cash ones also show in the cash book."}
          action={filtered ? <Button variant="secondary" onClick={clear}>Clear the filters</Button> : canCreate ? <Button onClick={onNew}>Write an expense</Button> : undefined} />
      ) : (
        <div className="table-responsive">
          <table className="pos-table w-100">
            <thead><tr><th>Date</th><th>Expense</th><th>Paid from</th><th>Bill</th><th className="text-end">Amount</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} onClick={() => onOpen(r.id)} style={{ cursor: "pointer", opacity: r.status === "voided" ? 0.62 : 1 }}>
                  <td className="text-nowrap text-secondary">{shortDay(r.expense_date)}</td>
                  <td>
                    <button type="button" className="btn btn-link p-0 text-start fw-semibold text-decoration-none" style={{ color: "inherit" }} onClick={(e) => { e.stopPropagation(); onOpen(r.id); }}>
                      <span style={r.status === "voided" ? { textDecoration: "line-through" } : undefined}>{r.description}</span>
                    </button>{" "}<StatusBadge status={r.status} />
                    <div className="text-secondary" style={{ fontSize: "0.8rem" }}>{r.category_name}{r.paid_to ? ` · ${r.paid_to}` : ""} · {r.label}</div>
                  </td>
                  <td className="text-nowrap">{PAID_FROM_TEXT[r.paid_from].title.replace("Cash from the ", "Cash · ").replace("Cash from a counter's drawer", "Cash · Counter drawer")}</td>
                  <td><BillChip type={r.bill_type} files={r.files_count} /></td>
                  <td className="text-end fw-semibold text-nowrap"><Money paise={r.amount_paise} /></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={4} className="text-end text-secondary">Total of the {meta.total} shown{status === "" ? " (active ones)" : ""}</td><td className="text-end fw-bold text-nowrap"><Money paise={meta.total_amount_paise} /></td></tr></tfoot>
          </table>
        </div>
      )}
      {meta.pages > 1 && <PagedControls page={page} pages={meta.pages} total={meta.total} limit={meta.limit} onPageChange={setPage} />}
    </div>
  );
}
