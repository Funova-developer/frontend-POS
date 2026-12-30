"use client";

import { useCallback, useEffect, useState } from "react";
import { FaBan, FaCheckCircle, FaDownload, FaFileInvoice, FaPaperPlane, FaPen, FaPrint, FaTrash } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import type { Finding, Invoice, InvoicingApi, LineBody, PayMethod } from "../../lib/api/invoicingApi";
import { ApiError } from "../../lib/apiClient";
import { formatDate, formatDateTime } from "../../lib/format";
import { blankLine, DOC_LABEL, emailLooksRight, lineToBody, mailtoLink, METHOD_LABEL, sendText, sortFindings, STATUS_LOOK, todayIso, whatsappLink, type LineDraft } from "../../lib/invoiceText";
import { formatRupees, paiseToInput, rupeesToPaise } from "../../lib/money";
import { cardStyle, Chip, COLOR, errorStyle, type Tone } from "../cash/ui";
import Button from "../ui/Button";
import DatePicker from "../ui/DatePicker";
import Select from "../ui/Select";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import LinesEditor, { nextLineKey } from "./LinesEditor";
import { errText, loadWatermark, Panel, saveWatermark, useHsn } from "./shared";
import { WatermarkBox } from "./InvoiceEditor";
import PaperFrame from "./PaperFrame";

type Dlg = null | "pay" | "cancel" | "credit" | "send" | "delete" | { removePayment: string };

/** One invoice: the paper as the client sees it, what is owed, and everything that can be done with it. */
export default function InvoiceDetail(p: { api: InvoicingApi; outletId: string; id: string | null; onBack: () => void; onEdit: (inv: Invoice) => void; onOpen: (id: string) => void; onChanged: () => void }) {
  return p.id ? <Detail key={p.id} {...p} id={p.id} /> : null;
}

