"use client";

import { useMemo, useState } from "react";
import { FaPaperclip } from "react-icons/fa";
import { makeExpenseApi, type BillFile } from "../../lib/api/expenseApi";
import { useToast } from "../../context/ToastContext";
import BillViewer from "../expenses/BillViewer";
import { errText } from "../expenses/shared";
import { COLOR, tint } from "./ui";

/** "2 bills" on a cash book line: opens the photos of the bill of that expense, right here, without leaving the cash book. */
export default function ExpenseBills({ outletId, expenseId, count }: { outletId: string; expenseId: string; count: number }) {
  const toast = useToast();
  const api = useMemo(() => makeExpenseApi(outletId), [outletId]);
  const [files, setFiles] = useState<BillFile[] | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const open = async () => {
    if (files) { setAt(0); return; }
    setBusy(true);
    try { const e = await api.get(expenseId); setFiles(e.files); setAt(e.files.length ? 0 : null); } catch (x) { toast.error(errText(x)); } finally { setBusy(false); }
  };
  return (
    <>
      <button type="button" onClick={() => void open()} disabled={busy} className="d-inline-flex align-items-center gap-1 border-0" style={{ fontSize: 12.5, fontWeight: 600, padding: "3px 10px", borderRadius: 999, background: tint(COLOR.counter, 16), color: "inherit", cursor: "pointer" }} aria-label={`Open ${count} bill ${count === 1 ? "photo" : "photos"}`}>
        <FaPaperclip size={10} aria-hidden="true" />{busy ? "Opening..." : `${count} ${count === 1 ? "bill" : "bills"}`}
      </button>
      <BillViewer api={api} file={files && at !== null ? files[at] ?? null : null} index={at ?? 0} count={files?.length ?? 0} onClose={() => setAt(null)} onStep={(d) => setAt((v) => (v === null || !files ? v : Math.min(files.length - 1, Math.max(0, v + d))))} />
    </>
  );
}
