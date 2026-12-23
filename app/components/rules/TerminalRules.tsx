"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaDesktop, FaLock } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { orgApi } from "../../lib/api/orgApi";
import { DevicePolicyView, DeviceRule, PartialDeviceRule } from "../../lib/api/types";
import { ApiError } from "../../lib/apiClient";
import Button from "../ui/Button";
import Select from "../ui/Select";
import StatusChip from "../ui/StatusChip";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { KIND_LABEL, hoursText, minutesText } from "./ruleText";

const KINDS = ["", "pos", "waiter", "kds", "kiosk", "manager", "hub"];
const FIELDS: (keyof DeviceRule)[] = ["pin_mode", "pin_length", "idle_lock_minutes", "offline_hours", "max_devices_per_outlet"];

function summary(r: DeviceRule): string {
  return `${r.pin_mode === "name_pin" ? "Name + PIN" : "PIN only"}, ${r.pin_length} digits · locks after ${minutesText(r.idle_lock_minutes)} · works offline for ${hoursText(r.offline_hours)} · up to ${r.max_devices_per_outlet} per outlet`;
}

export default function TerminalRules() {
  const { hasPerm } = useAuth();
  const toast = useToast();
  const canEdit = hasPerm("device.policy.manage");
  const [view, setView] = useState<DevicePolicyView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState("");
  const [draft, setDraft] = useState<DeviceRule | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setView(await orgApi.getDevicePolicy());
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load the counter rules.");
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const current = useMemo(() => {
    if (!view) return null;
    return kind ? view.by_kind[kind] : { ceiling: view.ceiling, effective: view.effective };
  }, [view, kind]);
  const own = useMemo(() => view?.chosen.find((c) => (c.kind ?? "") === kind), [view, kind]);
  const values = draft ?? current?.effective ?? null;

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!view || !current || !values) return <LoadingState label="Loading counter rules..." />;
  const ceil = current.ceiling;
  const dirty = draft !== null && FIELDS.some((f) => draft[f] !== current.effective[f]);
  const set = <K extends keyof DeviceRule>(k: K, v: DeviceRule[K]) => { setDraft({ ...values, [k]: v }); setSaveError(null); };
  const num = (k: "pin_length" | "idle_lock_minutes" | "offline_hours" | "max_devices_per_outlet", v: string) => set(k, Number(v.replace(/\D/g, "")) as never);

  const problems: string[] = [];
  if (values.pin_length < ceil.pin_length || values.pin_length > 8) problems.push(`PIN length must be ${ceil.pin_length} to 8 digits.`);
  if (values.offline_hours < 0 || values.offline_hours > ceil.offline_hours) problems.push(`Offline time can be at most ${hoursText(ceil.offline_hours)}.`);
  if (values.max_devices_per_outlet < 1 || values.max_devices_per_outlet > ceil.max_devices_per_outlet) problems.push(`Between 1 and ${ceil.max_devices_per_outlet} counters per outlet.`);
  if (values.idle_lock_minutes < 0 || values.idle_lock_minutes > 120 || (ceil.idle_lock_minutes > 0 && (values.idle_lock_minutes === 0 || values.idle_lock_minutes > ceil.idle_lock_minutes)))
    problems.push(ceil.idle_lock_minutes > 0 ? `Locking is required: 1 to ${ceil.idle_lock_minutes} minutes.` : "Lock time is 0 (never) to 120 minutes.");

  const save = async (reset = false) => {
    setSaving(true);
    setSaveError(null);
    const rule: PartialDeviceRule = reset
      ? { pin_mode: null, pin_length: null, idle_lock_minutes: null, offline_hours: null, max_devices_per_outlet: null }
      : { pin_mode: values.pin_mode, pin_length: values.pin_length, idle_lock_minutes: values.idle_lock_minutes, offline_hours: values.offline_hours, max_devices_per_outlet: values.max_devices_per_outlet };
    try {
      setView(await orgApi.saveDevicePolicy(kind || null, rule));
      setDraft(null);
      toast.success(reset ? "This kind now follows the general rule." : "Counters will follow this from their next contact with the server.", reset ? "Rule removed" : "Rules saved");
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Could not save the rules.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pos-surface p-3 p-md-4 d-flex flex-column gap-3">
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
        <div>
          <h2 className="h6 fw-bold mb-1 d-flex align-items-center gap-2"><FaDesktop size={13} /> Counter and device rules</h2>
          <div className="small text-secondary">How PIN sign-in, locking and offline work on your counters and handhelds. Each device follows these rules when it next contacts the server.</div>
        </div>
        {!canEdit && <StatusChip tone="neutral" dot={false}><FaLock size={9} className="me-1" /> View only</StatusChip>}
      </div>

      <div className="row g-2 align-items-end">
        <div className="col-12 col-md-6">
          <label className="fv-label">Rules for</label>
          <Select value={kind} onValueChange={(v) => { setKind(v); setDraft(null); setSaveError(null); }}
            options={KINDS.map((k) => ({ value: k, label: k ? KIND_LABEL[k] : "All devices (general rule)", description: k && view.chosen.some((c) => c.kind === k) ? "Has its own rule" : undefined }))} />
        </div>
        <div className="col-12 col-md-6 small text-secondary">
          {kind ? (own ? <StatusChip tone="info">Own rule for this kind</StatusChip> : "No own rule: it follows the general rule.") : "Applies to every kind of device unless a kind has its own rule."}
        </div>
      </div>

      <div>
        <div className="fv-label mb-2">How staff sign in at the counter</div>
        <div className="row g-2" role="radiogroup" aria-label="Counter sign-in">
          {([["pin_only", "Just the PIN", "One quick PIN. Best for a busy shared counter."], ["name_pin", "Pick the name, then the PIN", "Safer: a PIN alone is never enough. Managers always pick their name."]] as const).map(([v, t, d]) => {
            const locked = ceil.pin_mode === "name_pin" && v === "pin_only";
            return (
              <div className="col-12 col-md-6" key={v}>
                <button type="button" role="radio" aria-checked={values.pin_mode === v} disabled={!canEdit || locked} className="fv-choice h-100" onClick={() => set("pin_mode", v)}>
                  <span className="fv-choice-text"><span className="fv-choice-title">{t}{locked && <FaLock size={10} />}</span><span className="small text-secondary">{locked ? "Funova requires names for your business." : d}</span></span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="row g-3">
        <NumberField id="r-pin" label="PIN length (digits)" value={values.pin_length} disabled={!canEdit} onChange={(v) => num("pin_length", v)}
          hint={`${ceil.pin_length} to 8. Longer is safer. Existing PINs keep working until changed.`} />
        <NumberField id="r-idle" label="Lock the screen after (minutes)" value={values.idle_lock_minutes} disabled={!canEdit} onChange={(v) => num("idle_lock_minutes", v)}
          hint={ceil.idle_lock_minutes > 0 ? `Required. At most ${minutesText(ceil.idle_lock_minutes)}.` : "0 = never lock. Locked screens ask for the PIN again."} />
        <NumberField id="r-off" label="Keep working without internet (hours)" value={values.offline_hours} disabled={!canEdit} onChange={(v) => num("offline_hours", v)}
          hint={`0 = not at all. At most ${hoursText(ceil.offline_hours)}. After this the device must reach the server to continue.`} />
        <NumberField id="r-max" label="Devices allowed per outlet" value={values.max_devices_per_outlet} disabled={!canEdit} onChange={(v) => num("max_devices_per_outlet", v)}
          hint={`1 to ${ceil.max_devices_per_outlet}. Removed devices do not count.`} />
      </div>

      <div className="pos-surface-muted p-3 small">
        <div className="fv-hint mb-1">What this means</div>
        {summary(values)}
      </div>

      {problems.length > 0 && <ul className="fv-error mb-0 ps-3">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
      {saveError && <div className="fv-error" role="alert">{saveError}</div>}
      {canEdit && (
        <div className="d-flex flex-wrap gap-2">
          <Button onClick={() => void save(false)} loading={saving} disabled={!dirty || problems.length > 0}>Save rules</Button>
          {dirty && <Button variant="ghost" onClick={() => { setDraft(null); setSaveError(null); }}>Undo changes</Button>}
          {kind && own && <Button variant="danger-soft" onClick={() => void save(true)} disabled={saving}>Use the general rule</Button>}
        </div>
      )}
    </div>
  );
}

function NumberField({ id, label, value, hint, disabled, onChange }: { id: string; label: string; value: number; hint: string; disabled: boolean; onChange: (v: string) => void }) {
  return (
    <div className="col-12 col-md-6">
      <label className="fv-label" htmlFor={id}>{label}</label>
      <input id={id} className="fv-input" inputMode="numeric" value={String(value)} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
      <div className="fv-hint">{hint}</div>
    </div>
  );
}
