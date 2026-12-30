"use client";

import { useCallback, useEffect, useState } from "react";
import type { BlindCount, CashApi, CashSettings, DrawerMode, OpeningPolicy, SettingsDoc, SettingsVersion, VarianceAction } from "../../lib/api/cashApi";
import { BLIND_TEXT, OPENING_ORDER, OPENING_TEXT, rulesLine, VARIANCE_TEXT } from "../../lib/cashText";
import { formatRupees, paiseToInput, rupeesToPaise } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { errText, RupeeInput, when } from "./shared";
import { cardStyle, COLOR, errorStyle } from "./ui";

/** Every quarter of an hour, shown like "02:15 am". A saved time that is not on the list is kept. */
const timeOptions = (current: string) => {
  const out: { value: string; label: string }[] = [];
  for (let m = 0; m < 24 * 60; m += 15) {
    const h = Math.floor(m / 60), mm = m % 60;
    out.push({ value: `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`, label: `${String(h % 12 || 12).padStart(2, "0")}:${String(mm).padStart(2, "0")} ${h < 12 ? "am" : "pm"}` });
  }
  return current && !out.some((o) => o.value === current) ? [{ value: current, label: current }, ...out] : out;
};

function Choice<T extends string>({ value, current, onPick, title, help, disabled, badge }: { value: T; current: T; onPick: (v: T) => void; title: string; help: string; disabled?: boolean; badge?: string }) {
  const on = value === current;
  return (
    <button type="button" role="radio" aria-checked={on} disabled={disabled} onClick={() => onPick(value)} className="text-start rounded-3 p-3 w-100 h-100"
      style={{ border: `2px solid ${on ? "var(--accent)" : "var(--border-color)"}`, background: on ? "var(--accent-soft)" : "var(--bg-surface)", color: "inherit", opacity: disabled ? 0.65 : 1 }}>
      <div className="d-flex align-items-center justify-content-between gap-2">
        <span className="fw-semibold">{title}</span>
        {badge && <span className="rounded-pill px-2" style={{ fontSize: "0.68rem", background: "var(--accent)", color: "#fff" }}>{badge}</span>}
      </div>
      <div className="text-secondary mt-1" style={{ fontSize: "0.8rem" }}>{help}</div>
    </button>
  );
}

const Section = ({ title, help, children }: { title: string; help?: string; children: React.ReactNode }) => (
  <div style={{ ...cardStyle, padding: "20px 24px" }}>
    <div style={{ fontSize: 17, fontWeight: 700 }}>{title}</div>
    {help && <div style={{ fontSize: 14, color: COLOR.mute, marginBottom: 14, marginTop: 2 }}>{help}</div>}
    <div className={help ? "" : "mt-2"}>{children}</div>
  </div>
);

const Toggle = ({ on, onChange, label, help, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; help?: string; disabled?: boolean }) => (
  <label className="d-flex align-items-start gap-3" style={{ cursor: disabled ? "default" : "pointer" }}>
    <input type="checkbox" className="form-check-input mt-1" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} style={{ width: 20, height: 20, flex: "none" }} />
    <span><span className="fw-semibold d-block">{label}</span>{help && <span className="text-secondary" style={{ fontSize: "0.8rem" }}>{help}</span>}</span>
  </label>
);

/** An amount in rupees kept as paise in the draft. */
function Rupees({ label, hint, paise, onChange, disabled }: { label: string; hint?: string; paise: number; onChange: (p: number) => void; disabled?: boolean }) {
  const [text, setText] = useState(paise === 0 ? "" : paiseToInput(paise).replace(/\.00$/, ""));
  const parsed = text.trim() === "" ? 0 : rupeesToPaise(text);
  return (
    <FormField label={label} hint={hint} error={parsed === null ? "Type an amount like 500" : null}>
      {(p) => <RupeeInput {...p} value={text} placeholder="0" disabled={disabled} invalid={parsed === null} onChange={(v) => { setText(v); const n = v.trim() === "" ? 0 : rupeesToPaise(v); if (n !== null) onChange(n); }} />}
    </FormField>
  );
}

