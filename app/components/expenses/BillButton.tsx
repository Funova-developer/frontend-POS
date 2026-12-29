"use client";

import { useState } from "react";
import { FaEye } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import type { BillFile, ExpenseApi } from "../../lib/api/expenseApi";
import BillViewer from "./BillViewer";
import { errText } from "./shared";

/** The "Bill" button of a row: opens the photos of the bill in the viewer, right where you are. */
export default function BillButton({ api, expenseId, count }: { api: ExpenseApi; expenseId: string; count: number }) {
  const toast = useToast();
  const [files, setFiles] = useState<BillFile[] | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const open = async () => {
    if (files) { setAt(0); return; }
    setBusy(true);
    try { const e = await api.get(expenseId); setFiles(e.files); setAt(e.files.length ? 0 : null); if (!e.files.length) toast.info("There is no bill photo yet."); } catch (x) { toast.error(errText(x)); } finally { setBusy(false); }
  };
  return (
    <>
      <button type="button" disabled={busy} onClick={(ev) => { ev.stopPropagation(); void open(); }} aria-label={`Open the bill (${count} ${count === 1 ? "file" : "files"})`}
        className="d-inline-flex align-items-center gap-2 border-0" style={{ padding: "7px 14px", borderRadius: 999, fontSize: 13.5, fontWeight: 700, cursor: "pointer", color: "var(--accent)", background: "var(--accent-soft)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--accent) 35%, transparent)" }}>
        <FaEye size={13} aria-hidden="true" />{busy ? "Opening..." : "Bill"}{count > 1 && <span style={{ opacity: 0.8 }}>· {count}</span>}
      </button>
      <BillViewer api={api} file={files && at !== null ? files[at] ?? null : null} index={at ?? 0} count={files?.length ?? 0} onClose={() => setAt(null)} onStep={(d) => setAt((v) => (v === null || !files ? v : Math.min(files.length - 1, Math.max(0, v + d))))} />
    </>
  );
}
