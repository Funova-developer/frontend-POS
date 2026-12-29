"use client";

import { useMemo, useState } from "react";
import { FaReceipt } from "react-icons/fa";
import { makeExpenseApi } from "../../lib/api/expenseApi";
import BillButton from "../expenses/BillButton";
import ExpenseDetailDialog from "../expenses/ExpenseDetailDialog";
import { COLOR } from "./ui";

/** On a cash book line that is an expense: the "Bill" button (opens the photos) and the expense number as a button (opens it to look at, in the middle of the screen). */
export default function ExpenseOpen({ outletId, expenseId, label, files, canSee }: { outletId: string; expenseId: string; label: string; files: number; canSee: boolean }) {
  const api = useMemo(() => makeExpenseApi(outletId), [outletId]);
  const [open, setOpen] = useState(false);
  return (
    <>
      {files > 0 && canSee && <BillButton api={api} expenseId={expenseId} count={files} />}
      {canSee ? (
        <button type="button" onClick={() => setOpen(true)} className="d-inline-flex align-items-center gap-2 border-0" aria-label={`Look at expense ${label}`}
          style={{ padding: "7px 14px", borderRadius: 999, fontSize: 13.5, fontWeight: 700, cursor: "pointer", color: "inherit", background: "var(--bg-surface-muted, rgba(127,127,127,0.12))", boxShadow: `inset 0 0 0 1px ${COLOR.line}` }}>
          <FaReceipt size={12} aria-hidden="true" />{label}
        </button>
      ) : <span style={{ fontSize: 12.5, color: COLOR.mute }}>{label}</span>}
      <ExpenseDetailDialog api={api} id={open ? expenseId : null} refreshKey={0} canCashView={false} readOnly onClose={() => setOpen(false)} onChanged={() => undefined} onCorrect={() => undefined} />
    </>
  );
}
