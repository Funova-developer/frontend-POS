"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { FaBan, FaCashRegister, FaCheckCircle, FaPen, FaPiggyBank, FaPlus, FaWallet } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import type { ExpenseApi, ExpenseDetail } from "../../lib/api/expenseApi";
import { ACTION_TEXT, BILL_TEXT, changeLines, dayLabel, MAX_FILES, PAID_FROM_TEXT, taxLines } from "../../lib/expenseText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import { Money, when } from "../cash/shared";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import SidePanel from "./SidePanel";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import BillPicker from "./BillPicker";
import BillViewer, { BillThumb } from "./BillViewer";
import { BillChip, errText } from "./shared";
import { Card, Chip, COLOR, errorStyle, panel, tint, warnStyle, type Tone } from "../cash/ui";

const Heading = ({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) => (
  <div className="d-flex align-items-center justify-content-between gap-2 mb-3"><h3 className="mb-0" style={{ fontSize: 16, fontWeight: 700 }}>{children}</h3>{right}</div>
);
const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div style={{ minWidth: 0 }}><div style={{ fontSize: 12.5, fontWeight: 600, color: COLOR.mute, marginBottom: 2 }}>{label}</div><div style={{ fontSize: 14.5, fontWeight: 600, overflowWrap: "anywhere" }}>{children}</div></div>
);
const noteBox: React.CSSProperties = { ...panel, padding: "10px 14px", fontSize: 14 };
function MoneyRow({ out, icon, title, sub, paise }: { out: boolean; icon: React.ReactNode; title: string; sub: string; paise: number }) {
  return (
    <li className="d-flex align-items-center gap-3" style={{ ...panel, padding: "10px 14px" }}>
      <span aria-hidden="true" className="d-inline-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 36, height: 36, borderRadius: 12, background: tint(out ? COLOR.bad : COLOR.good, 14), color: out ? COLOR.bad : COLOR.good }}>{icon}</span>
      <span className="flex-grow-1" style={{ minWidth: 0 }}><span className="d-block" style={{ fontWeight: 700, fontSize: 14.5 }}>{title}</span><span className="d-block" style={{ fontSize: 13, color: COLOR.mute }}>{sub}</span></span>
      <span style={{ fontWeight: 700, fontSize: 16, whiteSpace: "nowrap", color: out ? COLOR.bad : COLOR.good }}>{out ? "−" : "+"}<Money paise={paise} /></span>
    </li>
  );
}
const ACTION_TONE: Record<string, Tone> = { created: "green", edited: "blue", voided: "red", file_added: "teal" };

