"use client";

import { useState } from "react";
import { insightsApi } from "../../lib/api/insightsApi";
import { humanCode } from "../../lib/autoView";
import { useAction } from "../../lib/useAction";
import { useLoad } from "../../lib/useLoad";
import Button from "../ui/Button";
import { ErrorState, LoadingState } from "../ui/StateBoxes";

const METHODS = ["cash", "upi", "card", "wallet", "store_credit", "credit", "other"];

/** Which payment methods this outlet takes. The server refuses a payment with a method that is switched off. */
export default function PaymentMethods({ outletId, canEdit }: { outletId: string; canEdit: boolean }) {
  const [api] = useState(() => insightsApi(outletId));
  const { data, error, reload } = useLoad(() => api.tillSettings(), [api]);
  const [picked, setPicked] = useState<string[] | null>(null);
  const { busy, run } = useAction();
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  const on = picked ?? data.enabled_methods;
  return (
    <div className="pos-surface-muted rounded-3 p-3 mt-3">
      <div className="fw-bold">Payment methods of this outlet</div>
      <div className="d-flex flex-wrap gap-3 my-2">
        {METHODS.map((m) => (
          <label key={m} className="d-flex gap-2 align-items-center">
            <input type="checkbox" className="form-check-input m-0" checked={on.includes(m)} disabled={!canEdit} onChange={(e) => setPicked(e.target.checked ? [...on, m] : on.filter((x) => x !== m))} />
            {humanCode(m === "upi" ? "UPI" : m)}
          </label>
        ))}
      </div>
      {canEdit && <Button size="sm" loading={busy} disabled={!picked || on.length === 0} onClick={() => void run(() => api.saveTillSettings(on), { success: "Saved", onSuccess: () => { setPicked(null); reload(); } })}>Save methods</Button>}
    </div>
  );
}
