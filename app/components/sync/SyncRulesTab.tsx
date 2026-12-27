"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { type SyncApi, type SyncSettings } from "../../lib/api/syncApi";
import { ApiError } from "../../lib/apiClient";
import { useToast } from "../../context/ToastContext";
import { SYNC_NUMBERS, syncDiff, syncErrorText, syncProblems } from "../../lib/syncText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { Section, Toggle } from "../qr/shared";

/** What a terminal may and may not do while it has no internet. */
export default function SyncRulesTab({ api, canManage }: { api: SyncApi; canManage: boolean }) {
  const [base, setBase] = useState<SyncSettings | null>(null);
  const [draft, setDraft] = useState<SyncSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const { run, busy } = useAction();
  const toast = useToast();
  const load = useCallback(async () => {
    try { const s = await api.settings(); setBase(s); setDraft(s); setError(null); } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the rules."); }
  }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  const problems = useMemo(() => (draft ? syncProblems(draft) : {}), [draft]);
  const patch = useMemo(() => (base && draft ? syncDiff(base, draft) : {}), [base, draft]);
  const count = Object.keys(patch).length;
  if (error && !draft) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!draft || !base) return <LoadingState label="Loading the rules..." />;
  const ro = !canManage;
  const set = <K extends keyof SyncSettings>(k: K, v: SyncSettings[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  const save = async () => {
    setTouched(true);
    if (Object.keys(problems).length) { toast.warning("Fix the red parts first.", "Not saved"); return; }
    const ok = await run(() => api.saveSettings(patch, base.version), {
      success: "Offline rules saved. Terminals pick them up the next time they connect.", successTitle: "Saved", silent: true,
      onError: (m, e) => {
        const conflict = e instanceof ApiError && e.status === 409;
        toast.error(syncErrorText(conflict ? "VERSION_CONFLICT" : undefined, m), conflict ? "Changed by someone else" : "Not saved");
        if (conflict) void api.settings().then((s) => { setBase(s); setDraft(s); });
      },
    });
    if (ok) { setBase(ok); setDraft(ok); setTouched(false); }
  };
  const num = (key: (typeof SYNC_NUMBERS)[number]["key"]) => {
    const r = SYNC_NUMBERS.find((x) => x.key === key)!;
    return (
      <div className="col-12 col-md-6" key={r.key}>
        <FormField label={r.label} hint={`${r.hint} (${r.unit})`} error={touched || problems[r.key] ? problems[r.key] ?? null : null}>
          {(p) => <input className="fv-input" {...p} type="number" inputMode="numeric" min={r.min} max={r.max} step={1} disabled={ro} value={Number.isFinite(draft[r.key] as number) ? (draft[r.key] as number) : ""} onChange={(e) => set(r.key, (e.target.value === "" ? NaN : Number(e.target.value)) as never)} />}
        </FormField>
      </div>
    );
  };
  return (
    <div className="pb-5">
      {ro && <div className="alert alert-info py-2" role="note" style={{ fontSize: "0.85rem" }}>You can see these rules but not change them. Ask the owner or a manager.</div>}
      <Section title="Working without internet" subtitle="Terminals keep taking orders and bills when the internet is down, and send the work when it is back.">
        <Toggle label="Allow offline work at this outlet" help="Off: a terminal that loses the internet stops selling." checked={draft.enabled} disabled={ro} onChange={(v) => set("enabled", v)} />
        <div className="row g-3 mt-1">{(["max_offline_hours", "max_late_sync_days", "max_clock_skew_seconds", "backup_warn_days", "device_offline_after_seconds"] as const).map(num)}</div>
      </Section>
      <Section title="What a terminal may do offline" subtitle="Keep risky things off unless you really need them. A terminal that is offline cannot ask a manager first.">
        <Toggle label="Keep the prices it had when offline" help="Off: the cloud price today is used when the work arrives." checked={draft.honor_offline_prices} disabled={ro} onChange={(v) => set("honor_offline_prices", v)} />
        <Toggle label="Let stock go below zero" help="Off: a sale that needs more stock than there is waits for a manager." checked={draft.allow_negative_stock} disabled={ro} onChange={(v) => set("allow_negative_stock", v)} />
        <Toggle label="Give refunds" checked={draft.allow_offline_refund} disabled={ro} onChange={(v) => set("allow_offline_refund", v)} />
        <Toggle label="Re-open a made bill" checked={draft.allow_offline_reopen} disabled={ro} onChange={(v) => set("allow_offline_reopen", v)} />
        <Toggle label="Cancel a made bill" checked={draft.allow_offline_cancel_bill} disabled={ro} onChange={(v) => set("allow_offline_cancel_bill", v)} />
      </Section>
      {count > 0 && (
        <div className="position-sticky bottom-0 pos-surface p-3 d-flex flex-wrap justify-content-between align-items-center gap-2" style={{ boxShadow: "0 -6px 20px rgba(0,0,0,0.08)", zIndex: 5 }} role="region" aria-label="Unsaved changes">
          <span className="fw-semibold">You changed {count} thing{count === 1 ? "" : "s"}.</span>
          <span className="d-flex gap-2"><Button variant="secondary" disabled={busy} onClick={() => { setDraft(base); setTouched(false); }}>Undo changes</Button><Button loading={busy} onClick={() => void save()}>Save rules</Button></span>
        </div>
      )}
    </div>
  );
}
