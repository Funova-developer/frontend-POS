"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FaCashRegister, FaChevronDown, FaChevronUp, FaCreditCard, FaEllipsisH, FaFileAlt, FaFileInvoice, FaMobileAlt, FaPiggyBank, FaPlus, FaRegTimesCircle, FaUniversity, FaWallet } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import { makeCashApi, type Overview } from "../../lib/api/cashApi";
import type { BillType, Category, ExpenseApi, ExpenseDetail, ExpenseEdit, ExpenseIn, PaidFrom } from "../../lib/api/expenseApi";
import { todayYmd } from "../../lib/cashText";
import { BILL_ORDER, BILL_TEXT, dayLabel, GST_RATES, gstSplit, isCash, PAID_FROM_TEXT, problemsOf, type FormState } from "../../lib/expenseText";
import { formatBp, formatRupees, paiseToInput, percentToBp, rupeesToPaise } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import { RupeeInput } from "../cash/shared";
import Button from "../ui/Button";
import DatePicker from "../ui/DatePicker";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import BillPicker from "./BillPicker";
import { CategoryDialog } from "./CategoryDialogs";
import { errText, newKey } from "./shared";
import { cardStyle, Chip, COLOR, errorStyle, noteStyle, panel, Tab, tint, warnStyle } from "../cash/ui";

