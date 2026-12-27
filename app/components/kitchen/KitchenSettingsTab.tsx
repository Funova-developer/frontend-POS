"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { type KdsApi, type KdsSettings } from "../../lib/api/kdsApi";
import { ApiError } from "../../lib/apiClient";
import { useToast } from "../../context/ToastContext";
import { KDS_NUMBERS, kdsDiff, kdsProblems } from "../../lib/kitchenText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { Choice, Section, Toggle } from "../qr/shared";

/** Timers, colours, sound and course rules of the kitchen screens. Saved together with one button. */
export default function KitchenSettingsTab({ api, canManage, onSaved }: { api: KdsApi; canManage: boolean; onSaved: (s: KdsSettings) => void }) {
  const [base, setBase] = useState<KdsSettings | null>(null);
  const [draft, setDraft] = useState<KdsSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const { run, busy } = useAction();
  const toast = useToast();
  const load = useCallback(async () => {
    try { const s = await api.settings(); setBase(s); setDraft(s); setError(null); } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the kitchen rules."); }
  }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  const problems = useMemo(() => (draft ? kdsProblems(draft) : {}), [draft]);
  const patch = useMemo(() => (base && draft ? kdsDiff(base, draft) : {}), [base, draft]);
  const count = Object.keys(patch).length;

  if (error && !draft) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!draft || !base) return <LoadingState label="Loading the kitchen rules..." />;
  const set = <K extends keyof KdsSettings>(k: K, v: KdsSettings[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const save = async () => {
    setTouched(true);
    if (Object.keys(problems).length) { toast.warning("Fix the red parts first.", "Not saved"); return; }
    const ok = await run(() => api.saveSettings(patch, base.version), {
      success: "Kitchen rules saved. Screens use them within a few seconds.", successTitle: "Saved", silent: true,
      onError: (m, e) => {
        const conflict = e instanceof ApiError && (e.status === 409);
        toast.error(conflict ? "Someone else changed the rules a moment ago. The latest is loaded, please check and save again." : m, conflict ? "Changed by someone else" : "Not saved");
        if (conflict) void api.settings().then((s) => { setBase(s); setDraft(s); });
      },
    });
    if (ok) { setBase(ok); setDraft(ok); setTouched(false); onSaved(ok); }
  };
  const ro = !canManage;
  const num = (key: (typeof KDS_NUMBERS)[number]["key"]) => {
    const r = KDS_NUMBERS.find((x) => x.key === key)!;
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
      <Section title="Timers and colours" subtitle="When a ticket turns yellow and red, and how long things stay on the screen.">
        <div className="row g-3">{(["default_prep_minutes", "warn_at_percent", "late_at_percent", "ready_keep_minutes", "station_capacity"] as const).map(num)}</div>
      </Section>
      <Section title="Courses" subtitle="For tables that order starters and mains together.">
        <Toggle label="Hold later courses" help="Main course dishes wait on hold until the kitchen fires them." checked={draft.hold_later_courses} disabled={ro} onChange={(v) => set("hold_later_courses", v)} />
        <div className="py-2">
          <div className="fw-semibold mb-2" style={{ fontSize: "0.9rem" }}>The next course is fired when the earlier one is</div>
          <Choice label="Fire when" value={draft.fire_on} onChange={(v) => !ro && set("fire_on", v)} options={[
            { value: "ready", label: "Ready", help: "The next course starts as soon as the earlier one is cooked." },
            { value: "served", label: "Handed over", help: "The next course starts only after the waiter takes the earlier one." },
          ]} />
        </div>
        <Toggle label="Group dishes by course on the ticket" checked={draft.group_by_course} disabled={ro} onChange={(v) => set("group_by_course", v)} />
      </Section>
      <Section title="What the cook sees" subtitle="Sound and details on the ticket.">
        <Toggle label="Sound for a new ticket" checked={draft.sound_new} disabled={ro} onChange={(v) => set("sound_new", v)} />
        <Toggle label="Sound when a ticket is late" checked={draft.sound_late} disabled={ro} onChange={(v) => set("sound_late", v)} />
        <Toggle label="Show allergens" checked={draft.show_allergens} disabled={ro} onChange={(v) => set("show_allergens", v)} />
        <Toggle label="Show dish names in the local language" checked={draft.show_local_names} disabled={ro} onChange={(v) => set("show_local_names", v)} />
      </Section>
      <Section title="Cleaning up" subtitle="How long old tickets and silent screens are kept in view.">
        <div className="row g-3">{(["history_minutes", "stale_after_hours", "screen_offline_after_seconds"] as const).map(num)}</div>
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
