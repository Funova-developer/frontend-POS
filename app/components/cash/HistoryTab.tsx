"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FaShieldAlt } from "react-icons/fa";
import type { CashApi, Entry, EntryKind, VerifyRow } from "../../lib/api/cashApi";
import { ACCOUNT_NAME, ENTRY_TEXT } from "../../lib/cashText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import Select from "../ui/Select";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import { errText, Money, when } from "./shared";

const REVERSIBLE: EntryKind[] = ["cash_in", "cash_out", "bank_deposit", "bank_withdrawal", "adjustment"];
const KINDS = [{ value: "", label: "Everything" }, ...(Object.keys(ENTRY_TEXT) as EntryKind[]).map((k) => ({ value: k, label: ENTRY_TEXT[k] }))];

/** Every rupee that moved in the safe and the petty box, newest first, with the reason and where it came from. Nothing here can be edited or deleted. */
export default function HistoryTab({ api, refreshKey, pettyOn, canMove, canSeeExpenses = false, shiftFilter, onChanged }: { api: CashApi; refreshKey: number; pettyOn: boolean; canMove: boolean; canSeeExpenses?: boolean; shiftFilter?: string | null; onChanged: () => void }) {
  const { busy, run } = useAction();
  const [rows, setRows] = useState<Entry[] | null>(null);
  const [meta, setMeta] = useState({ pages: 1, total: 0, limit: 30 });
  const [page, setPage] = useState(1);
  const [account, setAccount] = useState(""); const [kind, setKind] = useState("");
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<Entry | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [check, setCheck] = useState<VerifyRow[] | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api.ledger({ page, limit: meta.limit, account: (account || undefined) as "main" | "petty" | undefined, kind: kind || undefined, from: from || undefined, to: to || undefined, shift_id: shiftFilter || undefined });
      setRows(r.data); setMeta((m) => ({ ...m, pages: r.meta.pages, total: r.meta.total })); setError(null);
    } catch (e) { setError(errText(e)); }
  }, [api, page, meta.limit, account, kind, from, to, shiftFilter]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  const verify = () => run(() => api.verify(), { silent: false, errorTitle: "Could not check" }).then((r) => { if (r) setCheck(r); });
  const reversedIds = new Set((rows ?? []).filter((r) => r.reverses_id).map((r) => r.reverses_id as string));

  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows) return <LoadingState label="Loading the cash history..." />;
  const allGood = check?.every((c) => c.ok);

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap gap-2 align-items-end">
        {pettyOn && <div style={{ width: 160 }}><Select value={account} onValueChange={(v) => { setAccount(v); setPage(1); }} aria-label="Box" options={[{ value: "", label: "Both boxes" }, { value: "main", label: "Safe" }, { value: "petty", label: "Petty box" }]} /></div>}
        <div style={{ width: 240 }}><Select value={kind} onValueChange={(v) => { setKind(v); setPage(1); }} aria-label="What happened" options={KINDS} /></div>
        <label className="d-flex flex-column text-secondary" style={{ fontSize: "0.75rem" }}>From<input type="date" className="fv-input" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label>
        <label className="d-flex flex-column text-secondary" style={{ fontSize: "0.75rem" }}>To<input type="date" className="fv-input" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></label>
        {(account || kind || from || to) && <Button variant="ghost" size="sm" onClick={() => { setAccount(""); setKind(""); setFrom(""); setTo(""); setPage(1); }}>Clear</Button>}
        <div className="ms-auto"><Button variant="secondary" size="sm" leftIcon={<FaShieldAlt />} onClick={() => void verify()} loading={busy}>Check the history</Button></div>
      </div>

      {shiftFilter && <div className="fv-banner" role="status">Showing only the cash of one shift.</div>}
      {check && (
        <div className={`fv-banner ${allGood ? "" : "fv-banner-warn"}`} role="status">
          <span>
            {allGood
              ? `The history is intact. ${check.reduce((n, c) => n + c.entries, 0)} entries were checked one by one and none was changed.`
              : `Something does not add up: ${check.filter((c) => !c.ok).map((c) => `${ACCOUNT_NAME[c.account]}${c.first_bad_seq ? ` from entry ${c.first_bad_seq}` : ""}`).join(", ")}. Do not change anything, call support.`}
          </span>
        </div>
      )}

      {!rows.length ? <EmptyState title="Nothing here yet" description="Every rupee that goes in or out of the safe and the petty box shows up here, with the reason and who did it." /> : (
        <div className="table-responsive">
          <table className="pos-table w-100">
            <thead><tr><th>When</th>{pettyOn && <th>Box</th>}<th>What happened</th><th className="text-end">Amount</th><th className="text-end">Box now has</th><th>By</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => {
                const taken = reversedIds.has(r.id);
                return (
                  <tr key={r.id} style={taken ? { opacity: 0.6 } : undefined}>
                    <td className="text-nowrap text-secondary">{when(r.created_at)}</td>
                    {pettyOn && <td>{ACCOUNT_NAME[r.account]}</td>}
                    <td>
                      <span className="fw-semibold">{ENTRY_TEXT[r.kind] ?? r.kind_label}</span>
                      {taken && <StatusChip tone="neutral">Taken back</StatusChip>}
                      <div className="text-secondary" style={{ fontSize: "0.8rem" }}>
                        {r.reason}{r.other_outlet_name ? ` · ${r.other_outlet_name}` : ""}{r.reference ? ` · Slip ${r.reference}` : ""}
                        {r.source_type === "expense" && r.source_id && canSeeExpenses && <> · <Link href={`/expenses?open=${r.source_id}`}>Open the expense</Link></>}
                      </div>
                    </td>
                    <td className="text-end fw-semibold text-nowrap"><Money paise={Math.abs(r.amount_paise)} tone={r.amount_paise > 0 ? "good" : "bad"} /> <span className="text-secondary fw-normal">{r.amount_paise > 0 ? "in" : "out"}</span></td>
                    <td className="text-end text-nowrap"><Money paise={r.balance_after_paise} /></td>
                    <td className="text-secondary">{r.created_by_name ?? "Automatic"}</td>
                    <td className="text-end">{canMove && !taken && REVERSIBLE.includes(r.kind) && <Button size="sm" variant="ghost" onClick={() => { setUndoError(null); setUndo(r); }}>Take back</Button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {meta.pages > 1 && <PagedControls page={page} pages={meta.pages} total={meta.total} limit={meta.limit} onPageChange={setPage} />}

      <ConfirmDialog open={!!undo} title="Take this entry back?" danger confirmLabel="Take it back" requireReason reasonLabel="Why are you taking it back?" submitting={busy} error={undoError}
        description={undo ? `"${ENTRY_TEXT[undo.kind]}" of ${formatRupees(Math.abs(undo.amount_paise))} will be undone by a new entry. The first entry stays in the history.` : ""}
        onCancel={() => setUndo(null)}
        onConfirm={async ({ reason }) => {
          if (!undo) return;
          setUndoError(null);
          const done = await run(() => api.reverse(undo.id, reason ?? ""), { silent: true, success: "Entry taken back", onError: (_m, e) => setUndoError(errText(e)) });
          if (done) { setUndo(null); onChanged(); }
        }} />
    </div>
  );
}