/** One step of the form: a number, a title, a line of help, then the fields. The steps are in the order a person thinks: what, how paid, bill. */
function Step({ n, title, hint, children, aside }: { n: number; title: string; hint?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section style={{ ...cardStyle, padding: "18px 20px" }}>
      <div className="d-flex align-items-start gap-3 mb-3">
        <span aria-hidden="true" className="d-inline-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 30, height: 30, borderRadius: 999, background: "var(--accent)", color: "var(--accent-contrast, #fff)", fontWeight: 700, fontSize: 14 }}>{n}</span>
        <div className="flex-grow-1" style={{ minWidth: 0 }}><div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.25 }}>{title}</div>{hint && <div style={{ fontSize: 13.5, color: COLOR.mute, marginTop: 2 }}>{hint}</div>}</div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A big tappable card: an icon, a title, a line under it. The chosen one has the accent border and a filled icon, not colour alone. */
function Pick({ on, icon, title, sub, onClick, disabled }: { on: boolean; icon: React.ReactNode; title: string; sub?: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="radio" aria-checked={on} disabled={disabled} onClick={onClick} className="text-start w-100 h-100 d-flex align-items-center gap-3"
      style={{ padding: "12px 14px", borderRadius: 14, color: "inherit", opacity: disabled ? 0.5 : 1, cursor: disabled ? "not-allowed" : "pointer",
        border: `1.5px solid ${on ? "var(--accent)" : COLOR.line}`, background: on ? tint("var(--accent)", 10) : "var(--bg-surface, transparent)" }}>
      <span aria-hidden="true" className="d-inline-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 38, height: 38, borderRadius: 12, background: on ? "var(--accent)" : tint("var(--accent)", 12), color: on ? "var(--accent-contrast, #fff)" : "var(--accent)" }}>{icon}</span>
      <span style={{ minWidth: 0 }}><span className="d-block" style={{ fontWeight: 700, fontSize: 14.5 }}>{title}</span>{sub && <span className="d-block" style={{ fontSize: 12.5, color: COLOR.mute }}>{sub}</span>}</span>
    </button>
  );
}

const PAY_ICON: Record<PaidFrom, React.ReactNode> = { main: <FaPiggyBank />, petty: <FaWallet />, drawer: <FaCashRegister />, upi: <FaMobileAlt />, card: <FaCreditCard />, bank: <FaUniversity />, other: <FaEllipsisH /> };
const PAY_NAME: Record<PaidFrom, string> = { main: "The safe", petty: "The petty box", drawer: "A counter's drawer", upi: "UPI", card: "Card", bank: "Bank or cheque", other: "Something else" };
const BILL_ICON: Record<BillType, React.ReactNode> = { none: <FaRegTimesCircle />, non_gst: <FaFileAlt />, gst: <FaFileInvoice /> };

const textOf = (p: number | null | undefined) => (p === null || p === undefined ? "" : paiseToInput(p));
type Tax = { rateMode: "rate" | "own"; rateBp: number | null; otherRate: string; interstate: boolean; taxable: string; cgst: string; sgst: string; igst: string };

/**
 * Write down an expense, or correct one of today. Only what the bill type needs is shown: no bill is just text, a bill with or without GST also takes its details and a photo.
 * Money paid in cash moves the cash book; UPI, card and bank do not.
 */
export default function ExpenseForm({ api, outletId, outletName, open, onClose, onSaved, editing, categories, canManageCategories, canBusiness, onCategoriesChanged, canSeeCash, canBackdate }: {
  api: ExpenseApi; outletId: string; outletName: string; open: boolean; onClose: () => void; onSaved: (e: ExpenseDetail) => void; editing: ExpenseDetail | null;
  categories: Category[]; canManageCategories: boolean; canBusiness: boolean; onCategoriesChanged: () => void; canSeeCash: boolean; canBackdate: boolean;
}) {
  const toast = useToast();
  const { busy, run } = useAction();
  const key = useRef(newKey());
  const today = todayYmd();
  const cashApi = useMemo(() => makeCashApi(outletId), [outletId]);
  const [cash, setCash] = useState<Overview | null>(null);

  const [categoryId, setCategoryId] = useState(""); const [amount, setAmount] = useState(""); const [description, setDescription] = useState("");
  const [paidTo, setPaidTo] = useState(""); const [paidFrom, setPaidFrom] = useState<PaidFrom>("main"); const [shiftId, setShiftId] = useState(""); const [reference, setReference] = useState("");
  const [bill, setBill] = useState<BillType>("none"); const [billNumber, setBillNumber] = useState(""); const [billDate, setBillDate] = useState(""); const [gstin, setGstin] = useState("");
  const [tax, setTax] = useState<Tax>({ rateMode: "rate", rateBp: null, otherRate: "", interstate: false, taxable: "", cgst: "", sgst: "", igst: "" });
  const [files, setFiles] = useState<File[]>([]);
  const [reason, setReason] = useState(""); const [expenseDate, setExpenseDate] = useState("");
  const [touched, setTouched] = useState(false); const [showDetails, setShowDetails] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newCat, setNewCat] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const isEdit = !!editing;

  // Fill the form each time it opens: empty for a new expense, the saved values for a correction.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      const e = editing;
      setCategoryId(e?.category_id ?? ""); setAmount(e ? paiseToInput(e.amount_paise) : ""); setDescription(e?.description ?? ""); setPaidTo(e?.paid_to ?? "");
      setPaidFrom(e?.paid_from ?? "main"); setShiftId(e?.shift_id ?? ""); setReference(e?.reference ?? ""); setBill(e?.bill_type ?? "none"); setBillNumber(e?.bill_number ?? "");
      setBillDate(e?.bill_date ?? ""); setGstin(e?.vendor_gstin ?? "");
      const typed = !!e && e.bill_type === "gst" && e.gst_rate_bp === null && e.taxable_paise !== null;
      setTax({ rateMode: typed ? "own" : "rate", rateBp: e?.gst_rate_bp ?? null, otherRate: e?.gst_rate_bp !== null && e?.gst_rate_bp !== undefined && !(GST_RATES as readonly number[]).includes(e.gst_rate_bp / 100) ? String(e.gst_rate_bp / 100) : "",
        interstate: (e?.igst_paise ?? 0) > 0, taxable: textOf(e?.taxable_paise), cgst: textOf(e?.cgst_paise), sgst: textOf(e?.sgst_paise), igst: textOf(e?.igst_paise) });
      setFiles([]); setReason(""); setExpenseDate(e?.expense_date ?? today); setShowDetails(!!e && e.bill_type !== "none" && !!(e.paid_to || e.bill_number || e.bill_date || e.vendor_gstin || e.gst_rate_bp !== null)); setTouched(false); setError(null); setProgress(null);
      key.current = newKey();
    }, 0);
    return () => clearTimeout(t);
  }, [open, editing, today]);

  // What the safe, the petty box and the open counters hold, so the person is told before the server has to refuse.
  useEffect(() => {
    if (!open || !canSeeCash) return;
    let live = true;
    cashApi.overview().then((o) => { if (live) setCash(o); }).catch(() => { if (live) setCash(null); });
    return () => { live = false; };
  }, [open, canSeeCash, cashApi]);

  const amountPaise = amount.trim() === "" ? null : rupeesToPaise(amount);
  const ownPaise = (t: string) => (t.trim() === "" ? null : rupeesToPaise(t));
  const state: FormState = {
    category_id: categoryId, amountPaise, description, paid_to: paidTo, paid_from: paidFrom, shift_id: shiftId, reference, bill_type: bill, bill_number: billNumber, bill_date: billDate, vendor_gstin: gstin,
    rateMode: tax.rateMode, rateBp: tax.rateBp, interstate: tax.interstate, taxable: ownPaise(tax.taxable), cgst: ownPaise(tax.cgst), sgst: ownPaise(tax.sgst), igst: ownPaise(tax.igst), today,
  };
  const problems = problemsOf(state);
  const split = bill === "gst" && tax.rateMode === "rate" && tax.rateBp !== null && amountPaise ? gstSplit(amountPaise, tax.rateBp, tax.interstate) : null;

  const petty = !!cash?.settings.petty_enabled;
  const balance = paidFrom === "main" ? cash?.main_paise : paidFrom === "petty" ? cash?.petty_paise : undefined;
  // A correction first gives back what the old version took from the same box.
  const giveBack = editing && editing.status === "posted" && editing.paid_from === paidFrom ? editing.amount_paise : 0;
  const available = balance === undefined ? undefined : balance + giveBack;
  const tooMuch = available !== undefined && amountPaise !== null && amountPaise > available;
  const pastDay = !!editing && !editing.can.same_day;

  const cashModes: PaidFrom[] = ["main", ...(petty ? (["petty"] as PaidFrom[]) : []), ...(cash && cash.drawers.length ? (["drawer"] as PaidFrom[]) : [])];
  const otherModes: PaidFrom[] = ["upi", "card", "bank", "other"];
  // an old expense may have been paid from a box that is not offered now: keep it visible so it is not changed by accident
  if (editing && !cashModes.includes(editing.paid_from) && isCash(editing.paid_from) && !cashModes.includes(paidFrom)) cashModes.push(editing.paid_from);

  const diff = (): ExpenseEdit | null => {
    if (!editing) return null;
    const d: Partial<ExpenseIn> = {};
    const e = editing;
    if (categoryId !== e.category_id) d.category_id = categoryId;
    if (amountPaise !== null && amountPaise !== e.amount_paise) d.amount_paise = amountPaise;
    if (description.trim() !== e.description) d.description = description.trim();
    if (paidTo.trim() !== (e.paid_to ?? "")) d.paid_to = paidTo.trim();
    if (paidFrom !== e.paid_from) d.paid_from = paidFrom;
    if (paidFrom === "drawer" && shiftId !== (e.shift_id ?? "")) d.shift_id = shiftId;
    if (reference.trim() !== (e.reference ?? "")) d.reference = reference.trim();
    if (bill !== e.bill_type) d.bill_type = bill;
    if (bill !== "none") {
      if (billNumber.trim() !== (e.bill_number ?? "")) d.bill_number = billNumber.trim();
      if (billDate && billDate !== (e.bill_date ?? "")) d.bill_date = billDate;
    }
    if (bill === "gst") {
      if (gstin.trim().toUpperCase() !== (e.vendor_gstin ?? "")) d.vendor_gstin = gstin.trim().toUpperCase();
      const was = { cgst: e.cgst_paise, sgst: e.sgst_paise, igst: e.igst_paise, taxable: e.taxable_paise };
      if (tax.rateMode === "rate") {
        if (tax.rateBp !== e.gst_rate_bp || tax.interstate !== (e.igst_paise ?? 0) > 0 || d.amount_paise !== undefined || e.bill_type !== "gst") { d.gst_rate_bp = tax.rateBp ?? undefined; d.interstate = tax.interstate; }
      } else if (d.amount_paise !== undefined || state.taxable !== was.taxable || (state.cgst ?? 0) !== (was.cgst ?? 0) || (state.sgst ?? 0) !== (was.sgst ?? 0) || (state.igst ?? 0) !== (was.igst ?? 0)) {
        d.taxable_paise = state.taxable ?? 0; d.cgst_paise = state.cgst ?? 0; d.sgst_paise = state.sgst ?? 0; d.igst_paise = state.igst ?? 0;
      }
    }
    return Object.keys(d).length ? { ...d, reason: reason.trim(), expected_revision: e.revision } : null;
  };
  const changes = isEdit ? diff() : null;
  const reasonOk = reason.trim().length >= 3;

  const canSave = !busy && Object.keys(problems).length === 0 && !tooMuch && (!isEdit || (!!changes && reasonOk));
  const shown = (k: keyof typeof problems) => (touched ? problems[k] ?? null : null);

  const submit = async () => {
    setTouched(true); setError(null);
    if (Object.keys(problems).length || tooMuch || (isEdit && (!changes || !reasonOk))) return;
    const paise = amountPaise as number;
    let result: ExpenseDetail | undefined;
    if (editing && changes) {
      result = await run(() => api.edit(editing.id, changes), { silent: true, onError: (_m, e) => setError(errText(e)) });
    } else {
      const body: ExpenseIn = { category_id: categoryId, amount_paise: paise, description: description.trim(), paid_from: paidFrom, bill_type: bill };
      if (paidTo.trim()) body.paid_to = paidTo.trim();
      if (paidFrom === "drawer") body.shift_id = shiftId;
      if (reference.trim()) body.reference = reference.trim();
      if (bill !== "none") { if (billNumber.trim()) body.bill_number = billNumber.trim(); if (billDate) body.bill_date = billDate; }
      if (bill === "gst") {
        if (gstin.trim()) body.vendor_gstin = gstin.trim().toUpperCase();
        if (tax.rateMode === "rate") { if (tax.rateBp !== null) { body.gst_rate_bp = tax.rateBp; body.interstate = tax.interstate; } }
        else if (state.taxable !== null || state.cgst !== null || state.sgst !== null || state.igst !== null) { body.taxable_paise = state.taxable ?? 0; body.cgst_paise = state.cgst ?? 0; body.sgst_paise = state.sgst ?? 0; body.igst_paise = state.igst ?? 0; }
      }
      if (canBackdate && !isCash(paidFrom) && expenseDate && expenseDate !== today) body.expense_date = expenseDate;
      result = await run(() => api.create(body, key.current), { silent: true, onError: (_m, e) => setError(errText(e)) });
      if (result && bill !== "none" && files.length) {
        let failed = 0; let last = result;
        for (let i = 0; i < files.length; i++) {
          setProgress(`Sending bill ${i + 1} of ${files.length}...`);
          try { last = await api.addFile(result.id, files[i], files[i].name); } catch { failed++; }
        }
        setProgress(null); result = last;
        if (failed) toast.warning(`The expense is saved, but ${failed} bill file${failed === 1 ? "" : "s"} could not be sent. Open the expense and add ${failed === 1 ? "it" : "them"} again.`);
      }
    }
    if (result) { key.current = newKey(); toast.success(isEdit ? "Expense corrected" : `Expense ${result.label} saved`); onSaved(result); }
  };

  const catOptions = categories.filter((c) => c.is_active || c.id === editing?.category_id).map((c) => ({ value: c.id, label: c.name, description: c.group_name ?? undefined }));
  const groups = [...new Set(categories.map((c) => c.group_name).filter((g): g is string => !!g))];
  const drawerOptions = (cash?.drawers ?? []).map((d) => ({ value: d.shift_id, label: `${d.register_name}${d.cashier_name ? ` · ${d.cashier_name}` : ""}`, description: "Shift open now" }));
  if (editing?.shift_id && !drawerOptions.some((o) => o.value === editing.shift_id)) drawerOptions.push({ value: editing.shift_id, label: "The counter that paid", description: "Shift may be closed" });

  const canPickDate = canBackdate && !isEdit && !isCash(paidFrom);
  const boxName = paidFrom === "main" ? "safe" : "petty box";
  const hasBill = bill !== "none";
  const detailsCount = [paidTo, billNumber, billDate, gstin].filter((v) => v.trim() !== "").length + (tax.rateBp !== null ? 1 : 0);

  return (
    <>
      <Modal open={open && !newCat} onClose={onClose} size="xl" dismissible={!busy} dirty={!isEdit ? (amount !== "" || description !== "" || files.length > 0) : !!changes}
        title={isEdit ? `Correct ${editing?.label}` : "New expense"}
        description={isEdit ? (pastDay ? `This expense is from ${dayLabel(editing?.expense_date)}. Only you, as the owner, can change it. The money moves in today's cash book, and the old day stays as it was.` : "Change what is wrong. The first version stays in the history with your reason.")
          : `At ${outletName}`}
        footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={busy || (touched && !canSave)}>{isEdit ? "Save correction" : amountPaise ? `Save expense · ${formatRupees(amountPaise)}` : "Save expense"}</Button></>}>
        <form className="d-flex flex-column gap-3" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
          {error && <div role="alert" style={errorStyle}>{error}</div>}
          {progress && <div role="status" style={{ ...noteStyle, padding: "10px 14px", fontSize: 14 }}>{progress}</div>}

          <Step n={1} title="What was it" hint="The amount, what it was for, and which category it belongs to.">
            <div className="row g-3">
              <div className="col-12 col-md-5">
                <FormField label="Amount paid" required error={shown("amount") ?? (amount.trim() !== "" && amountPaise === null ? "Type an amount like 500 or 250.50" : null)} hint={bill === "gst" ? "The full amount, with tax." : undefined}>
                  {(p) => <RupeeInput {...p} value={amount} onChange={setAmount} invalid={amount.trim() !== "" && amountPaise === null} autoFocus={!isEdit} />}
                </FormField>
              </div>
              <div className="col-12 col-md-7">
                <FormField label="Category" required error={shown("category_id")}>
                  {(p) => <Select id={p.id} value={categoryId} onValueChange={setCategoryId} options={catOptions} placeholder={catOptions.length ? "Choose a category" : "No category yet"} aria-label="Category" aria-invalid={p["aria-invalid"]} aria-describedby={p["aria-describedby"]} />}
                </FormField>
                {canManageCategories && <button type="button" className="btn-link p-0 mt-1 d-inline-flex align-items-center gap-1 border-0 bg-transparent fw-semibold" style={{ fontSize: 13, color: "var(--accent)" }} onClick={() => setNewCat(true)}><FaPlus size={10} aria-hidden="true" />Make a new category</button>}
                {!catOptions.length && !canManageCategories && <div style={{ fontSize: 13, color: COLOR.mute }} className="mt-1">Ask your manager to add categories first.</div>}
              </div>
              <div className="col-12">
                <FormField label="What was it for" required error={shown("description")} hint="For example: Gas cylinders, 2 pieces · Vegetables for the week · Salary of Ravi, December">
                  {(p) => <input {...p} className="fv-input" value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} />}
                </FormField>
              </div>
              {!hasBill && (
                <div className="col-12 col-md-7">
                  <FormField label="Paid to" optional hint="The shop, the supplier or the person.">{(p) => <input {...p} className="fv-input" value={paidTo} maxLength={150} onChange={(e) => setPaidTo(e.target.value)} />}</FormField>
                </div>
              )}
              <div className="col-12 col-md-5">
                <FormField label="Date of the expense" hint={canPickDate ? "Today unless it was forgotten earlier." : isCash(paidFrom) && !isEdit ? "Cash is always written on today's date, so a closed day never changes." : undefined}>
                  {(p) => canPickDate
                    ? <DatePicker id={p.id} value={expenseDate} max={today} onChange={(v) => setExpenseDate(v || today)} aria-label="Date of the expense" />
                    : <div><Chip tone="grey" size="md">{isEdit ? dayLabel(editing?.expense_date) : `Today · ${dayLabel(today)}`}</Chip></div>}
                </FormField>
              </div>
            </div>
          </Step>

          <Step n={2} title="How was it paid" hint={PAID_FROM_TEXT[paidFrom].help}>
            <div className="d-flex flex-column gap-3" role="radiogroup" aria-label="How it was paid">
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: COLOR.mute, marginBottom: 6 }}>Cash. It also goes into the cash book.</div>
                <div className="row g-2">
                  {cashModes.map((m) => {
                    const bal = m === "main" ? cash?.main_paise : m === "petty" ? cash?.petty_paise : undefined;
                    return <div key={m} className="col-12 col-md-4"><Pick on={paidFrom === m} onClick={() => setPaidFrom(m)} icon={PAY_ICON[m]} title={PAY_NAME[m]}
                      sub={bal !== undefined ? `${formatRupees(bal)} in it` : m === "drawer" ? `${cash?.drawers.length ?? 0} open now` : undefined} /></div>;
                  })}
                </div>
                {!cash && canSeeCash === false && isCash(paidFrom) && <p style={{ fontSize: 13, color: COLOR.mute }} className="mt-2 mb-0">You cannot see the cash book, so only the safe is offered.</p>}
                {available !== undefined && <p className="mt-2 mb-0" style={{ fontSize: 13.5, fontWeight: tooMuch ? 600 : 400, color: tooMuch ? COLOR.bad : COLOR.mute }} role={tooMuch ? "alert" : undefined}>
                  {tooMuch ? `There is only ${formatRupees(available)} in the ${boxName}. Put cash in first, or choose another way to pay.` : `After this, the ${boxName} will have ${formatRupees(available - (amountPaise ?? 0))}.`}</p>}
                {paidFrom === "drawer" && (
                  <div className="mt-2" style={{ maxWidth: 420 }}>
                    <FormField label="Which counter's drawer" required error={shown("shift_id")}>
                      {(p) => <Select id={p.id} value={shiftId} onValueChange={setShiftId} options={drawerOptions} placeholder="Choose a counter" aria-label="Counter" aria-invalid={p["aria-invalid"]} aria-describedby={p["aria-describedby"]} />}
                    </FormField>
                  </div>
                )}
              </div>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: COLOR.mute, marginBottom: 6 }}>Not cash. The cash book is not touched.</div>
                <div className="d-flex flex-wrap gap-2">{otherModes.map((m) => <Tab key={m} on={paidFrom === m} onClick={() => setPaidFrom(m)}>{PAY_NAME[m]}</Tab>)}</div>
                {!isCash(paidFrom) && (
                  <div className="mt-3" style={{ maxWidth: 420 }}><FormField label="Payment reference" optional hint="The UPI or transaction number, or the cheque number.">{(p) => <input {...p} className="fv-input" value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />}</FormField></div>
                )}
              </div>
            </div>
          </Step>

          <Step n={3} title="Is there a bill" hint={BILL_TEXT[bill].help}>
            <div className="row g-2" role="radiogroup" aria-label="Bill">
              {BILL_ORDER.map((b) => <div key={b} className="col-12 col-md-4"><Pick on={bill === b} onClick={() => setBill(b)} icon={BILL_ICON[b]} title={BILL_TEXT[b].title} sub={b === "none" ? "Tea, a small shop, a tip" : b === "non_gst" ? "A paper bill with no GST" : "A tax invoice"} /></div>)}
            </div>

            {hasBill && !isEdit && (
              <div className="mt-3">
                <BillPicker files={files} onChange={setFiles} disabled={busy} />
                <p className="mb-0 mt-2" style={{ fontSize: 13, color: COLOR.mute }}>{bill === "gst" ? "The photo is enough. You do not have to fill the details below, you can add them later from the expense." : "You can also add the photo later from the expense."}</p>
              </div>
            )}
            {!hasBill && !isEdit && <p className="mt-3 mb-0" style={{ fontSize: 13, color: COLOR.mute }}>No photo is asked for. If there is a paper bill, choose &quot;Bill without GST&quot; or &quot;GST bill&quot; above and add it.</p>}
            {isEdit && editing && editing.files_count > 0 && bill === "none" && <div className="mt-2" style={warnStyle}>This expense has bill photos, so it cannot become &quot;No bill&quot;.</div>}

            {hasBill && (
              <div className="mt-3" style={{ ...panel, padding: 0, overflow: "hidden" }}>
                <button type="button" onClick={() => setShowDetails((v) => !v)} aria-expanded={showDetails} className="w-100 d-flex align-items-center gap-2 border-0 bg-transparent text-start" style={{ padding: "12px 16px", color: "inherit" }}>
                  <span style={{ fontWeight: 700, fontSize: 14.5 }}>Bill details</span><Chip tone="grey">Optional</Chip>
                  {detailsCount > 0 && <span style={{ fontSize: 13, color: COLOR.mute }}>{detailsCount} filled</span>}
                  <span className="ms-auto" style={{ color: COLOR.mute }}>{showDetails ? <FaChevronUp size={12} /> : <FaChevronDown size={12} />}</span>
                </button>
                {showDetails && (
                  <div style={{ padding: "4px 16px 16px", borderTop: `1px solid ${COLOR.line}` }} className="d-flex flex-column gap-3 pt-3">
                    <div className="row g-3">
                      <div className="col-12 col-md-6"><FormField label={bill === "gst" ? "Seller" : "Paid to"} optional>{(p) => <input {...p} className="fv-input" value={paidTo} maxLength={150} onChange={(e) => setPaidTo(e.target.value)} placeholder={bill === "gst" ? "Name on the bill" : "Shop or supplier"} />}</FormField></div>
                      <div className="col-6 col-md-3"><FormField label="Bill number" optional>{(p) => <input {...p} className="fv-input" value={billNumber} maxLength={60} onChange={(e) => setBillNumber(e.target.value)} />}</FormField></div>
                      <div className="col-6 col-md-3"><FormField label="Bill date" optional error={shown("bill_date")}>{(p) => <DatePicker id={p.id} value={billDate} max={today} onChange={setBillDate} clearable aria-label="Bill date" />}</FormField></div>
                    </div>
                    {bill === "gst" && (
                      <>
                        <div className="row g-3"><div className="col-12 col-md-6"><FormField label="Seller's GSTIN" optional error={shown("vendor_gstin")} hint="15 letters and digits. It is checked.">{(p) => <input {...p} className="fv-input text-uppercase" value={gstin} maxLength={15} autoCapitalize="characters" onChange={(e) => setGstin(e.target.value.toUpperCase())} style={{ letterSpacing: "0.04em" }} />}</FormField></div></div>
                        <div>
                          <div className="d-flex flex-wrap align-items-center gap-2 mb-2"><span style={{ fontWeight: 600, fontSize: 14 }}>GST on the bill</span><Chip tone="grey">Optional</Chip>
                            {!isEdit && <button type="button" className="btn-link p-0 border-0 bg-transparent fw-semibold" style={{ fontSize: 13, color: "var(--accent)" }} onClick={() => setTax((t) => ({ ...t, rateMode: t.rateMode === "rate" ? "own" : "rate" }))}>{tax.rateMode === "rate" ? "I will type the tax from the bill" : "Work the tax out from the rate"}</button>}
                          </div>
                          {tax.rateMode === "rate" ? (
                            <>
                              <div className="d-flex flex-wrap gap-2 align-items-center" role="radiogroup" aria-label="GST rate">
                                {GST_RATES.map((r) => <Tab key={r} on={tax.rateBp === r * 100} onClick={() => setTax((t) => ({ ...t, rateBp: t.rateBp === r * 100 ? null : r * 100, otherRate: "" }))}>{r}%</Tab>)}
                                <input className="fv-input" style={{ width: 96 }} inputMode="decimal" placeholder="Other %" aria-label="Another GST rate in percent" value={tax.otherRate}
                                  onChange={(e) => { const v = e.target.value; const bp = v.trim() === "" ? null : percentToBp(v); setTax((t) => ({ ...t, otherRate: v, rateBp: bp })); }} />
                              </div>
                              <label className="d-flex align-items-center gap-2 mt-2" style={{ fontSize: 14 }}><input type="checkbox" checked={tax.interstate} onChange={(e) => setTax((t) => ({ ...t, interstate: e.target.checked }))} />The seller is in another state (IGST instead of CGST + SGST)</label>
                              {split && (
                                <dl className="p-3 mt-2 mb-0 row g-1" style={{ ...panel, fontSize: 14 }} aria-label="How the bill splits">
                                  <dt className="col-7 fw-normal text-secondary">Value before tax</dt><dd className="col-5 text-end mb-0">{formatRupees(split.taxable_paise)}</dd>
                                  {tax.interstate ? <><dt className="col-7 fw-normal text-secondary">IGST {formatBp(tax.rateBp)}</dt><dd className="col-5 text-end mb-0">{formatRupees(split.igst_paise)}</dd></> : <>
                                    <dt className="col-7 fw-normal text-secondary">CGST {formatBp((tax.rateBp ?? 0) / 2)}</dt><dd className="col-5 text-end mb-0">{formatRupees(split.cgst_paise)}</dd>
                                    <dt className="col-7 fw-normal text-secondary">SGST {formatBp((tax.rateBp ?? 0) / 2)}</dt><dd className="col-5 text-end mb-0">{formatRupees(split.sgst_paise)}</dd></>}
                                  <dt className="col-7 fw-semibold">Amount on the bill</dt><dd className="col-5 text-end mb-0 fw-semibold">{formatRupees(amountPaise)}</dd>
                                </dl>
                              )}
                            </>
                          ) : (
                            <div className="row g-2">
                              {([["taxable", "Value before tax"], ["cgst", "CGST"], ["sgst", "SGST"], ["igst", "IGST"]] as const).map(([k, label]) => (
                                <div key={k} className="col-6 col-md-3"><FormField label={label} optional>{(p) => <RupeeInput {...p} value={tax[k]} onChange={(v) => setTax((t) => ({ ...t, [k]: v }))} invalid={tax[k].trim() !== "" && rupeesToPaise(tax[k]) === null} />}</FormField></div>
                              ))}
                              <div className="col-12">{shown("split") ? <div style={{ fontSize: 13, color: COLOR.bad }} role="alert">{shown("split")}</div> : <div style={{ fontSize: 13, color: COLOR.mute }}>If you write the tax, the value and the tax must add up to the amount of the bill.</div>}</div>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </Step>

          {isEdit && (
            <Step n={4} title="Why are you correcting it" hint="It stays in the history of this expense.">
              <FormField label="Reason" required error={touched && !reasonOk ? "Write why, at least 3 letters." : touched && !changes ? "You have not changed anything." : null}>
                {(p) => <input {...p} className="fv-input" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="For example: typed the wrong amount" />}
              </FormField>
            </Step>
          )}
        </form>
      </Modal>
      <CategoryDialog api={api} open={newCat} editing={null} onClose={() => setNewCat(false)} canBusiness={canBusiness} outletName={outletName} groups={groups}
        onSaved={(c) => { setNewCat(false); onCategoriesChanged(); setCategoryId(c.id); toast.success(`${c.name} is ready to use`); }} />
    </>
  );
}
