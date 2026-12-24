"use client";

import { useState } from "react";
import { type CommandStatus, type SyncApi, type SyncCommand } from "../../lib/api/syncApi";
import { ApiError } from "../../lib/apiClient";
import { useToast } from "../../context/ToastContext";
import { formatDateTime } from "../../lib/format";
import { canResolve, durationText, flagText, RESOLVE_TEXT, STATUS_LOOK, typeLabel } from "../../lib/syncText";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import StatusChip from "../ui/StatusChip";

export function StatusPill({ status }: { status: CommandStatus }) { const l = STATUS_LOOK[status]; return <StatusChip tone={l.tone}>{l.label}</StatusChip>; }

/** What one terminal command was, why it did not go through, and the three things a manager can do. */
export default function CommandModal({ api, command, canManage, onClose, onChanged }: { api: SyncApi; command: SyncCommand; canManage: boolean; onClose: () => void; onChanged: () => void }) {
  const [action, setAction] = useState<"retry" | "force" | "dismiss" | null>(null);
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const text = action ? RESOLVE_TEXT[action] : null;
  const needNote = !!text?.needsNote && note.trim().length < 3;

  const submit = async () => {
    if (!action || !text) return;
    setTouched(true);
    if (needNote) return;
    setBusy(true); setError(null);
    try {
      const r = await api.resolve(command.id, action, note.trim() || undefined);
      const stillStuck = action === "retry" && (r.status === "rejected" || r.status === "attention" || r.status === "blocked");
      if (stillStuck) toast.warning(r.message ?? "It still cannot be applied.", "Tried, not accepted"); else toast.success(text.confirm, "Done");
      onChanged(); onClose();
    } catch (e) { setError(e instanceof ApiError ? (e.code === "COMMAND_ALREADY_FINAL" ? "This was already decided by someone else." : e.message) : "Could not do that. Try again."); }
    finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title={typeLabel(command.type)} description={`${command.actor_name ?? "Someone"} on ${formatDateTime(command.client_time)}`} size="md" dismissible={!busy}
      footer={action ? <><Button variant="secondary" disabled={busy} onClick={() => { setAction(null); setError(null); }}>Back</Button><Button variant={action === "dismiss" ? "danger" : "primary"} loading={busy} onClick={() => void submit()}>{text?.label}</Button></> : <Button variant="secondary" onClick={onClose}>Close</Button>}>
      <div className="d-flex flex-wrap gap-2 mb-2"><StatusPill status={command.status} />{command.offline && <StatusChip tone="info">Done offline</StatusChip>}</div>
      {command.message && <p className="mb-2">{command.message}</p>}
      <dl className="row mb-2" style={{ fontSize: "0.86rem" }}>
        <dt className="col-5 text-secondary fw-normal">Reached the cloud</dt><dd className="col-7">{formatDateTime(command.received_at)}{command.lag_seconds > 60 ? ` (${durationText(command.lag_seconds)} late)` : ""}</dd>
        <dt className="col-5 text-secondary fw-normal">Counted from</dt><dd className="col-7">{formatDateTime(command.effective_at)}</dd>
        <dt className="col-5 text-secondary fw-normal">Tried</dt><dd className="col-7">{command.attempts} time{command.attempts === 1 ? "" : "s"}</dd>
        {command.resolution && <><dt className="col-5 text-secondary fw-normal">Decided</dt><dd className="col-7">{RESOLVE_TEXT[command.resolution as "retry"]?.label ?? command.resolution}{command.resolved_by_name ? ` by ${command.resolved_by_name}` : ""}{command.resolution_note ? `: ${command.resolution_note}` : ""}</dd></>}
      </dl>
      {command.flags.filter((f) => f !== "offline").length > 0 && <ul className="list-unstyled mb-2" style={{ fontSize: "0.84rem" }}>{command.flags.filter((f) => f !== "offline").map((f) => <li key={f}>• {flagText(f)}</li>)}</ul>}
      {command.status === "blocked" && <p className="text-secondary" style={{ fontSize: "0.84rem" }}>It waits for an earlier piece of work from the same terminal. Deal with that one first and this one follows.</p>}
      {canManage && canResolve(command.status) && !action && (
        <div className="d-grid gap-2 mt-3">
          {(["retry", "force", "dismiss"] as const).map((a) => (
            <button key={a} type="button" className="text-start rounded-3 border px-3 py-2" style={{ background: "var(--bg-surface)" }} onClick={() => setAction(a)}>
              <span className="d-block fw-semibold">{RESOLVE_TEXT[a].label}</span><span className="d-block text-secondary" style={{ fontSize: "0.8rem" }}>{RESOLVE_TEXT[a].help}</span>
            </button>
          ))}
        </div>
      )}
      {action && text && (
        <div className="mt-3">
          <p className="mb-2" style={{ fontSize: "0.88rem" }}>{text.help}</p>
          <FormField label="Your note" required={text.needsNote} optional={!text.needsNote} hint="Kept in the record." error={touched && needNote ? "Write a few words." : error}>
            {(p) => <input className="fv-input" {...p} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you check?" />}
          </FormField>
        </div>
      )}
      {!action && !canManage && canResolve(command.status) && <p className="text-secondary mt-3 mb-0" style={{ fontSize: "0.84rem" }}>A manager decides this one.</p>}
    </Modal>
  );
}
