"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FaCheckCircle, FaPlus } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import { makeCashApi, type Overview } from "../../lib/api/cashApi";
import type { BillType, Category, ExpenseApi, ExpenseDetail, ExpenseEdit, ExpenseIn, PaidFrom } from "../../lib/api/expenseApi";
import { todayYmd } from "../../lib/cashText";
import { BILL_ORDER, BILL_TEXT, dayLabel, GST_RATES, gstSplit, isCash, PAID_FROM_TEXT, problemsOf, type FormState } from "../../lib/expenseText";
import { formatBp, formatRupees, paiseToInput, percentToBp, rupeesToPaise } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import { RupeeInput } from "../cash/shared";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import BillPicker from "./BillPicker";
import { CategoryDialog } from "./CategoryDialogs";
import { errText, newKey } from "./shared";

const Heading = ({ children, hint }: { children: React.ReactNode; hint?: string }) => (
  <div className="mb-2"><div className="text-uppercase fw-semibold text-secondary" style={{ fontSize: "0.72rem", letterSpacing: "0.06em" }}>{children}</div>{hint && <div className="text-secondary" style={{ fontSize: "0.8rem" }}>{hint}</div>}</div>
);

/** A big tappable choice. `selected` is shown with the accent colour and a tick, never by colour alone. */
function Choice({ selected, title, help, onClick, disabled }: { selected: boolean; title: string; help?: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="radio" aria-checked={selected} disabled={disabled} onClick={onClick} className="text-start w-100 rounded-3 p-2 px-3 h-100"
      style={{ border: `1.5px solid ${selected ? "var(--accent)" : "var(--border-color)"}`, background: selected ? "var(--accent-soft)" : "transparent", color: "inherit", opacity: disabled ? 0.5 : 1 }}>
      <span className="d-flex align-items-center gap-2 fw-semibold" style={{ fontSize: "0.9rem" }}>{selected && <FaCheckCircle style={{ color: "var(--accent)" }} aria-hidden="true" />}{title}</span>
      {help && <span className="d-block text-secondary" style={{ fontSize: "0.76rem" }}>{help}</span>}
    </button>
  );
}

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
  const [touched, setTouched] = useState(false);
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
      const typed = !!e && e.bill_type === "gst" && e.gst_rate_bp === null;
      setTax({ rateMode: typed ? "own" : "rate", rateBp: e?.gst_rate_bp ?? null, otherRate: e?.gst_rate_bp !== null && e?.gst_rate_bp !== undefined && !(GST_RATES as readonly number[]).includes(e.gst_rate_bp / 100) ? String(e.gst_rate_bp / 100) : "",
        interstate: (e?.igst_paise ?? 0) > 0, taxable: textOf(e?.taxable_paise), cgst: textOf(e?.cgst_paise), sgst: textOf(e?.sgst_paise), igst: textOf(e?.igst_paise) });
      setFiles([]); setReason(""); setExpenseDate(""); setTouched(false); setError(null); setProgress(null);
      key.current = newKey();
    }, 0);
    return () => clearTimeout(t);
  }, [open, editing]);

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
        if (tax.rateMode === "rate") { body.gst_rate_bp = tax.rateBp as number; body.interstate = tax.interstate; }
        else { body.taxable_paise = state.taxable ?? 0; body.cgst_paise = state.cgst ?? 0; body.sgst_paise = state.sgst ?? 0; body.igst_paise = state.igst ?? 0; }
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

  return (
    <>
      <Modal open={open && !newCat} onClose={onClose} size="lg" dismissible={!busy} dirty={!isEdit ? (amount !== "" || description !== "" || files.length > 0) : !!changes}
        title={isEdit ? `Correct ${editing?.label}` : "New expense"}
        description={isEdit ? (pastDay ? `This expense is from ${dayLabel(editing?.expense_date)}. Only you, as the owner, can change it. The money moves in today's cash book, and the old day stays as it was.` : "Change what is wrong. The first version stays in the history with your reason.")
          : `At ${outletName}. It is written down for today.`}
        footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={busy || (touched && !canSave)}>{isEdit ? "Save correction" : "Save expense"}</Button></>}>
        <form className="d-flex flex-column gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
          {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.86rem" }}>{error}</div>}
          {progress && <div className="alert alert-info py-2 px-3 mb-0" role="status" style={{ fontSize: "0.86rem" }}>{progress}</div>}

          <section>
            <Heading>What was it</Heading>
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
                {canManageCategories && (
                  <button
                    type="button"
                    className="btn btn-link p-0 mt-1 d-inline-flex align-items-center gap-1 text-decoration-none fw-semibold"
                    style={{ fontSize: "0.82rem", color: "var(--accent)" }}
                    onClick={() => setNewCat(true)}
                  >
                    <FaPlus size={10} aria-hidden="true" />
                    <span>Make a new category</span>
                  </button>
                )}
                {!catOptions.length && !canManageCategories && <div className="text-secondary mt-1" style={{ fontSize: "0.8rem" }}>Ask your manager to add categories first.</div>}
              </div>
              <div className="col-12">
                <FormField label="What was it for" required error={shown("description")} hint="For example: Gas cylinders, 2 pieces · Vegetables for the week · Salary of Ravi, December">
                  {(p) => <input {...p} className="fv-input" value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} />}
                </FormField>
              </div>
              {bill === "none" && (
                <div className="col-12 col-md-6">
                  <FormField label="Paid to" optional hint="The shop, the supplier or the person.">{(p) => <input {...p} className="fv-input" value={paidTo} maxLength={150} onChange={(e) => setPaidTo(e.target.value)} />}</FormField>
                </div>
              )}
            </div>
          </section>

          <section>
            <Heading hint={PAID_FROM_TEXT[paidFrom].help}>How was it paid</Heading>
            <div role="radiogroup" aria-label="How it was paid" className="d-flex flex-column gap-2">
              <div className="d-flex flex-wrap gap-2 align-items-center"><span className="text-secondary" style={{ fontSize: "0.76rem", width: 74 }}>Cash</span>
                {cashModes.map((m) => <button key={m} type="button" role="radio" aria-checked={paidFrom === m} className={`pos-pill ${paidFrom === m ? "active" : ""}`} onClick={() => setPaidFrom(m)}>{PAID_FROM_TEXT[m].title.replace("Cash from ", "").replace(/^the /, "The ").replace("a counter's drawer", "A counter's drawer")}</button>)}
              </div>
              <div className="d-flex flex-wrap gap-2 align-items-center"><span className="text-secondary" style={{ fontSize: "0.76rem", width: 74 }}>Not cash</span>
                {otherModes.map((m) => <button key={m} type="button" role="radio" aria-checked={paidFrom === m} className={`pos-pill ${paidFrom === m ? "active" : ""}`} onClick={() => setPaidFrom(m)}>{PAID_FROM_TEXT[m].title}</button>)}
              </div>
            </div>
            {!cash && canSeeCash === false && isCash(paidFrom) && <p className="text-secondary mt-2 mb-0" style={{ fontSize: "0.8rem" }}>You cannot see the cash book, so only the safe is offered.</p>}
            {available !== undefined && <p className={`mt-2 mb-0 ${tooMuch ? "text-danger fw-semibold" : "text-secondary"}`} style={{ fontSize: "0.84rem" }} role={tooMuch ? "alert" : undefined}>
              {tooMuch ? `There is only ${formatRupees(available)} in the ${paidFrom === "main" ? "safe" : "petty box"}. Put cash in first, or choose another way to pay.` : `The ${paidFrom === "main" ? "safe" : "petty box"} has ${formatRupees(balance)} now.`}</p>}
            {paidFrom === "drawer" && (
              <div className="mt-2" style={{ maxWidth: 420 }}>
                <FormField label="Which counter's drawer" required error={shown("shift_id")}>
                  {(p) => <Select id={p.id} value={shiftId} onValueChange={setShiftId} options={drawerOptions} placeholder="Choose a counter" aria-label="Counter" aria-invalid={p["aria-invalid"]} aria-describedby={p["aria-describedby"]} />}
                </FormField>
              </div>
            )}
            {!isCash(paidFrom) && (
              <div className="row g-3 mt-0">
                <div className="col-12 col-md-6"><FormField label="Payment reference" optional hint="The UPI or transaction number, or the cheque number.">{(p) => <input {...p} className="fv-input" value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />}</FormField></div>
                {canBackdate && !isEdit && <div className="col-12 col-md-6"><FormField label="Date of the expense" optional hint="Only for one that was forgotten. Leave empty for today."><>{/* the owner may write an earlier day for a payment that did not touch the cash book */}<input type="date" className="fv-input" value={expenseDate} max={today} onChange={(e) => setExpenseDate(e.target.value)} /></></FormField></div>}
              </div>
            )}
          </section>

          <section>
            <Heading hint={BILL_TEXT[bill].help}>Is there a bill</Heading>
            <div className="row g-2" role="radiogroup" aria-label="Bill">
              {BILL_ORDER.map((b) => <div key={b} className="col-12 col-md-4"><Choice selected={bill === b} title={BILL_TEXT[b].title} onClick={() => setBill(b)} /></div>)}
            </div>

            {bill !== "none" && (
              <div className="row g-3 mt-1">
                <div className="col-12 col-md-6"><FormField label={bill === "gst" ? "Seller" : "Paid to"} required={bill === "gst"} optional={bill !== "gst"} error={shown("paid_to")}>{(p) => <input {...p} className="fv-input" value={paidTo} maxLength={150} onChange={(e) => setPaidTo(e.target.value)} placeholder={bill === "gst" ? "Name on the bill" : "Shop or supplier"} />}</FormField></div>
                <div className="col-6 col-md-3"><FormField label="Bill number" required={bill === "gst"} optional={bill !== "gst"} error={shown("bill_number")}>{(p) => <input {...p} className="fv-input" value={billNumber} maxLength={60} onChange={(e) => setBillNumber(e.target.value)} />}</FormField></div>
                <div className="col-6 col-md-3"><FormField label="Bill date" required={bill === "gst"} optional={bill !== "gst"} error={shown("bill_date")}>{(p) => <input {...p} type="date" className="fv-input" value={billDate} max={today} onChange={(e) => setBillDate(e.target.value)} />}</FormField></div>
              </div>
            )}

            {bill === "gst" && (
              <div className="mt-3 d-flex flex-column gap-3">
                <div className="row g-3">
                  <div className="col-12 col-md-6"><FormField label="Seller's GSTIN" optional error={shown("vendor_gstin")} hint="15 letters and digits. It is checked.">{(p) => <input {...p} className="fv-input text-uppercase" value={gstin} maxLength={15} autoCapitalize="characters" onChange={(e) => setGstin(e.target.value.toUpperCase())} style={{ letterSpacing: "0.04em" }} />}</FormField></div>
                </div>
                <div>
                  <div className="d-flex flex-wrap align-items-center gap-2 mb-1"><span className="fw-semibold" style={{ fontSize: "0.85rem" }}>GST on the bill</span>
                    {!isEdit && <button type="button" className="btn btn-link p-0" style={{ fontSize: "0.8rem" }} onClick={() => setTax((t) => ({ ...t, rateMode: t.rateMode === "rate" ? "own" : "rate" }))}>{tax.rateMode === "rate" ? "I will type the tax from the bill" : "Work the tax out from the rate"}</button>}
                  </div>
                  {tax.rateMode === "rate" ? (
                    <>
                      <div className="d-flex flex-wrap gap-2 align-items-center" role="radiogroup" aria-label="GST rate">
                        {GST_RATES.map((r) => <button key={r} type="button" role="radio" aria-checked={tax.rateBp === r * 100} className={`pos-pill ${tax.rateBp === r * 100 ? "active" : ""}`} onClick={() => setTax((t) => ({ ...t, rateBp: r * 100, otherRate: "" }))}>{r}%</button>)}
                        <span className="d-inline-flex align-items-center gap-1"><input className="fv-input" style={{ width: 84 }} inputMode="decimal" placeholder="Other %" aria-label="Another GST rate in percent" value={tax.otherRate}
                          onChange={(e) => { const v = e.target.value; const bp = v.trim() === "" ? null : percentToBp(v); setTax((t) => ({ ...t, otherRate: v, rateBp: bp })); }} /></span>
                      </div>
                      {shown("rate") && <div className="text-danger mt-1" style={{ fontSize: "0.8rem" }}>{shown("rate")}</div>}
                      <label className="d-flex align-items-center gap-2 mt-2" style={{ fontSize: "0.85rem" }}><input type="checkbox" checked={tax.interstate} onChange={(e) => setTax((t) => ({ ...t, interstate: e.target.checked }))} />The seller is in another state (IGST instead of CGST + SGST)</label>
                      {split && (
                        <dl className="pos-surface-muted rounded-3 p-3 mt-2 mb-0 row g-1" style={{ fontSize: "0.86rem" }} aria-label="How the bill splits">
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
                        <div key={k} className="col-6 col-md-3"><FormField label={label} optional={k !== "taxable"} required={k === "taxable"}>{(p) => <RupeeInput {...p} value={tax[k]} onChange={(v) => setTax((t) => ({ ...t, [k]: v }))} invalid={tax[k].trim() !== "" && rupeesToPaise(tax[k]) === null} />}</FormField></div>
                      ))}
                      <div className="col-12">{shown("split") ? <div className="text-danger" style={{ fontSize: "0.82rem" }} role="alert">{shown("split")}</div> : <div className="text-secondary" style={{ fontSize: "0.8rem" }}>The value and the tax must add up to the amount of the bill.</div>}</div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {bill !== "none" && !isEdit && (
              <div className="mt-3"><Heading hint="You can also add it later from the expense.">Photo or PDF of the bill</Heading><BillPicker files={files} onChange={setFiles} disabled={busy} /></div>
            )}
            {bill === "none" && !isEdit && <p className="text-secondary mt-2 mb-0" style={{ fontSize: "0.8rem" }}>No photo is asked for. If there is a paper bill, choose &quot;Bill without GST&quot; or &quot;GST bill&quot; above to add it.</p>}
            {isEdit && editing && editing.files_count > 0 && bill === "none" && <div className="alert alert-warning py-2 px-3 mt-2 mb-0" style={{ fontSize: "0.82rem" }}>This expense has bill photos, so it cannot become &quot;No bill&quot;.</div>}
          </section>

          {isEdit && (
            <section>
              <Heading>Why are you correcting it</Heading>
              <FormField label="Reason" required error={touched && !reasonOk ? "Write why, at least 3 letters." : touched && !changes ? "You have not changed anything." : null} hint="It stays in the history of this expense.">
                {(p) => <input {...p} className="fv-input" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="For example: typed the wrong amount" />}
              </FormField>
            </section>
          )}
        </form>
      </Modal>
      <CategoryDialog api={api} open={newCat} editing={null} onClose={() => setNewCat(false)} canBusiness={canBusiness} outletName={outletName} groups={groups}
        onSaved={(c) => { setNewCat(false); onCategoriesChanged(); setCategoryId(c.id); toast.success(`${c.name} is ready to use`); }} />
    </>
  );
}