/** The owner's rules for cash at this outlet. A change counts from the NEXT shift, so a cashier is never surprised in the middle of a shift. */
export default function SettingsTab({ api, refreshKey, canEdit, onChanged, registers }: { api: CashApi; refreshKey: number; canEdit: boolean; onChanged: () => void; registers: number | null }) {
  const [doc, setDoc] = useState<SettingsDoc | null>(null);
  const [draft, setDraft] = useState<CashSettings | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [history, setHistory] = useState<SettingsVersion[] | null>(null);
  const { busy, run } = useAction();
  const load = useCallback(async () => { try { const d = await api.settings(); setDoc(d); setDraft(d.settings); setError(null); } catch (e) { setError(errText(e)); } }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  if (error && !doc) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!doc || !draft) return <LoadingState label="Loading the cash rules..." />;
  const set = <K extends keyof CashSettings>(k: K, v: CashSettings[K]) => setDraft({ ...draft, [k]: v });
  const changed = JSON.stringify(draft) !== JSON.stringify(doc.settings);
  const floatMissing = draft.shift_opening === "fixed_float" && draft.float_paise <= 0;
  const approvalNeedsLimit = false;
  const valid = !floatMissing && !approvalNeedsLimit;
  const advice: string[] = [];
  if (draft.variance_action === "none") advice.push("Ask for a note when the cash does not match. Without it, a cashier can close a short drawer without saying why.");
  if (draft.shift_opening === "manual") advice.push("A fixed float from the safe is safer than letting the cashier type the opening cash.");

  const save = async () => {
    setSaveError(null);
    const r = await run(() => api.saveSettings({ ...draft, expected_version: doc.version, reason: reason.trim() || undefined }), {
      silent: true, success: "Saved. It counts from the next shift.", onError: (_m, e) => setSaveError(errText(e)),
    });
    if (r) { setDoc(r); setDraft(r.settings); setReason(""); onChanged(); }
  };

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <div className="fw-bold">How cash works at this outlet</div>
          <div className="text-secondary" style={{ fontSize: "0.82rem" }}>{rulesLine(doc.settings)}</div>
        </div>
        <Button variant="ghost" size="sm" onClick={() => api.settingsHistory().then(setHistory).catch((e) => setSaveError(errText(e)))}>See earlier versions</Button>
      </div>
      {!canEdit && <div className="fv-banner" role="status">Only the owner or a general manager can change these rules. You can read them here.</div>}
      <div className="fv-banner" role="status">A change counts from the <strong className="mx-1">next</strong> shift. Shifts that are open now keep the rules they started with.</div>

      <Section title="When a cashier opens a shift" help="Where the opening cash of the drawer comes from.">
        <div className="row g-2" role="radiogroup" aria-label="Opening cash">
          {OPENING_ORDER.map((p) => (
            <div key={p} className="col-12 col-md-6"><Choice<OpeningPolicy> value={p} current={draft.shift_opening} onPick={(v) => set("shift_opening", v)} title={OPENING_TEXT[p].title} help={OPENING_TEXT[p].help} disabled={!canEdit} badge={p === "fixed_float" ? "Recommended" : undefined} /></div>
          ))}
        </div>
        {draft.shift_opening === "fixed_float" && <div className="mt-3" style={{ maxWidth: 320 }}><Rupees label="Float for every drawer" hint="This much is taken from the safe at opening and goes back at closing." paise={draft.float_paise} onChange={(v) => set("float_paise", v)} disabled={!canEdit} /></div>}
        {floatMissing && <div className="text-danger mt-1" style={{ fontSize: "0.82rem" }}>Choose the float amount.</div>}
      </Section>

      <Section title="Close the day by itself" help="If nobody closes the day, the system does it at this time. Forgotten counters go to the safe as the book expects, marked &quot;not counted&quot;.">
        <Toggle on={draft.auto_close_enabled} onChange={(v) => set("auto_close_enabled", v)} disabled={!canEdit} label="Close the day automatically" help="Counters still open are closed, the cash day is closed and the day's sales report (Z-report) is closed too." />
        {draft.auto_close_enabled && (
          <div className="mt-3" style={{ maxWidth: 260 }}>
            <FormField label="Close at" hint="Outlet time. A time after midnight, like 02:00, belongs to the day that just ended.">{(p) => <Select id={p.id} disabled={!canEdit} value={draft.auto_close_time} onValueChange={(v) => v && set("auto_close_time", v)} options={timeOptions(draft.auto_close_time)} aria-label="Close at" />}</FormField>
          </div>
        )}
        <div className="text-secondary mt-3" style={{ fontSize: "0.82rem" }}>
          The owner&apos;s day report is sent when the day closes. Create it once in <a href="/reports?tab=schedules">Reports, then Schedules</a>, and choose &quot;when the day closes&quot;. A day with no sales and no cash moves is skipped. A day with open bills is tried again until the bills are settled.
        </div>
      </Section>

      {registers !== 1 && <Section title="Who may use a drawer" help="Whether a drawer belongs to the person who opened it.">
        <div className="row g-2" role="radiogroup" aria-label="Drawer owner">
          <div className="col-12 col-md-6"><Choice<DrawerMode> value="shared" current={draft.drawer_mode} onPick={(v) => set("drawer_mode", v)} disabled={!canEdit} title="Shared counter" help="Any cashier can take payment on an open drawer, and any cashier can close it. Fits a counter where people swap." /></div>
          <div className="col-12 col-md-6"><Choice<DrawerMode> value="personal" current={draft.drawer_mode} onPick={(v) => set("drawer_mode", v)} disabled={!canEdit} title="One drawer per cashier" help="Only the cashier who opened the drawer takes cash on it. A manager can step in. Every rupee has one name on it." /></div>
        </div>
      </Section>}

      <Section title="Counting at closing" help="What the cashier sees while he counts, and how.">
        <div className="row g-2" role="radiogroup" aria-label="Blind count">
          {(["off", "cashier", "everyone"] as BlindCount[]).map((b) => (
            <div key={b} className="col-12 col-md-4"><Choice<BlindCount> value={b} current={draft.blind_count} onPick={(v) => set("blind_count", v)} title={BLIND_TEXT[b].title} help={BLIND_TEXT[b].help} disabled={!canEdit} /></div>
          ))}
        </div>
        <div className="mt-3"><Toggle on={draft.require_denominations} onChange={(v) => set("require_denominations", v)} disabled={!canEdit} label="Count notes and coins one by one" help="The cashier has to type how many of each note and coin, instead of one total." /></div>
      </Section>

      <Section title="When the cash does not match" help="What happens when the counted cash is different from what the drawer should hold.">
        <div className="row g-2 mb-3" role="radiogroup" aria-label="Difference rule">
          {(["none", "note", "approval"] as VarianceAction[]).map((v) => (
            <div key={v} className="col-12 col-md-4"><Choice<VarianceAction> value={v} current={draft.variance_action} onPick={(x) => set("variance_action", x)} title={VARIANCE_TEXT[v].title} help={VARIANCE_TEXT[v].help} disabled={!canEdit} badge={v === "note" ? "Recommended" : undefined} /></div>
          ))}
        </div>
        <div style={{ maxWidth: 320 }}><Rupees label="A difference up to this is fine" hint="Small differences from coins and rounding are not worth a note." paise={draft.variance_tolerance_paise} onChange={(v) => set("variance_tolerance_paise", v)} disabled={!canEdit} /></div>
      </Section>

      <Section title="Limits and alerts">
        <div className="row g-3">
          <div className="col-12 col-md-6"><Rupees label="Pay-out that needs a manager" hint="Cash taken out of a drawer above this needs a manager's approval. Leave empty for no limit." paise={draft.paid_out_limit_paise} onChange={(v) => set("paid_out_limit_paise", v)} disabled={!canEdit} /></div>
          <div className="col-12 col-md-6"><Rupees label="Ask the cashier to move cash to the safe above" hint="When a drawer holds more than this, the counter reminds the cashier. Leave empty to switch off." paise={draft.drop_alert_paise} onChange={(v) => set("drop_alert_paise", v)} disabled={!canEdit} /></div>
        </div>
        <div className="mt-3"><Toggle on={draft.day_close_needs_settled_bills} onChange={(v) => set("day_close_needs_settled_bills", v)} disabled={!canEdit} label="Every bill must be settled before the day closes" help="Open bills block closing the day, so no sale is left out of the cash." /></div>
      </Section>

      <Section title="Petty box" help="A second, small box for daily costs like tea, ice and gas, kept apart from the safe.">
        <Toggle on={draft.petty_enabled} onChange={(v) => set("petty_enabled", v)} disabled={!canEdit} label="Use a petty box at this outlet" />
        {draft.petty_enabled && (
          <div className="row g-3 mt-1">
            <div className="col-12 col-md-6"><Rupees label="Keep about this much in it" hint="Used as the target when you top it up." paise={draft.petty_target_paise} onChange={(v) => set("petty_target_paise", v)} disabled={!canEdit} /></div>
            <div className="col-12 col-md-6"><Rupees label="Warn me when it falls below" hint="Shows on the overview. Leave empty to switch off." paise={draft.petty_low_paise} onChange={(v) => set("petty_low_paise", v)} disabled={!canEdit} /></div>
          </div>
        )}
      </Section>

      {canEdit && advice.length > 0 && (
        <div className="fv-banner fv-banner-warn d-block" role="status"><div className="fw-semibold mb-1">A suggestion</div>{advice.map((a) => <div key={a}>• {a}</div>)}</div>
      )}

      {canEdit && (
        <div className="d-flex flex-column gap-3" style={{ ...cardStyle, padding: "16px 20px", position: "sticky", bottom: 8, boxShadow: "0 -4px 16px rgba(0,0,0,0.08)" }}>
          {saveError && <div role="alert" style={errorStyle}>{saveError} {saveError.includes("changed these settings") && <Button size="sm" variant="secondary" onClick={() => { setSaveError(null); void load(); }}>Reload</Button>}</div>}
          <FormField label="Why are you changing it?" optional hint="Saved with this version, so everybody can see later why it was changed.">{(p) => <input {...p} className="fv-input" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />}</FormField>
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <span className="text-secondary" style={{ fontSize: "0.82rem" }}>Version {doc.version}{doc.changed_by_name ? `, last changed by ${doc.changed_by_name}` : ""}{doc.updated_at ? ` on ${when(doc.updated_at)}` : ""}</span>
            <div className="d-flex gap-2">
              <Button variant="secondary" disabled={!changed || busy} onClick={() => { setDraft(doc.settings); setSaveError(null); }}>Undo my changes</Button>
              <Button onClick={() => void save()} loading={busy} disabled={!changed || !valid}>Save the rules</Button>
            </div>
          </div>
        </div>
      )}

      <Modal open={!!history} onClose={() => setHistory(null)} title="Earlier versions" description="Every time the rules were changed, with who did it and why." size="lg" footer={<Button variant="secondary" onClick={() => setHistory(null)}>Close</Button>}>
        {history?.map((h) => (
          <div key={h.version} className="py-2 border-top">
            <div className="d-flex justify-content-between gap-2"><strong>Version {h.version}</strong><span className="text-secondary">{when(h.created_at)}, {h.changed_by_name ?? "-"}</span></div>
            <div className="text-secondary" style={{ fontSize: "0.85rem" }}>{rulesLine(h.settings)}{h.settings.shift_opening === "fixed_float" ? ` · float ${formatRupees(h.settings.float_paise)}` : ""}</div>
            {h.reason && <div style={{ fontSize: "0.85rem" }}>Why: {h.reason}</div>}
          </div>
        ))}
      </Modal>
    </div>
  );
}
