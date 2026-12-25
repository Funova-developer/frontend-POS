"use client";

import { useEffect, useState } from "react";
import type { Account, CashApi } from "../../lib/api/cashApi";
import { ACCOUNT_NAME } from "../../lib/cashText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import { accountOptions, errText, RupeeInput, useActionKey, useRupees } from "./shared";

export type MoneyMode = "add" | "takeOut" | "bank" | "transfer" | "adjust";

const COPY: Record<MoneyMode, { title: string; description: string; button: string; reasonLabel: string; reasonHint: string }> = {
  add: { title: "Add cash", description: "Cash that came into the outlet and goes into the box: the owner brings money, change from the bank, a loan.", button: "Add cash", reasonLabel: "Where did it come from?", reasonHint: "For example: owner brought change, loan from a friend." },
  takeOut: { title: "Take cash out", description: "Cash that leaves the box for something that is not a shift or the bank: a payment to a supplier, a salary advance.", button: "Take out", reasonLabel: "Where is it going?", reasonHint: "For example: paid the vegetable seller, advance to a cook." },
  bank: { title: "Bank", description: "Move cash between the box and the bank.", button: "Save", reasonLabel: "Note", reasonHint: "For example: deposited the weekend's takings." },
  transfer: { title: "Move between the safe and the petty box", description: "Nothing is added or lost, cash only changes box.", button: "Move cash", reasonLabel: "Why?", reasonHint: "For example: topped up the petty box for the week." },
  adjust: { title: "Correct a balance", description: "Only for a mistake that cannot be fixed any other way. The correction is kept in the history with your reason, and it cannot be deleted.", button: "Save correction", reasonLabel: "What was wrong?", reasonHint: "Write what you found and how you know. At least 5 letters." },
};

/** One window for every way cash moves in the safe and the petty box. */
export default function MoneyDialog({ api, mode, open, onClose, onDone, pettyOn, main, petty }: {
  api: CashApi; mode: MoneyMode; open: boolean; onClose: () => void; onDone: () => void; pettyOn: boolean; main: number; petty: number;
}) {
  const { busy, run } = useAction();
  const k = useActionKey();
  const [account, setAccount] = useState<Account>("main");
  const [direction, setDirection] = useState<"deposit" | "withdrawal">("deposit");
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [sign, setSign] = useState<"plus" | "minus">("plus");
  const amount = useRupees();
  const [error, setError] = useState<string | null>(null);
  const copy = COPY[mode];

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => { setAccount("main"); setDirection("deposit"); setReason(""); setReference(""); setSign("plus"); amount.setText(""); setError(null); }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode]);

  const minReason = mode === "adjust" ? 5 : 3;
  const reasonOk = reason.trim().length >= minReason;
  const amountOk = amount.paise !== null && amount.paise > 0;
  const from: Account = account;
  const fromBalance = from === "main" ? main : petty;
  const leaves = mode === "takeOut" || mode === "transfer" || (mode === "bank" && direction === "deposit");
  const tooMuch = leaves && amountOk && (amount.paise as number) > fromBalance;
  const canSave = amountOk && reasonOk && !tooMuch && !busy;

  const submit = async () => {
    const paise = amount.paise as number;
    setError(null);
    const call = () => {
      if (mode === "add") return api.add({ account, amount_paise: paise, reason: reason.trim(), reference: reference.trim() || undefined }, k.key());
      if (mode === "takeOut") return api.takeOut({ account, amount_paise: paise, reason: reason.trim(), reference: reference.trim() || undefined }, k.key());
      if (mode === "bank") return api.bank({ account, amount_paise: paise, reason: reason.trim(), reference: reference.trim() || undefined, direction }, k.key());
      if (mode === "transfer") return api.transfer({ from, amount_paise: paise, reason: reason.trim() }, k.key());
      return api.adjust({ account, amount_paise: sign === "minus" ? -paise : paise, reason: reason.trim() }, k.key());
    };
    const done = await run(call as () => Promise<unknown>, { silent: true, onError: (_m, e) => setError(errText(e)) });
    if (done) { k.renew(); onDone(); onClose(); }
  };

  return (
    <Modal open={open} onClose={onClose} title={copy.title} description={copy.description} dismissible={!busy} dirty={amount.text !== "" || reason !== ""} size="md"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={!canSave}>{copy.button}</Button></>}>
      <div className="d-flex flex-column gap-3">
        {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.85rem" }}>{error}</div>}
        {mode === "bank" && (
          <div className="d-flex gap-2" role="radiogroup" aria-label="Direction">
            <button type="button" role="radio" aria-checked={direction === "deposit"} className={`pos-pill ${direction === "deposit" ? "active" : ""}`} onClick={() => setDirection("deposit")}>Put cash in the bank</button>
            <button type="button" role="radio" aria-checked={direction === "withdrawal"} className={`pos-pill ${direction === "withdrawal" ? "active" : ""}`} onClick={() => setDirection("withdrawal")}>Take cash from the bank</button>
          </div>
        )}
        {mode === "adjust" && (
          <div className="d-flex gap-2" role="radiogroup" aria-label="Direction">
            <button type="button" role="radio" aria-checked={sign === "plus"} className={`pos-pill ${sign === "plus" ? "active" : ""}`} onClick={() => setSign("plus")}>There is more cash than the book</button>
            <button type="button" role="radio" aria-checked={sign === "minus"} className={`pos-pill ${sign === "minus" ? "active" : ""}`} onClick={() => setSign("minus")}>There is less cash than the book</button>
          </div>
        )}
        {pettyOn && (
          <FormField label={mode === "transfer" ? "Take it from" : "Which box?"}>
            {(p) => <Select id={p.id} value={account} onValueChange={(v) => setAccount(v as Account)} options={accountOptions(pettyOn).map((o) => ({ ...o, description: `${formatRupees(o.value === "main" ? main : petty)} now` }))} aria-label="Box" />}
          </FormField>
        )}
        <FormField label="Amount" required error={amount.invalid ? "Type an amount like 500 or 250.50" : tooMuch ? `There is only ${formatRupees(fromBalance)} in the ${ACCOUNT_NAME[from].toLowerCase()}.` : null}>
          {(p) => <RupeeInput {...p} value={amount.text} onChange={amount.setText} invalid={amount.invalid || tooMuch} autoFocus />}
        </FormField>
        {mode === "transfer" && amountOk && <p className="text-secondary mb-0" style={{ fontSize: "0.85rem" }}>It will go from the {ACCOUNT_NAME[from].toLowerCase()} to the {ACCOUNT_NAME[from === "main" ? "petty" : "main"].toLowerCase()}.</p>}
        <FormField label={copy.reasonLabel} required hint={copy.reasonHint}>
          {(p) => <input {...p} className="fv-input" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />}
        </FormField>
        {(mode === "add" || mode === "takeOut" || mode === "bank") && (
          <FormField label="Slip or bill number" optional hint="Helps you find the paper later.">
            {(p) => <input {...p} className="fv-input" value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />}
          </FormField>
        )}
      </div>
    </Modal>
  );
}