/** One expense with everything about it: the bill, the tax, the photos, what it did to the cash book and every change ever made. */
export default function ExpenseDetailDialog({ api, id, onClose, onCorrect, onChanged, canCashView, refreshKey }: {
  api: ExpenseApi; id: string | null; refreshKey: number; onClose: () => void; onCorrect: (e: ExpenseDetail) => void; onChanged: () => void; canCashView: boolean;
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
  const firstRefresh = useRef(true);
  useEffect(() => { if (firstRefresh.current) { firstRefresh.current = false; return; } if (id) { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); } }, [refreshKey, id, load]);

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
      <SidePanel open={open} onClose={onClose} title={e ? e.label : "Expense"} subtitle={e ? `${dayLabel(e.expense_date)} · written by ${e.created_by_name ?? "someone"}` : undefined}
        badge={e && cancelled ? <Chip tone="red">Cancelled</Chip> : undefined}
        footer={e && !cancelled ? (
          <>
            {e.can.void && <Button variant="danger-soft" leftIcon={<FaBan />} onClick={() => { setCancelError(null); setCancelling(true); }}>Cancel this expense</Button>}
            {e.can.edit && <Button leftIcon={<FaPen />} onClick={() => onCorrect(e)}>Correct it</Button>}
            {!e.can.edit && <Button variant="secondary" onClick={onClose}>Close</Button>}
          </>) : <Button variant="secondary" onClick={onClose}>Close</Button>}>
        {error && !e ? <ErrorState message={error} onRetry={() => void load()} /> : !e ? <LoadingState label="Opening the expense..." /> : (
          <div className="d-flex flex-column gap-3">
            {cancelled && (
              <div style={{ ...warnStyle, background: tint(COLOR.bad, 10), borderColor: tint(COLOR.bad, 35) }} role="status">
                <strong>Cancelled</strong> by {e.voided_by_name ?? "someone"} on {e.voided_at ? when(e.voided_at) : "-"}. Reason: {e.void_reason}. The money went back to where it came from. This expense stays here for the record.
              </div>
            )}
            {error && <div role="alert" style={errorStyle}>{error}</div>}

            <Card>
              <div className="d-flex flex-wrap align-items-start justify-content-between gap-3">
                <div style={{ minWidth: 0 }}>
                  <div className="d-flex flex-wrap gap-2 mb-2"><Chip tone="grey">{e.category_name ?? "-"}</Chip><BillChip type={e.bill_type} files={e.files_count} />{cancelled && <Chip tone="red">Cancelled</Chip>}{e.revision > 1 && !cancelled && <Chip tone="amber">Corrected</Chip>}</div>
                  <div style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.3, textDecoration: cancelled ? "line-through" : undefined }}>{e.description}</div>
                </div>
                <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: "-0.02em", color: cancelled ? COLOR.mute : COLOR.bad, lineHeight: 1 }}><Money paise={e.amount_paise} /></div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 18, marginTop: 20, paddingTop: 18, borderTop: `1px solid ${COLOR.line}` }}>
                <Fact label="Paid from">{PAID_FROM_TEXT[e.paid_from].title.replace("a counter's drawer", e.counter_name ? `${e.counter_name}'s drawer` : "a counter's drawer")}{e.reference ? <span style={{ color: COLOR.mute, fontWeight: 400 }}> · {e.reference}</span> : null}</Fact>
                <Fact label="Paid to">{e.paid_to || <span style={{ color: COLOR.mute, fontWeight: 400 }}>Not written</span>}</Fact>
                <Fact label="Written by">{e.created_by_name ?? "-"}<div style={{ fontSize: 12.5, color: COLOR.mute, fontWeight: 400 }}>{when(e.created_at)}</div></Fact>
                {e.bill_type !== "none" && (e.bill_number || e.bill_date) && <Fact label="Bill">{e.bill_number ? `No. ${e.bill_number}` : ""}{e.bill_number && e.bill_date ? " · " : ""}{e.bill_date ? dayLabel(e.bill_date) : ""}</Fact>}
                {e.vendor_gstin && <Fact label="Seller's GSTIN"><span style={{ letterSpacing: "0.04em" }}>{e.vendor_gstin}</span></Fact>}
              </div>
            </Card>

            {e.gst_incomplete && !cancelled && (
              <div style={warnStyle} role="status" className="d-flex flex-wrap align-items-center gap-2 justify-content-between">
                <span><strong>GST details are missing.</strong> The bill is kept, but the seller, bill number, date or tax are not written yet. Add them when you have the bill in hand.</span>
                {e.can.edit && <Button size="sm" variant="secondary" onClick={() => onCorrect(e)}>Add the details</Button>}
              </div>
            )}

            {tax && (
              <Card>
                <Heading>GST in the bill</Heading>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
                  {tax.map(([k, v]) => <div key={k} style={{ ...panel, padding: "10px 14px" }}><div style={{ fontSize: 12.5, fontWeight: 600, color: COLOR.mute }}>{k}</div><div style={{ fontSize: 17, fontWeight: 700 }}>{v}</div></div>)}
                  <div style={{ ...panel, padding: "10px 14px", background: tint("var(--accent)", 10) }}><div style={{ fontSize: 12.5, fontWeight: 600, color: COLOR.mute }}>Amount on the bill</div><div style={{ fontSize: 17, fontWeight: 700 }}>{formatRupees(e.amount_paise)}</div></div>
                </div>
              </Card>
            )}

            <Card>
              <Heading right={e.can.add_files && room > 0 && !adding ? <Button size="sm" variant="soft" leftIcon={<FaPlus />} onClick={() => setAdding(true)}>Add a bill</Button> : undefined}>Bill photos and PDFs</Heading>
              {files.length ? (
                <ul className="list-unstyled d-flex flex-wrap gap-3 mb-0">{files.map((f, i) => <li key={f.id}><BillThumb api={api} file={f} index={i} onOpen={() => setViewing(i)} /></li>)}</ul>
              ) : e.bill_type === "none" ? (
                <p className="mb-0" style={{ fontSize: 14, color: COLOR.mute }}>{BILL_TEXT.none.title}. No photo is kept for this expense.{e.can.edit && " To add one, correct the expense and choose GST bill or Bill without GST."}</p>
              ) : (
                <div style={warnStyle} role="status">There is no photo of the bill yet. Add one so the accountant has the paper.</div>
              )}
              {adding && (
                <div className="mt-3 d-flex flex-column gap-2">
                  <BillPicker files={newFiles} onChange={setNewFiles} room={room} disabled={busy} compact />
                  <div className="d-flex gap-2 justify-content-end"><Button variant="secondary" size="sm" onClick={() => { setAdding(false); setNewFiles([]); }}>Cancel</Button>
                    <Button size="sm" loading={busy} disabled={!newFiles.length} onClick={() => void run(sendFiles, { silent: true })}>Send {newFiles.length || ""} file{newFiles.length === 1 ? "" : "s"}</Button></div>
                </div>
              )}
            </Card>

            {(e.cash_entries.length > 0 || e.drawer_entries.length > 0) && (
              <Card>
                <Heading right={canCashView ? <Link href="/cash?tab=book" style={{ fontSize: 13.5, fontWeight: 600 }}>Open the cash book</Link> : undefined}>Where the money went</Heading>
                <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
                  {e.cash_entries.map((c) => {
                    const out = c.amount_paise < 0; const box = c.account === "main" ? "safe" : "petty box";
                    return <MoneyRow key={c.id} out={out} icon={c.account === "main" ? <FaPiggyBank /> : <FaWallet />} title={out ? `Left the ${box}` : `Came back to the ${box}`} sub={`${c.reason} · ${when(c.created_at)}`} paise={Math.abs(c.amount_paise)} />;
                  })}
                  {e.drawer_entries.map((m) => {
                    const out = m.kind !== "paid_in";
                    return <MoneyRow key={m.id} out={out} icon={<FaCashRegister />} title={out ? `Left ${e.counter_name ?? "the counter"}'s drawer` : `Came back to ${e.counter_name ?? "the counter"}'s drawer`} sub={`${m.reason} · ${when(m.at)}`} paise={m.amount_paise} />;
                  })}
                </ul>
                {e.paid_from === "drawer" && <p className="mb-0 mt-3" style={{ fontSize: 13.5, color: COLOR.mute }}>Paid from {e.counter_name ? `${e.counter_name}'s drawer` : "a counter's drawer"}, so that counter&apos;s shift shows it as an expense.</p>}
              </Card>
            )}
            {!e.can.edit && !cancelled && (
              <div style={noteBox} role="status">{e.can.same_day ? "You can look at this expense but not change it." : "This expense is from an earlier day. Changing it would move the cash of that day, so only the owner can, and the correction goes into today's cash book."}</div>
            )}

            <Card>
              <Heading>Everything that happened to it</Heading>
              <ol className="list-unstyled mb-0 d-flex flex-column gap-3" style={{ position: "relative" }}>
                {[...e.history].reverse().map((h, i, all) => (
                  <li key={h.n} className="d-flex gap-3">
                    <div className="d-flex flex-column align-items-center flex-shrink-0">
                      <span aria-hidden="true" className="d-inline-flex align-items-center justify-content-center" style={{ width: 28, height: 28, borderRadius: 999, background: tint(h.action === "voided" ? COLOR.bad : h.action === "created" ? COLOR.good : "var(--accent)", 16), color: h.action === "voided" ? COLOR.bad : h.action === "created" ? COLOR.good : "var(--accent)" }}>{h.action === "voided" ? <FaBan size={12} /> : h.action === "edited" ? <FaPen size={11} /> : h.action === "file_added" ? <FaPlus size={11} /> : <FaCheckCircle size={13} />}</span>
                      {i < all.length - 1 && <span style={{ flex: 1, width: 2, background: COLOR.line, marginTop: 4 }} />}
                    </div>
                    <div style={{ minWidth: 0, paddingBottom: 4 }}>
                      <div className="d-flex flex-wrap gap-2 align-items-center"><Chip tone={ACTION_TONE[h.action] ?? "grey"}>{ACTION_TEXT[h.action]}</Chip><span style={{ fontSize: 14.5, fontWeight: 600 }}>{h.by_name ?? "Someone"}</span><span style={{ fontSize: 13, color: COLOR.mute }}>{when(h.at)}</span></div>
                      {h.reason && <div style={{ fontSize: 14, marginTop: 4 }}>Reason: {h.reason}</div>}
                      {changeLines(h.changes).map((l) => <div key={l} style={{ fontSize: 13.5, color: COLOR.mute, marginTop: 2 }}>{l}</div>)}
                    </div>
                  </li>
                ))}
              </ol>
              <p className="mt-3 mb-0" style={{ fontSize: 13, color: COLOR.mute }}>Nothing here can be changed or deleted afterwards.</p>
            </Card>
          </div>
        )}
      </SidePanel>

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
