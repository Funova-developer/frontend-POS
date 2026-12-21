"use client";

import { useState } from "react";
import { FaShieldAlt } from "react-icons/fa";
import Button from "./Button";
import Modal from "./Modal";

const PRESETS: { days: number; label: string; hint: string }[] = [
  { days: 0, label: "Right away", hint: "Next sign-in" },
  { days: 3, label: "3 days", hint: "" },
  { days: 7, label: "7 days", hint: "" },
  { days: 14, label: "14 days", hint: "" },
  { days: 30, label: "30 days", hint: "The longest" },
];

/** Choose how long somebody has to set up two-step sign-in. Used for one person and for a whole role. */
export default function RequireTwoStepModal({
  open, subjectLabel, who, current, submitting, error, onSave, onRemove, onClose,
}: {
  open: boolean;
  /** "Asha Rawat" or "everybody with the role Cashier" */
  subjectLabel: string;
  who: "person" | "role";
  /** Days already set (null = not required yet). */
  current: number | null;
  submitting: boolean;
  error?: string | null;
  onSave: (days: number) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [days, setDays] = useState<number>(current ?? 7);
  const when = days === 0 ? "at the next sign-in" : `within ${days} day${days === 1 ? "" : "s"}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={current == null ? "Require two-step sign-in" : "Change two-step requirement"}
      description={`For ${subjectLabel}`}
      icon={<FaShieldAlt size={16} />}
      size="md"
      footer={
        <>
          {current != null && (
            <Button variant="danger-soft" onClick={onRemove} disabled={submitting} className="me-auto">Stop requiring</Button>
          )}
          <Button variant="ghost" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button onClick={() => onSave(days)} loading={submitting}>{current == null ? "Require it" : "Save"}</Button>
        </>
      }
    >
      <div className="fv-section-title mb-2">How long do they have to set it up?</div>
      <div className="fv-day-grid" role="radiogroup" aria-label="Time to set up">
        {PRESETS.map((p) => (
          <button
            key={p.days}
            type="button"
            role="radio"
            aria-checked={days === p.days}
            className={`fv-day-choice ${days === p.days ? "is-selected" : ""}`}
            onClick={() => setDays(p.days)}
          >
            <span className="fw-semibold">{p.label}</span>
            {p.hint && <span className="fv-hint">{p.hint}</span>}
          </button>
        ))}
      </div>
      <div className="fv-notice mt-3">
        {who === "person" ? "They" : "Everybody with this role"} must turn on two-step sign-in <strong>{when}</strong>.
        Until then they can work as usual and see a reminder with the date. After that they can only set it up: a QR code appears right after they sign in.
        {who === "role" && " People who get this role later get their own time from that day."}
      </div>
      {error && <div className="alert alert-danger py-2 px-3 small mt-3 mb-0" role="alert">{error}</div>}
    </Modal>
  );
}
