"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FaBan, FaPen, FaPlus } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import type { ExpenseApi, ExpenseDetail } from "../../lib/api/expenseApi";
import { ACTION_TEXT, BILL_TEXT, changeLines, dayLabel, MAX_FILES, PAID_FROM_TEXT, taxLines } from "../../lib/expenseText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import { Money, when } from "../cash/shared";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import Modal from "../ui/Modal";
import StatusChip from "../ui/StatusChip";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import BillPicker from "./BillPicker";
import BillViewer, { BillThumb } from "./BillViewer";
import { BillChip, errText } from "./shared";

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="d-flex gap-3 py-1" style={{ fontSize: "0.88rem" }}><dt className="fw-normal text-secondary flex-shrink-0" style={{ width: 130 }}>{label}</dt><dd className="mb-0 flex-grow-1">{children}</dd></div>
);
const Heading = ({ children }: { children: React.ReactNode }) => <h3 className="text-uppercase fw-semibold text-secondary mb-2" style={{ fontSize: "0.72rem", letterSpacing: "0.06em" }}>{children}</h3>;

/** One expense with everything about it: the bill, the tax, the photos, what it did to the cash book and every change ever made. */
export default function ExpenseDetailDialog({ api, id, onClose, onCorrect, onChanged, canCashView }: {
  api: ExpenseApi; id: string | null; onClose: () => void; onCorrect: (e: ExpenseDetail) => void; onChanged: () => void; canCashView: boolean;
}) {
  const toast = useToast();
  const { busy, run } = useAction();
  const [e, setE] = useState<ExpenseDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newFiles, setNewFiles] = useState<File[]>([]);

  const load = useCallback(async () => {
    if (!id) return;
    try { setE(await api.get(id)); setError(null); } catch (x) { setError(errText(x)); }
  }, [api, id]);
  useEffect(() => {
    if (!id) return;
    const t = setTimeout(() => { setE(null); setError(null); setViewing(null); setAdding(false); setNewFiles([]); void load(); }, 0);
    return () => clearTimeout(t);
  }, [id, load]);

  const sendFiles = async () => {
    if (!e) return;
    let last = e; let failed = 0;
    for (const f of newFiles) { try { last = await api.addFile(e.id, f, f.name); } catch (x) { failed++; setError(errText(x)); } }
    setE(last); setNewFiles([]); setAdding(false); onChanged();
    if (failed) toast.warning(`${failed} file${failed === 1 ? "" : "s"} could not be sent.`); else toast.success("Bill added");
  };

  const open = !!id;
  const files = e?.files ?? [];
  const tax = e ? taxLines(e) : null;
  const room = MAX_FILES - files.length;
  const cancelled = e?.status === "voided";

  return (
    <>
      <Modal open={open} onClose={onClose} size="lg" title={e ? `${e.label} · ${formatRupees(e.amount_paise)}` : "Expense"} description={e ? e.description : undefined}
        footer={e && !cancelled ? (
          <>
            {e.can.void && <Button variant="danger-soft" leftIcon={<FaBan />} onClick={() => { setCancelError(null); setCancelling(true); }}>Cancel this expense</Button>}
            {e.can.edit && <Button leftIcon={<FaPen />} onClick={() => onCorrect(e)}>Correct it</Button>}
            {!e.can.edit && <Button variant="secondary" onClick={onClose}>Close</Button>}
          </>) : <Button variant="secondary" onClick={onClose}>Close</Button>}>
        {error && !e ? <ErrorState message={error} onRetry={() => void load()} /> : !e ? <LoadingState label="Opening the expense..." /> : (
          <div className="d-flex flex-column gap-4">
            {cancelled && (
              <div className="fv-banner fv-banner-warn" role="status">
                <span><strong>Cancelled</strong> by {e.voided_by_name ?? "someone"} on {e.voided_at ? when(e.voided_at) : "-"}. Reason: {e.void_reason}. The money went back to where it came from. This expense stays here for the record.</span>
              </div>
            )}
            {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.85rem" }}>{error}</div>}

            <section>
              <dl className="mb-0">
                <Row label="Amount"><span className="fw-bold" style={{ fontSize: "1.1rem" }}><Money paise={e.amount_paise} /></span></Row>
                <Row label="Date">{dayLabel(e.expense_date)}</Row>
                <Row label="Category">{e.category_name ?? "-"}</Row>
                <Row label="Paid to">{e.paid_to || <span className="text-secondary">Not written</span>}</Row>
                <Row label="Paid from">{PAID_FROM_TEXT[e.paid_from].title}{e.reference ? <span className="text-secondary"> · {e.reference}</span> : null}</Row>
                <Row label="Bill"><BillChip type={e.bill_type} files={e.files_count} />{e.bill_type !== "none" && (e.bill_number || e.bill_date) && <span className="text-secondary ms-2">{e.bill_number ? `No. ${e.bill_number}` : ""}{e.bill_number && e.bill_date ? " · " : ""}{e.bill_date ? dayLabel(e.bill_date) : ""}</span>}</Row>
                {e.vendor_gstin && <Row label="Seller's GSTIN"><span style={{ letterSpacing: "0.04em" }}>{e.vendor_gstin}</span></Row>}
                <Row label="Written by">{e.created_by_name ?? "-"} <span className="text-secondary">· {when(e.created_at)}</span></Row>
              </dl>
            </section>

            {tax && (
              <section>
                <Heading>GST in the bill</Heading>
                <dl className="pos-surface-muted rounded-3 p-3 mb-0 row g-1" style={{ fontSize: "0.88rem" }}>
                  {tax.map(([k, v]) => <div key={k} className="col-12 d-flex justify-content-between"><dt className="fw-normal text-secondary">{k}</dt><dd className="mb-0 fw-semibold">{v}</dd></div>)}
                  <div className="col-12 d-flex justify-content-between border-top pt-1 mt-1"><dt className="fw-semibold">Amount on the bill</dt><dd className="mb-0 fw-semibold">{formatRupees(e.amount_paise)}</dd></div>
                </dl>
              </section>
            )}

            <section>
              <div className="d-flex align-items-center justify-content-between mb-2"><Heading>Bill photos and PDFs</Heading>
                {e.can.add_files && room > 0 && !adding && <Button size="sm" variant="soft" leftIcon={<FaPlus />} onClick={() => setAdding(true)}>Add a bill</Button>}</div>
              {files.length ? (
                <ul className="list-unstyled d-flex flex-wrap gap-2 mb-0">{files.map((f, i) => <li key={f.id}><BillThumb api={api} file={f} index={i} onOpen={() => setViewing(i)} /></li>)}</ul>
              ) : e.bill_type === "none" ? (
                <p className="text-secondary mb-0" style={{ fontSize: "0.86rem" }}>{BILL_TEXT.none.title}. No photo is kept for this expense.</p>
              ) : (
                <div className="fv-banner fv-banner-warn" role="status"><span>There is no photo of the bill yet. Add one so the accountant has the paper.</span></div>
              )}
              {adding && (
                <div className="mt-3 d-flex flex-column gap-2">
                  <BillPicker files={newFiles} onChange={setNewFiles} room={room} disabled={busy} compact />
                  <div className="d-flex gap-2 justify-content-end"><Button variant="secondary" size="sm" onClick={() => { setAdding(false); setNewFiles([]); }}>Cancel</Button>
                    <Button size="sm" loading={busy} disabled={!newFiles.length} onClick={() => void run(sendFiles, { silent: true })}>Send {newFiles.length || ""} file{newFiles.length === 1 ? "" : "s"}</Button></div>
                </div>
              )}
              {!e.can.add_files && !cancelled && e.bill_type !== "none" && !e.can.edit && files.length < MAX_FILES && <p className="text-secondary mt-2 mb-0" style={{ fontSize: "0.8rem" }}>You cannot add bills to this expense.</p>}
              {e.bill_type === "none" && e.can.edit && <p className="text-secondary mt-2 mb-0" style={{ fontSize: "0.8rem" }}>To add a photo, correct the expense and choose GST bill or Bill without GST.</p>}
            </section>

            {e.cash_entries.length > 0 && (
              <section>
                <div className="d-flex align-items-center justify-content-between mb-2"><Heading>What it did to the cash book</Heading>{canCashView && <Link href="/cash?tab=history" className="btn btn-link p-0" style={{ fontSize: "0.8rem" }}>Open the cash history</Link>}</div>
                <ul className="list-unstyled mb-0 rounded-3 overflow-hidden" style={{ border: "1px solid var(--border-color)" }}>
                  {e.cash_entries.map((c, i) => (
                    <li key={c.id} className="d-flex flex-wrap gap-2 justify-content-between px-3 py-2" style={{ borderTop: i ? "1px solid var(--border-color)" : undefined, fontSize: "0.86rem" }}>
                      <span><span className="fw-semibold">{c.amount_paise < 0 ? "Left" : "Came back to"} the {c.account === "main" ? "safe" : "petty box"}</span><span className="d-block text-secondary" style={{ fontSize: "0.78rem" }}>{c.reason} · {when(c.created_at)}</span></span>
                      <span className="fw-semibold text-nowrap"><Money paise={Math.abs(c.amount_paise)} tone={c.amount_paise < 0 ? "bad" : "good"} /></span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {e.paid_from === "drawer" && <p className="text-secondary mb-0" style={{ fontSize: "0.84rem" }}>This was paid from a counter&apos;s drawer, so that counter&apos;s shift shows it as an expense.</p>}
            {!e.can.edit && !cancelled && (
              <div className="fv-banner" role="status"><span>{e.can.same_day ? "You can look at this expense but not change it." : "This expense is from an earlier day. Changing it would move the cash of that day, so only the owner can, and the correction goes into today's cash book."}</span></div>
            )}

            <section>
              <Heading>Everything that happened to it</Heading>
              <ol className="list-unstyled mb-0 d-flex flex-column gap-3" style={{ borderLeft: "2px solid var(--border-color)", paddingLeft: 16 }}>
                {[...e.history].reverse().map((h) => (
                  <li key={h.n}>
                    <div className="d-flex flex-wrap gap-2 align-items-center"><StatusChip tone={h.action === "voided" ? "danger" : h.action === "created" ? "success" : "info"}>{ACTION_TEXT[h.action]}</StatusChip><span style={{ fontSize: "0.86rem" }}>{h.by_name ?? "Someone"}</span><span className="text-secondary" style={{ fontSize: "0.8rem" }}>{when(h.at)}</span></div>
                    {h.reason && <div className="text-secondary" style={{ fontSize: "0.84rem" }}>Reason: {h.reason}</div>}
                    {changeLines(h.changes).map((l) => <div key={l} className="text-secondary" style={{ fontSize: "0.84rem" }}>{l}</div>)}
                  </li>
                ))}
              </ol>
              <p className="text-secondary mt-3 mb-0" style={{ fontSize: "0.78rem" }}>Nothing here can be changed or deleted afterwards.</p>
            </section>
          </div>
        )}
      </Modal>

      <BillViewer api={api} file={viewing !== null ? files[viewing] ?? null : null} index={viewing ?? 0} count={files.length} onClose={() => setViewing(null)} onStep={(d) => setViewing((v) => (v === null ? v : Math.min(files.length - 1, Math.max(0, v + d))))} />
      <ConfirmDialog open={cancelling} danger title="Cancel this expense?" confirmLabel="Cancel the expense" requireReason reasonLabel="Why is it being cancelled?" submitting={busy} error={cancelError}
        description={e ? `${e.label} of ${formatRupees(e.amount_paise)} will be marked as cancelled and ${e.paid_from === "main" || e.paid_from === "petty" || e.paid_from === "drawer" ? "the money goes back where it came from" : "it will not be counted any more"}. It stays here for the record, and this cannot be undone.` : ""}
        onCancel={() => setCancelling(false)}
        onConfirm={async ({ reason }) => {
          if (!e) return;
          setCancelError(null);
          const done = await run(() => api.cancel(e.id, reason ?? "", e.revision), { silent: true, success: "Expense cancelled", onError: (_m, x) => setCancelError(errText(x)) });
          if (done) { setCancelling(false); setE(done); onChanged(); }
        }} />
    </>
  );
}
