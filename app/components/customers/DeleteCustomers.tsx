"use client";

import { useState } from "react";
import { customerBookApi } from "../../lib/api/customerBookApi";
import { ApiError } from "../../lib/apiClient";
import { useAction } from "../../lib/useAction";
import ConfirmDialog from "../ui/ConfirmDialog";

/**
 * Delete one or many guests. A guest with bills or points is hidden, and can be brought back from Deleted customers;
 * a guest nobody ever billed is removed for good. The server refuses a guest who still owes money: we show who.
 */
export default function DeleteCustomers({ ids, label, onClose, onDone }: { ids: string[]; label: string; onClose: () => void; onDone: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const [err, setErr] = useState<string | null>(null);
  const many = ids.length > 1;
  const go = async () => {
    setErr(null);
    const r = await run(() => customerBookApi.remove(ids), {
      silent: true,
      onError: (m, e) => {
        if (e instanceof ApiError && e.code === "CUSTOMER_OWES") {
          const who = (e.details as { customers?: Array<{ name?: string }> } | undefined)?.customers?.map((c) => c.name).filter(Boolean).join(", ");
          setErr(`${who ? `${who} still ${many ? "owe" : "owes"} money.` : "Someone here still owes money."} Take the payment first, then delete.`);
        } else setErr(m);
      },
    });
    if (r) { await onDone(); onClose(); }
  };
  return (
    <ConfirmDialog open danger title={many ? `Delete ${ids.length} customers?` : `Delete ${label}?`} confirmLabel={many ? `Delete ${ids.length} customers` : "Delete customer"}
      description={many ? "They disappear from the list and from billing." : `${label} disappears from the list and from billing.`}
      hint="Bills and points are kept for your records. You can bring them back from Deleted customers. A guest with no bills is removed for good."
      error={err} submitting={busy} onCancel={onClose} onConfirm={() => void go()} />
  );
}
