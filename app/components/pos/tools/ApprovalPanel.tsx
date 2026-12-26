"use client";

import { useEffect, useRef, useState } from "react";
import { FaHourglassHalf, FaUserShield } from "react-icons/fa";
import Button from "../../ui/Button";
import { approvalsApi } from "../../../lib/api/orderToolsApi";
import { errorMessage } from "../../../lib/useAction";

export interface ApprovalGate {
  /** The thing that needs a yes, as the server names it (for example payment.refund). */
  action: string;
  subjectId: string;
  /** What the person typed as the reason. The manager reads it. */
  reason: string;
  /** What the person wants to do, in words: "Refund Rs 200". */
  summary: string;
  /** Facts the manager's yes must cover (for a discount: `{ percent }`). */
  payload?: Record<string, unknown>;
}

const ACTION_WORDS: Record<string, string> = {
  "payment.refund": "a refund",
  "bill.cancel": "cancelling the bill",
  "order.reopen": "re-opening the bill",
  "order.void": "cancelling items that the kitchen already has",
  "order.discount.over_limit": "a bigger discount",
  "bill.complimentary": "a free bill",
};

interface Props {
  gate: ApprovalGate;
  /** Called once with the approved request. The action is then repeated with it. */
  onApproved: (approvalId: string) => void;
  onBack: () => void;
}

/**
 * "A manager must say yes first." Sends the request, waits, and gives the yes back.
 * A manager answers on the Approvals tab of the counter. This screen checks every 3 seconds.
 */
export default function ApprovalPanel({ gate, onApproved, onBack }: Props) {
  const [phase, setPhase] = useState<"idle" | "sending" | "waiting" | "refused" | "expired" | "failed">("idle");
  const [approvalId, setApprovalId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const alive = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const poll = (id: string) => {
    timer.current = setTimeout(async () => {
      if (!alive.current) return;
      try {
        const a = await approvalsApi.get(id);
        if (!alive.current) return;
        if (a.status === "approved") return onApproved(a.id);
        if (a.status === "rejected") {
          setMessage(null);
          return setPhase("refused");
        }
        if (a.status === "expired") return setPhase("expired");
      } catch {
        /* a short network gap: try again */
      }
      poll(id);
    }, 3000);
  };

  const ask = async () => {
    setPhase("sending");
    setMessage(null);
    try {
      const a = await approvalsApi.ask({ action: gate.action, subject_id: gate.subjectId, reason: gate.reason, ...(gate.payload ? { payload: gate.payload } : {}) });
      if (!alive.current) return;
      setApprovalId(a.id);
      setPhase("waiting");
      poll(a.id);
    } catch (err) {
      setMessage(errorMessage(err, "Could not ask the manager."));
      setPhase("failed");
    }
  };

  const withdraw = async () => {
    if (timer.current) clearTimeout(timer.current);
    if (approvalId) {
      try {
        await approvalsApi.withdraw(approvalId);
      } catch {
        /* already answered: nothing to withdraw */
      }
    }
    onBack();
  };

  const what = ACTION_WORDS[gate.action] ?? "this";

  return (
    <div className="d-flex flex-column align-items-center text-center py-3 gap-3">
      <div className="ot-bubble">{phase === "waiting" ? <FaHourglassHalf size={22} /> : <FaUserShield size={22} />}</div>
      {(phase === "idle" || phase === "sending" || phase === "failed") && (
        <>
          <div>
            <h3 className="h6 fw-bold mb-1">A manager must say yes first</h3>
            <p className="small text-secondary mb-0" style={{ maxWidth: 380 }}>
              You do not have the right to do {what} on your own. Ask a manager. Nothing changes until they approve.
            </p>
          </div>
          <div className="ot-note">{gate.summary}<div className="small text-secondary mt-1">Reason: {gate.reason}</div></div>
          {message && <div className="text-danger small">{message}</div>}
          <div className="d-flex gap-2">
            <Button variant="secondary" onClick={onBack} disabled={phase === "sending"}>Go back</Button>
            <Button onClick={() => void ask()} loading={phase === "sending"}>Ask a manager</Button>
          </div>
        </>
      )}
      {phase === "waiting" && (
        <>
          <div>
            <h3 className="h6 fw-bold mb-1">Waiting for a manager</h3>
            <p className="small text-secondary mb-0" style={{ maxWidth: 380 }}>
              The request is sent. A manager can answer it on the Approvals tab of the counter. This screen continues by itself when they say yes.
            </p>
          </div>
          <div className="ot-note">{gate.summary}</div>
          <Button variant="secondary" onClick={() => void withdraw()}>Withdraw the request</Button>
        </>
      )}
      {(phase === "refused" || phase === "expired") && (
        <>
          <div>
            <h3 className="h6 fw-bold mb-1">{phase === "refused" ? "The manager said no" : "The request ran out of time"}</h3>
            <p className="small text-secondary mb-0">
              {phase === "refused" ? "Nothing was changed. Talk to the manager if it is still needed." : "Nothing was changed. You can ask again."}
            </p>
          </div>
          <div className="d-flex gap-2">
            <Button variant="secondary" onClick={onBack}>Go back</Button>
            {phase === "expired" && <Button onClick={() => void ask()}>Ask again</Button>}
          </div>
        </>
      )}
    </div>
  );
}