function Detail({ api, outletId, id, onBack, onEdit, onOpen, onChanged }: { api: InvoicingApi; outletId: string; id: string; onBack: () => void; onEdit: (inv: Invoice) => void; onOpen: (id: string) => void; onChanged: () => void }) {
  const { can } = useAuth();
  const toast = useToast();
  const [inv, setInv] = useState<Invoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState<{ can_issue: boolean; findings: Finding[] } | null>(null);
  const [confirmWarn, setConfirmWarn] = useState(false);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [busy, setBusy] = useState(false);
  const [dlgError, setDlgError] = useState<string | null>(null);
  const [docHtml, setDocHtml] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [docTries, setDocTries] = useState(0);
  const [wm, setWm] = useState(() => (typeof window === "undefined" ? { text: "", logo: false } : loadWatermark()));

  const load = useCallback(async () => {
    try { const r = await api.get(id); setInv(r); setError(null); return r; } catch (e) { setError(errText(e)); return null; }
  }, [api, id]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  // The paper copy, drawn by the server without a watermark (the watermark is laid over it here, so it changes at once). Fetched again whenever the invoice changes.
  const stamp = inv ? `${inv.id}-${inv.version}-${inv.status}-${inv.updated_at}` : "";
  useEffect(() => {
    if (!stamp) return;
    let live = true;
    api.document(id, "html").then(({ blob }) => blob.text()).then((h) => { if (live) { setDocHtml(h); setDocError(null); } })
      .catch((e) => { if (live) setDocError(errText(e)); });
    return () => { live = false; };
  }, [api, id, stamp, docTries]);

  const isDraft = inv?.status === "draft";
  useEffect(() => {
    if (!isDraft) { const t = setTimeout(() => setReview(null), 0); return () => clearTimeout(t); }
    let live = true;
    api.review(id).then((r) => { if (live) setReview(r); }).catch(() => { if (live) setReview(null); });
    return () => { live = false; };
  }, [api, id, isDraft, inv?.version]);

  const act = async (fn: () => Promise<unknown>, done: string, after?: () => void, reload = true) => {
    setBusy(true); setDlgError(null);
    try { await fn(); toast.success(done, "Done"); setDlg(null); after?.(); if (reload) await load(); onChanged(); }
    catch (e) { const m = errText(e); setDlgError(m); toast.error(m, "Not done"); if (e instanceof ApiError && e.status === 409) void load(); }
    finally { setBusy(false); }
  };

  const download = async (format: "pdf" | "png") => {
    setBusy(true);
    try {
      const { blob, filename } = await api.document(id, format, wm);
      const u = URL.createObjectURL(blob); const a = document.createElement("a");
      a.href = u; a.download = filename.includes(".") ? filename : `${filename}.${format}`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
    } catch (e) { toast.error(errText(e), "Could not download"); } finally { setBusy(false); }
  };

  /** Print the real PDF (the same file as the download), so the paper comes out exactly like the screen: one clean A4, no browser header or page of the app around it. */
  const print = async () => {
    setBusy(true);
    try {
      const { blob } = await api.document(id, "pdf", wm);
      const url = URL.createObjectURL(blob);
      const f = document.createElement("iframe");
      f.setAttribute("aria-hidden", "true"); f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
      f.onload = () => {
        try { f.contentWindow?.focus(); f.contentWindow?.print(); } catch { window.open(url, "_blank"); }
        setTimeout(() => { f.remove(); URL.revokeObjectURL(url); }, 120000);
      };
      f.src = url; document.body.appendChild(f);
    } catch (e) { toast.error(errText(e), "Could not print"); } finally { setBusy(false); }
  };

  const shell = (children: React.ReactNode) => <Modal open onClose={onBack} size="xl" icon={<FaFileInvoice />} title="Invoice" dismissible={!busy}>{children}</Modal>;
  if (error && !inv) return shell(<ErrorState message={error} onRetry={() => void load()} />);
  if (!inv) return shell(<LoadingState label="Opening the invoice..." />);

  const look = STATUS_LOOK[inv.status];
  const label = inv.invoice_no ?? (isDraft ? "Draft" : DOC_LABEL[inv.doc_type]);
  const errors = review?.findings.filter((f) => f.level === "error") ?? [];
  const warns = review?.findings.filter((f) => f.level === "warning") ?? [];
  const mayTakePayment = can("payment.take", outletId);
  const canPay = inv.actions.can_pay && mayTakePayment;
  const canCancel = inv.actions.can_cancel && can("bill.cancel", outletId);
  const canCredit = inv.actions.can_credit_note && can("bill.cancel", outletId);
  const canWrite = can("bill.create", outletId);
  const overdue = inv.status === "issued" && inv.is_overdue;
  const chipTone: Tone = overdue ? "red" : ({ neutral: "grey", info: "blue", success: "green", danger: "red", warning: "amber" } as Record<string, Tone>)[look.tone] ?? "grey";
  const setMark = (w: { text: string; logo: boolean }) => { setWm(w); saveWatermark(w); };

  const issue = async () => {
    setBusy(true);
    try {
      const r = await api.issue(id, inv.version, confirmWarn);
      toast.success(`${r.invoice_no ?? "The invoice"} is issued.`, "Issued"); setConfirmWarn(false); await load(); onChanged();
    } catch (e) {
      const m = errText(e); toast.error(m, "Not issued");
      if (e instanceof ApiError && (e.code === "REVIEW_WARNINGS" || e.code === "REVIEW_FAILED")) setReview(await api.review(id).catch(() => null));
      else if (e instanceof ApiError && e.status === 409) void load();
    } finally { setBusy(false); }
  };

  const due = inv.due_paise;
  return (
    <Modal open onClose={onBack} size="xl" icon={<FaFileInvoice />} title={label} dismissible={!busy && !dlg}
      description={`${DOC_LABEL[inv.doc_type]}${inv.buyer?.name ? ` for ${inv.buyer.name}` : ""}`}
      footer={<>
        <Button variant="secondary" className={!isDraft && inv.status !== "cancelled" && canWrite ? "me-auto" : undefined} onClick={onBack}>Close</Button>
        {!isDraft && inv.status !== "cancelled" && canWrite && <Button leftIcon={<FaPaperPlane />} onClick={() => { setDlgError(null); setDlg("send"); }}>Send</Button>}
      </>}>
      <div className="d-flex flex-column gap-3">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3" data-testid="invoice-title" style={{ ...cardStyle, padding: "14px 20px" }}>
          <div className="d-flex flex-wrap align-items-center gap-2">
            <Chip tone={chipTone} size="md">{overdue ? "Overdue" : look.label}</Chip>
            {inv.doc_type === "credit_note" && <Chip tone="blue" size="md">Credit note</Chip>}
            {inv.sent_at && <span style={{ fontSize: 13, color: COLOR.mute }}>Sent on {formatDateTime(inv.sent_at)}</span>}
          </div>
          <div className="text-end">
            <div style={{ fontSize: 12.5, fontWeight: 600, color: COLOR.mute }}>{isDraft || inv.doc_type === "credit_note" ? "Total" : due > 0 ? "Still to receive" : "Fully received"}</div>
            <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.15, fontVariantNumeric: "tabular-nums", color: due > 0 && !isDraft && inv.doc_type === "invoice" ? (inv.is_overdue ? COLOR.bad : "inherit") : isDraft || inv.doc_type === "credit_note" ? "inherit" : COLOR.good }}>
              {formatRupees(isDraft || inv.doc_type === "credit_note" ? inv.totals.grand_total_paise : due > 0 ? due : inv.totals.grand_total_paise)}
            </div>
            <div style={{ fontSize: 12.5, color: COLOR.mute }}>Invoice total {formatRupees(inv.totals.grand_total_paise)}{inv.credited_paise > 0 ? ` · ${formatRupees(inv.credited_paise)} credited back` : ""}</div>
          </div>
        </div>
        {inv.cancel_reason && <div role="alert" style={errorStyle}>Cancelled: {inv.cancel_reason}</div>}
        <div className="row g-3">
          <div className="col-12 col-xl-8 d-flex flex-column gap-3">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2" style={{ ...cardStyle, padding: "10px 14px" }}>
              <WatermarkBox wm={wm} onChange={setMark} hasLogo compact />
              <div className="d-flex gap-2">
                <Button variant="soft" size="sm" leftIcon={<FaPrint />} disabled={busy} onClick={() => void print()}>Print</Button>
                <Button variant="soft" size="sm" leftIcon={<FaDownload />} disabled={busy} onClick={() => void download("pdf")}>PDF</Button>
                <Button variant="soft" size="sm" leftIcon={<FaDownload />} disabled={busy} onClick={() => void download("png")}>Image</Button>
              </div>
            </div>
            {docError ? <ErrorState message={docError} onRetry={() => { setDocError(null); setDocTries((n) => n + 1); }} /> : !docHtml ? <LoadingState label="Preparing the paper copy..." /> :
              <PaperFrame html={docHtml} mark={wm} title="Invoice" />}
          </div>
          <div className="col-12 col-xl-4 d-flex flex-column gap-3">
            <Panel icon={<FaFileInvoice />} title="Details">
              <Line k="Client" v={inv.buyer?.name ?? "—"} />
              <Line k="Invoice date" v={inv.invoice_date ? formatDate(inv.invoice_date) : isDraft ? "The day you issue it" : "—"} />
              {inv.due_date && <Line k="Due date" v={formatDate(inv.due_date)} tone={overdue ? "danger" : undefined} />}
              <Line k="Tax" v={inv.is_intra_state ? "CGST + SGST" : "IGST"} />
              {!isDraft && <Line k="Received" v={formatRupees(inv.amount_paid_paise)} />}
            </Panel>

            {isDraft && (
              <Panel icon={<FaCheckCircle />} title="Check before you issue" sub="The number is given and the invoice is locked when you issue it">
                <div data-testid="review">
                  {!review ? <LoadingState label="Checking..." /> : <>
                    {!review.findings.length && <div className="d-flex gap-2 align-items-center mb-2" style={{ color: COLOR.good, fontWeight: 600 }}><FaCheckCircle /> Everything looks right.</div>}
                    <ul className="list-unstyled d-flex flex-column gap-2 mb-2">
                      {sortFindings(review.findings).map((f, i) => <li key={i} className={`alert py-2 mb-0 ${f.level === "error" ? "alert-danger" : "alert-warning"}`} style={{ fontSize: "0.85rem" }}><strong>{f.level === "error" ? "Fix: " : "Check: "}</strong>{f.message}</li>)}
                    </ul>
                    {!errors.length && warns.length > 0 && <label className="d-flex gap-2 align-items-start mb-2" style={{ fontSize: "0.85rem" }}><input type="checkbox" className="mt-1" checked={confirmWarn} onChange={(e) => setConfirmWarn(e.target.checked)} /> I have checked these and want to issue anyway.</label>}
                  </>}
                  <div className="d-grid gap-2">
                    {inv.actions.can_issue && canWrite && <Button leftIcon={<FaFileInvoice />} loading={busy} disabled={!review || errors.length > 0 || (warns.length > 0 && !confirmWarn)} onClick={() => void issue()}>Issue this invoice</Button>}
                    {inv.actions.can_edit && canWrite && <Button variant="secondary" leftIcon={<FaPen />} onClick={() => onEdit(inv)}>Change the draft</Button>}
                    {inv.actions.can_delete && canWrite && <Button variant="danger-soft" leftIcon={<FaTrash />} onClick={() => { setDlgError(null); setDlg("delete"); }}>Delete the draft</Button>}
                  </div>
                </div>
              </Panel>
            )}

            {!isDraft && (
              <Panel icon={<FaCheckCircle />} title="Payments" sub={!inv.payments.length ? "Nothing received yet." : undefined}>
                {inv.payments.length > 0 && (
                  <ul className="list-unstyled mb-2 d-flex flex-column gap-2">
                    {inv.payments.map((p) => (
                      <li key={p.id} className="d-flex justify-content-between gap-2 align-items-start" style={{ fontSize: "0.88rem" }}>
                        <span><strong style={{ color: COLOR.good }}>{formatRupees(p.amount_paise)}</strong> · {METHOD_LABEL[p.method]}<br /><span style={{ color: COLOR.mute }}>{formatDate(p.paid_on)}{p.reference ? ` · ${p.reference}` : ""}{p.note ? ` · ${p.note}` : ""}</span></span>
                        {mayTakePayment && inv.doc_type === "invoice" && (inv.status === "issued" || inv.status === "paid") && <Button variant="ghost" size="sm" aria-label="Remove this payment" onClick={() => { setDlgError(null); setDlg({ removePayment: p.id }); }}><FaTrash /></Button>}
                      </li>
                    ))}
                  </ul>
                )}
                {canPay && isOpen(inv) && <div className="d-grid"><Button variant="success-soft" leftIcon={<FaCheckCircle />} onClick={() => { setDlgError(null); setDlg("pay"); }}>Record a payment</Button></div>}
              </Panel>
            )}

            {!isDraft && (inv.actions.can_correct || canCredit || canCancel) && (
              <Panel icon={<FaPen />} title="If something is wrong" sub="Correct: a new draft replaces this invoice when issued. Credit note: gives money or tax back. Cancel: the number stays used.">
                <div className="d-grid gap-2">
                  {inv.actions.can_correct && canWrite && <Button variant="secondary" leftIcon={<FaPen />} disabled={busy} onClick={() => void act(async () => { const d = await api.correct(id); onOpen(d.id); }, "A corrected draft is ready.", undefined, false)}>Correct this invoice</Button>}
                  {canCredit && <Button variant="secondary" onClick={() => { setDlgError(null); setDlg("credit"); }}>Make a credit note</Button>}
                  {canCancel && <Button variant="danger-soft" leftIcon={<FaBan />} onClick={() => { setDlgError(null); setDlg("cancel"); }}>Cancel this invoice</Button>}
                </div>
              </Panel>
            )}

            {(inv.original_invoice || inv.replaced_by || inv.corrected_from || inv.credit_notes.length > 0) && (
              <Panel icon={<FaFileInvoice />} title="Related">
                <ul className="list-unstyled mb-0 d-flex flex-column gap-1" style={{ fontSize: "0.88rem" }}>
                  {inv.original_invoice && <li>Credit note for <LinkBtn onClick={() => onOpen(inv.original_invoice!.id)}>{inv.original_invoice.invoice_no}</LinkBtn></li>}
                  {inv.corrected_from && <li>Corrects <LinkBtn onClick={() => onOpen(inv.corrected_from!.id)}>{inv.corrected_from.invoice_no}</LinkBtn></li>}
                  {inv.replaced_by && <li>Replaced by <LinkBtn onClick={() => onOpen(inv.replaced_by!.id)}>{inv.replaced_by.invoice_no ?? "a draft"}</LinkBtn></li>}
                  {inv.credit_notes.map((c) => <li key={c.id}>Credit note <LinkBtn onClick={() => onOpen(c.id)}>{c.invoice_no ?? "draft"}</LinkBtn> · {formatRupees(c.grand_total_paise)}</li>)}
                </ul>
              </Panel>
            )}
          </div>
        </div>
      </div>

      {dlg === "pay" && <PayModal inv={inv} busy={busy} error={dlgError} onClose={() => setDlg(null)} onSave={(b) => void act(() => api.pay(id, b), "The payment is saved.")} />}
      {dlg === "credit" && <CreditModal inv={inv} busy={busy} error={dlgError} onClose={() => setDlg(null)} onSave={(b) => void act(async () => { const d = await api.creditNote(id, b); onOpen(d.id); }, "The credit note is made.")} api={api} />}
      {dlg === "send" && <SendModal inv={inv} onClose={() => setDlg(null)} api={api} />}
      <ConfirmDialog open={dlg === "cancel"} title={`Cancel ${label}?`} description="The invoice number stays used and is shown as cancelled. Payments must be removed first." confirmLabel="Cancel the invoice" danger requireReason reasonLabel="Why is it cancelled?" error={dlgError} submitting={busy}
        reasonSuggestions={["Made by mistake", "Client cancelled the order", "Wrong client or amount"]} onCancel={() => setDlg(null)} onConfirm={({ reason }) => void act(() => api.cancel(id, reason ?? ""), "The invoice is cancelled.")} />
      <ConfirmDialog open={dlg === "delete"} title="Delete this draft?" description="A draft has no number yet, so nothing is lost for your books." confirmLabel="Delete the draft" danger error={dlgError} submitting={busy} onCancel={() => setDlg(null)} onConfirm={() => void act(() => api.remove(id), "The draft is deleted.", onBack, false)} />
      <ConfirmDialog open={!!dlg && typeof dlg === "object"} title="Remove this payment?" description="The amount goes back to “still to receive”." confirmLabel="Remove the payment" danger error={dlgError} submitting={busy} onCancel={() => setDlg(null)} onConfirm={() => { if (dlg && typeof dlg === "object") void act(() => api.removePayment(id, dlg.removePayment), "The payment is removed."); }} />
    </Modal>
  );
}

