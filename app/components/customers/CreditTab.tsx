"use client";

import { useCallback, useState } from "react";
import { FaHandHoldingUsd } from "react-icons/fa";
import { type CreditAccount, type CreditEntry, customerBookApi } from "../../lib/api/customerBookApi";
import { formatDateTime } from "../../lib/format";
import { formatRupees, paiseToInput, rupeesToPaise } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import { usePaged } from "./usePaged";

const NONE = async () => ({ data: [] as CreditEntry[], meta: { page: 1, limit: 10, total: 0, pages: 1 } });
const KIND: Record<CreditEntry["kind"], string> = { charge: "Bill put on account", payment: "Payment taken", reversal: "Bill cancelled", merge: "Joined from a duplicate" };

/** Udhaar: what the guest owes, the limit, taking a payment and every entry. Only built when the business has switched pay-later on. */
export default function CreditTab({ id, name, account, canPay, canLimit, onChanged }: { id: string; name: string; account: CreditAccount | null; canPay: boolean; canLimit: boolean; onChanged: () => void | Promise<void> }) {
  const [version, setVersion] = useState(0);
  const [paying, setPaying] = useState(false);
  const [limiting, setLimiting] = useState(false);
  const fetcher = useCallback(async (p: number) => { void version; const r = await customerBookApi.credit(id, p); return { data: r.data, meta: r.meta }; }, [id, version]);
  const { page, setPage, res, error, load } = usePaged<CreditEntry>(account ? fetcher : NONE);
  const after = async () => { setVersion((v) => v + 1); await onChanged(); };

  const owes = account?.balance_paise ?? 0;
  const pct = account && account.limit_paise > 0 ? Math.min(100, Math.round((owes / account.limit_paise) * 100)) : 0;

  return (
    <div className="d-flex flex-column gap-3">
      <div className="row g-3">
        <div className="col-12 col-lg-6">
          <div className="cu-card h-100">
            <div className="cu-muted fw-semibold">Owes now</div>
            <div className={`fw-bold tabular-nums ${owes > 0 ? "cu-bad" : ""}`} style={{ fontSize: "1.7rem", letterSpacing: "-0.02em" }}>{formatRupees(owes)}</div>
            <div className="d-flex flex-wrap gap-2 mt-3">
              {canPay && <Button leftIcon={<FaHandHoldingUsd />} onClick={() => setPaying(true)} disabled={owes <= 0}>Take a payment</Button>}
              {canLimit && <Button variant="secondary" onClick={() => setLimiting(true)}>{account ? "Change limit" : "Set a limit"}</Button>}
            </div>
            {!account && <div className="cu-muted mt-3">No account yet. {canLimit ? "Set a limit to let this guest pay later." : "Ask a manager to set a limit."}</div>}
          </div>
        </div>
        <div className="col-12 col-lg-6">
          <div className="cu-card h-100">
            <div className="d-flex justify-content-between"><span className="cu-muted fw-semibold">Limit</span><span className="fw-bold">{account ? formatRupees(account.limit_paise) : "-"}</span></div>
            <div className="cu-meter my-3" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%`, background: pct >= 90 ? "#c0392b" : undefined }} /></div>
            <div className="d-flex justify-content-between cu-muted"><span>{pct}% used</span><span>{account ? `${formatRupees(account.available_paise)} left` : ""}</span></div>
            {account && !account.is_active && <div className="cu-warn fw-semibold mt-3">New bills on account are switched off for this guest.</div>}
          </div>
        </div>
      </div>
      <div className="cu-card">
        <div className="cu-card-title mb-2">Statement</div>
        {!account ? <EmptyState title="Nothing on account" description="Bills put on account and payments will be listed here." /> : error ? <ErrorState message={error} onRetry={() => void load()} /> : !res ? <LoadingState label="Loading statement..." /> : res.data.length === 0 ? <EmptyState title="No entries yet" /> : (
          <>
            <div className="cu-list">{res.data.map((e) => (
              <div key={e.id} className="cu-list-row">
                <div><div className="fw-semibold">{KIND[e.kind] ?? e.kind}{e.method ? ` · ${e.method.toUpperCase()}` : ""}</div><div className="cu-sub">{formatDateTime(e.created_at)}{e.created_by_name ? ` · ${e.created_by_name}` : ""}{e.note ? ` · ${e.note}` : ""}</div></div>
                <div className="text-end"><div className={`fw-bold tabular-nums ${e.kind === "payment" || e.kind === "reversal" ? "cu-good" : "cu-bad"}`}>{e.kind === "payment" || e.kind === "reversal" ? "-" : "+"} {formatRupees(Math.abs(e.amount_paise))}</div><div className="cu-sub">Owes {formatRupees(e.balance_after_paise)}</div></div>
              </div>
            ))}</div>
            <PagedControls page={page} pages={res.meta.pages} total={res.meta.total} limit={res.meta.limit} onPageChange={setPage} />
          </>
        )}
      </div>
      {paying && <PayModal id={id} name={name} owes={owes} onClose={() => setPaying(false)} onDone={after} />}
      {limiting && <LimitModal id={id} name={name} account={account} onClose={() => setLimiting(false)} onDone={after} />}
    </div>
  );
}

function PayModal({ id, name, owes, onClose, onDone }: { id: string; name: string; owes: number; onClose: () => void; onDone: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const [amount, setAmount] = useState(paiseToInput(owes));
  const [method, setMethod] = useState<"cash" | "upi" | "card" | "other">("cash");
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const paise = rupeesToPaise(amount);
  const err = !paise || paise <= 0 ? "Type the amount, like 500." : paise > owes ? `${name} owes only ${formatRupees(owes)}.` : null;
  const save = async () => {
    setTouched(true); if (err || !paise) return;
    const ok = await run(() => customerBookApi.payCredit(id, { amount_paise: paise, method, note: note.trim() || undefined }), { success: `${formatRupees(paise)} taken.`, successTitle: "Payment saved" });
    if (ok) { await onDone(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} size="sm" title={`Payment from ${name}`} description={`Owes ${formatRupees(owes)}.`} dismissible={!busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Take payment</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="Amount (Rs)" required error={touched ? err : null}>{(p) => <input className="fv-input" {...p} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />}</FormField>
        <FormField label="Paid by">{() => <div className="cu-points-pills">{(["cash", "upi", "card", "other"] as const).map((m) => <button key={m} type="button" className={`pos-pill ${method === m ? "active" : ""}`} onClick={() => setMethod(m)}>{m === "upi" ? "UPI" : m[0]!.toUpperCase() + m.slice(1)}</button>)}</div>}</FormField>
        <FormField label="Note" optional>{(p) => <input className="fv-input" {...p} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />}</FormField>
      </div>
    </Modal>
  );
}

function LimitModal({ id, name, account, onClose, onDone }: { id: string; name: string; account: CreditAccount | null; onClose: () => void; onDone: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const [limit, setLimit] = useState(account ? paiseToInput(account.limit_paise) : "");
  const [active, setActive] = useState(account?.is_active ?? true);
  const [touched, setTouched] = useState(false);
  const paise = rupeesToPaise(limit);
  const err = paise === null || paise < 0 ? "Type the most they may owe, like 5000." : account && paise < account.balance_paise ? `They already owe ${formatRupees(account.balance_paise)}. The limit cannot be lower.` : null;
  const save = async () => {
    setTouched(true); if (err || paise === null) return;
    const ok = await run(() => customerBookApi.setCredit(id, paise, active), { success: "Limit saved.", successTitle: name });
    if (ok) { await onDone(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} size="sm" title={`Limit for ${name}`} dismissible={!busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Save limit</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="Most they may owe (Rs)" required error={touched ? err : null}>{(p) => <input className="fv-input" {...p} inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} autoFocus />}</FormField>
        <label className="d-flex align-items-center gap-2" style={{ fontSize: "0.9rem" }}><input type="checkbox" className="cu-check" checked={active} onChange={(e) => setActive(e.target.checked)} /> Allow new bills on account</label>
      </div>
    </Modal>
  );
}
