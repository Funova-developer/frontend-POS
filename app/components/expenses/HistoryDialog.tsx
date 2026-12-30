"use client";

import { useEffect, useState } from "react";
import { FaHistory } from "react-icons/fa";
import type { ExpenseApi, ExpenseDetail } from "../../lib/api/expenseApi";
import Modal from "../ui/Modal";
import Button from "../ui/Button";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import HistoryTimeline from "./HistoryTimeline";
import { errText } from "./shared";

/** What was changed in one expense, by whom and why. Opens from the clock button on a row. */
export default function HistoryDialog({ api, id, onClose }: { api: ExpenseApi; id: string | null; onClose: () => void }) {
  const [e, setE] = useState<ExpenseDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    const t = setTimeout(() => { setE(null); setError(null); api.get(id).then((r) => { if (live) setE(r); }).catch((x) => { if (live) setError(errText(x)); }); }, 0);
    return () => { live = false; clearTimeout(t); };
  }, [api, id]);
  const edits = e ? e.history.filter((h) => h.action !== "created").length : 0;
  return (
    <Modal open={!!id} onClose={onClose} size="md" icon={<FaHistory size={15} />} title="Edit history" description={e ? `${e.label} · ${e.description}` : undefined}
      footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      {error ? <ErrorState message={error} /> : !e ? <LoadingState label="Opening the history..." /> : (
        <div className="d-flex flex-column gap-3">
          {edits === 0 && <p className="mb-0" style={{ fontSize: 14, color: "var(--text-secondary)" }}>No edits yet. It is still as it was first written.</p>}
          <HistoryTimeline history={e.history} />
          <p className="mb-0" style={{ fontSize: 13, color: "var(--text-secondary)" }}>Nothing here can be changed or deleted afterwards.</p>
        </div>
      )}
    </Modal>
  );
}