const isOpen = (i: Invoice) => i.doc_type === "invoice" && i.status === "issued" && i.due_paise > 0;
const LinkBtn = ({ children, onClick }: { children: React.ReactNode; onClick: () => void }) => <button type="button" className="btn btn-link p-0 align-baseline" style={{ fontSize: "inherit" }} onClick={onClick}>{children}</button>;
function Line({ k, v, strong, tone }: { k: string; v: string; strong?: boolean; tone?: "ok" | "warn" | "danger" }) {
  const color = tone === "ok" ? "var(--bs-success)" : tone === "danger" ? "var(--bs-danger)" : undefined;
  return <div className="d-flex justify-content-between gap-3 py-1" style={{ fontSize: "0.9rem" }}><span className="text-secondary">{k}</span><span className={strong ? "fw-bold" : ""} style={{ color, fontVariantNumeric: "tabular-nums", textAlign: "right" }}>{v}</span></div>;
}

function PayModal({ inv, busy, error, onClose, onSave }: { inv: Invoice; busy: boolean; error: string | null; onClose: () => void; onSave: (b: { amount_paise: number; method: PayMethod; reference?: string; paid_on?: string; note?: string }) => void }) {
  const [amount, setAmount] = useState(paiseToInput(inv.due_paise));
  const [method, setMethod] = useState<PayMethod>("bank_transfer");
  const [ref, setRef] = useState(""); const [on, setOn] = useState(todayIso()); const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const paise = rupeesToPaise(amount);
  const bad = paise === null || paise <= 0 ? "Type the amount in rupees." : paise > inv.due_paise ? `At most ${formatRupees(inv.due_paise)} is still to receive.` : null;
  return (
    <Modal open onClose={onClose} title="Record a payment" description={`${formatRupees(inv.due_paise)} is still to receive.`} size="sm" dismissible={!busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button loading={busy} onClick={() => { setTouched(true); if (!bad && paise) onSave({ amount_paise: paise, method, ...(ref.trim() ? { reference: ref.trim() } : {}), ...(on ? { paid_on: on } : {}), ...(note.trim() ? { note: note.trim() } : {}) }); }}>Save the payment</Button></>}>
      {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
      <FormField label="Amount received (₹)" required error={touched ? bad : null} hint={<button type="button" className="btn btn-link p-0" style={{ fontSize: "inherit" }} onClick={() => setAmount(paiseToInput(inv.due_paise))}>Fill the full amount</button>}>{(x) => <input className="fv-input" {...x} inputMode="decimal" value={amount} autoFocus onChange={(e) => setAmount(e.target.value)} />}</FormField>
      <FormField label="How was it paid?">{(x) => <Select id={x.id} value={method} onValueChange={(v) => setMethod(v as PayMethod)} options={(Object.keys(METHOD_LABEL) as PayMethod[]).map((m) => ({ value: m, label: METHOD_LABEL[m] }))} />}</FormField>
      <FormField label="Date received">{(x) => <DatePicker id={x.id} value={on} max={todayIso()} onChange={setOn} />}</FormField>
      <FormField label="Reference" optional hint="Cheque number, UPI or bank reference">{(x) => <input className="fv-input" {...x} value={ref} maxLength={100} onChange={(e) => setRef(e.target.value)} />}</FormField>
      <FormField label="Note" optional>{(x) => <input className="fv-input" {...x} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />}</FormField>
    </Modal>
  );
}

function CreditModal({ inv, api, busy, error, onClose, onSave }: { inv: Invoice; api: InvoicingApi; busy: boolean; error: string | null; onClose: () => void; onSave: (b: { reason: string; invoice_date?: string; lines?: LineBody[] }) => void }) {
  const [reason, setReason] = useState(""); const [date, setDate] = useState(todayIso()); const [part, setPart] = useState(false);
  const [lines, setLines] = useState<LineDraft[]>([blankLine(nextLineKey())]);
  const [touched, setTouched] = useState(false);
  const hsn = useHsn(api);
  const reasonBad = reason.trim().length < 3;
  const linesBad = part && lines.some((l) => !l.description.trim() || !l.hsn_sac.trim() || !l.rate.trim());
  return (
    <Modal open onClose={onClose} title="Make a credit note" description={`A credit note gives back money or tax on ${inv.invoice_no}. It gets its own number.`} size="lg" dismissible={!busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button loading={busy} onClick={() => { setTouched(true); if (reasonBad || linesBad) return; onSave({ reason: reason.trim(), ...(date ? { invoice_date: date } : {}), ...(part ? { lines: lines.map(lineToBody) } : {}) }); }}>Make the credit note</Button></>}>
      {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
      <FormField label="Reason" required error={touched && reasonBad ? "Type a few words." : null}>{(x) => <input className="fv-input" {...x} value={reason} maxLength={300} autoFocus placeholder="For example: goods returned" onChange={(e) => setReason(e.target.value)} />}</FormField>
      <FormField label="Date of the credit note">{(x) => <DatePicker id={x.id} value={date} min={inv.invoice_date ?? undefined} max={todayIso()} onChange={setDate} />}</FormField>
      <label className="d-flex gap-2 align-items-center mb-2"><input type="checkbox" checked={part} onChange={(e) => setPart(e.target.checked)} /> Credit only a part (I will type the items)</label>
      {!part ? <p className="text-secondary" style={{ fontSize: "0.85rem" }}>The full invoice ({formatRupees(inv.totals.grand_total_paise)}) is credited.</p> : <LinesEditor lines={lines} onChange={setLines} hsn={hsn} showErrors={touched} />}
    </Modal>
  );
}

function SendModal({ inv, api, onClose }: { inv: Invoice; api: InvoicingApi; onClose: () => void }) {
  const toast = useToast();
  const [channel, setChannel] = useState<"email" | "whatsapp">(inv.buyer?.email || !inv.buyer?.phone ? "email" : "whatsapp");
  const [to, setTo] = useState(channel === "email" ? inv.buyer?.email ?? "" : inv.buyer?.phone ?? "");
  const text = sendText({ ...inv, grand_total_paise: inv.totals.grand_total_paise }, formatRupees);
  const [msg, setMsg] = useState(text.body);
  const [err, setErr] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const pick = (c: "email" | "whatsapp") => { setChannel(c); setTo(c === "email" ? inv.buyer?.email ?? "" : inv.buyer?.phone ?? ""); setErr(null); };
  const download = async () => {
    setWorking(true);
    try { const { blob, filename } = await api.document(inv.id, "pdf"); const u = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = u; a.download = filename.includes(".") ? filename : `${filename}.pdf`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u); }
    catch (e) { setErr(errText(e)); } finally { setWorking(false); }
  };
  const open = async () => {
    const link = channel === "email" ? (emailLooksRight(to) ? mailtoLink(to, text.subject, msg) : null) : whatsappLink(to, msg);
    if (!link) { setErr(channel === "email" ? "Type a correct email address." : "Type a correct phone number."); return; }
    setErr(null);
    // The mail or chat app is opened first (a browser blocks it if we wait), then the invoice is marked as sent.
    if (channel === "email") window.location.href = link; else window.open(link, "_blank", "noopener");
    setWorking(true);
    try { await api.send(inv.id, { channel, to: to.trim(), message: msg.slice(0, 500) }); toast.success("Marked as sent. Remember to attach the PDF.", "Done"); onClose(); }
    catch (e) { setErr(errText(e)); } finally { setWorking(false); }
  };
  return (
    <Modal open onClose={onClose} title={`Send ${inv.invoice_no ?? "the invoice"}`} description="This opens your email or WhatsApp with the message ready. Download the PDF and attach it before you send." size="md" dismissible={!working}
      footer={<><Button variant="secondary" onClick={onClose} disabled={working}>Cancel</Button><Button variant="secondary" leftIcon={<FaDownload />} disabled={working} onClick={() => void download()}>Download the PDF</Button><Button loading={working} leftIcon={<FaPaperPlane />} onClick={() => void open()}>{channel === "email" ? "Open my email" : "Open WhatsApp"}</Button></>}>
      {err && <div className="alert alert-danger py-2" role="alert">{err}</div>}
      <div className="d-flex gap-2 mb-3" role="radiogroup" aria-label="How to send">
        {(["email", "whatsapp"] as const).map((c) => <button key={c} type="button" role="radio" aria-checked={channel === c} className="border-0" style={{ padding: "7px 18px", borderRadius: 999, fontSize: 14, fontWeight: 600, cursor: "pointer", background: channel === c ? "var(--accent)" : "var(--bg-surface-muted, rgba(0,0,0,.06))", color: channel === c ? "var(--accent-contrast, #fff)" : "inherit" }} onClick={() => pick(c)}>{c === "email" ? "Email" : "WhatsApp"}</button>)}
      </div>
      <FormField label={channel === "email" ? "Email address" : "WhatsApp number"} required>{(x) => <input className="fv-input" {...x} value={to} maxLength={150} onChange={(e) => setTo(e.target.value)} />}</FormField>
      <FormField label="Message">{(x) => <textarea className="fv-input" {...x} rows={6} maxLength={1000} value={msg} onChange={(e) => setMsg(e.target.value)} />}</FormField>
    </Modal>
  );
}
