"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaStore } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { InvoiceSeries, OutletSettings, OutletSettingsResponse, diningApi } from "../lib/api/diningApi";
import { orgApi } from "../lib/api/orgApi";
import { PosDevice } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";
import { GST_STATES, gstinState } from "../lib/gstStates";
import { formatBp, percentToBp } from "../lib/money";
import { Form, diffSettings, toForm } from "../lib/setupHelpers";
import { useAction } from "../lib/useAction";
import { useOutletChoice } from "../lib/useOutletChoice";
import PageHeader from "./PageHeader";
import ReadOnlyNote from "./setup/ReadOnlyNote";
import Switch from "./setup/Switch";
import Button from "./ui/Button";
import ConfirmDialog from "./ui/ConfirmDialog";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import Select from "./ui/Select";
import StatusChip from "./ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

const TAX_MODES = [
  { value: "regular", label: "Registered for GST", description: "Charges GST and gives tax invoices." },
  { value: "composition", label: "Composition scheme", description: "Pays a fixed share of sales. Cannot charge GST to guests. Gives a Bill of Supply." },
  { value: "unregistered", label: "Not registered for GST", description: "No GST. Gives a plain bill." },
];
const TAX_DISPLAY = [
  { value: "per_item", label: "Each tax rate decides", description: "Every item follows its own tax setting." },
  { value: "inclusive", label: "Menu price already has GST", description: "The guest pays the menu price. The bill shows the GST inside it." },
  { value: "exclusive", label: "GST is added on top", description: "The bill adds GST to the menu price." },
];
const ROUNDING = [{ value: "none", label: "No rounding" }, { value: "nearest_rupee", label: "To the nearest rupee" }, { value: "up", label: "Always up" }, { value: "down", label: "Always down" }];
const LANGS = [{ value: "en", label: "English" }, { value: "hi", label: "Hindi" }, { value: "bilingual", label: "English and Hindi" }];
const PAPER = [{ value: "58", label: "58 mm (small roll)" }, { value: "80", label: "80 mm (standard roll)" }];

export default function OutletSettingsView() {
  const { can } = useAuth();
  const { outlets, outletId, setOutletId, error: outletError, loading: outletsLoading } = useOutletChoice(["outlet.settings.view", "outlet.settings.manage"]);
  const canManage = !!outletId && can("outlet.settings.manage", outletId);
  const { run, busy } = useAction();
  const [data, setData] = useState<OutletSettingsResponse | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [series, setSeries] = useState<InvoiceSeries[] | null>(null);
  const [counters, setCounters] = useState<PosDevice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [seriesModal, setSeriesModal] = useState(false);
  const [retiring, setRetiring] = useState<InvoiceSeries | null>(null);

  const load = useCallback(async () => {
    if (!outletId) return;
    try {
      const [s, list] = await Promise.all([diningApi.getSettings(outletId), diningApi.listSeries(outletId).catch(() => [] as InvoiceSeries[])]);
      setData(s); setForm(toForm(s.settings)); setSeries(list); setError(null); setSaveError(null);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the settings."); }
  }, [outletId]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => { if (outletId) void orgApi.listDevices().then((d) => setCounters(d.filter((x) => x.outlet_id === outletId && x.status === "active"))).catch(() => setCounters([])); }, [outletId]);

  const base = useMemo(() => (data ? toForm(data.settings) : null), [data]);
  const changes = useMemo(() => (base && form ? diffSettings(base, form) : {}), [base, form]);
  const dirty = Object.keys(changes).length > 0;
  const set = (k: keyof OutletSettings, v: string | boolean) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const text = (k: keyof OutletSettings) => String(form?.[k] ?? "");

  const errs = useMemo(() => {
    const e: Record<string, string> = {};
    if (!form) return e;
    const mode = form.tax_mode as string;
    if ((mode === "regular" || mode === "composition") && !String(form.gstin).trim()) e.gstin = "A GST number is needed for this tax setting.";
    else if (String(form.gstin).trim() && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(String(form.gstin).trim().toUpperCase())) e.gstin = "A GST number has 15 characters, like 07ABCDE1234F1Z5.";
    if (mode === "composition") { const bp = percentToBp(String(form.composition_rate_bp)); if (bp === null || bp > 10000) e.composition = "Type the rate in percent, like 5."; }
    if (form.service_charge_enabled) { const bp = percentToBp(String(form.service_charge_bp)); if (bp === null || bp > 2500) e.service = "Service charge is at most 25%. Type it like 5 or 10."; }
    if (String(form.pincode).trim() && !/^\d{6}$/.test(String(form.pincode).trim())) e.pincode = "A PIN code has 6 digits.";
    if (String(form.fssai_number).trim() && !/^\d{14}$/.test(String(form.fssai_number).trim())) e.fssai = "An FSSAI number has 14 digits.";
    if (String(form.email).trim() && !/^\S+@\S+\.\S+$/.test(String(form.email).trim())) e.email = "This email does not look right.";
    const off = Number(form.offline_window_hours);
    if (!Number.isInteger(off) || off < 1 || off > 168) e.offline = "Hours, from 1 to 168 (7 days).";
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(form.business_day_cutoff))) e.cutoff = "Time like 04:00.";
    return e;
  }, [form]);

  const stateMismatch = form && gstinState(String(form.gstin)) && form.state_code && gstinState(String(form.gstin)) !== form.state_code;

  const save = async () => {
    setTouched(true); setSaveError(null);
    if (!data || !form || Object.keys(errs).length > 0 || !dirty) return;
    const res = await run(() => diningApi.saveSettings(outletId, { ...changes, expected_version: data.version }), {
      success: "The settings were saved.", successTitle: "Saved", silent: false,
      onError: (m, e) => setSaveError(e instanceof ApiError && e.code === "VERSION_CONFLICT" ? "Somebody else saved these settings first. Reload to see their changes, then make yours again." : m),
    });
    if (res) { setData(res); setForm(toForm(res.settings)); setTouched(false); }
  };

  if (outletsLoading) return <LoadingState label="Loading settings..." />;
  if (outletError) return <ErrorState message={outletError} />;
  const dis = !canManage;

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Outlet" title="Outlet settings" icon={<FaStore />}
        subtitle="What is printed on every bill of this outlet: business name, GST, service charge, rounding and bill numbers. Changes apply to new bills only." />
      {!canManage && <ReadOnlyNote what="these settings" />}
      {outlets.length > 1 && <div style={{ maxWidth: 320 }}><Select value={outletId} onValueChange={(v) => { setOutletId(v); setData(null); setForm(null); setSeries(null); setTouched(false); }} options={outlets.map((o) => ({ value: o.id, label: o.name }))} aria-label="Outlet" /></div>}

      {error ? <ErrorState message={error} onRetry={() => void load()} /> : !data || !form ? <LoadingState label="Loading settings..." /> : (
        <>
          {data.derived.warnings.length > 0 && <div className="fv-notice fv-notice-warn" role="note"><strong>Please check:</strong><ul className="mb-0 mt-1">{data.derived.warnings.map((w) => <li key={w.field + w.message}>{w.message}</li>)}</ul></div>}
          <div className="pos-surface p-3 p-md-4 d-flex flex-column gap-3">
            <div className="fv-section-title">Business and address</div>
            <fieldset disabled={dis} className="border-0 p-0 m-0"><div className="row g-3">
              <div className="col-12 col-md-6"><FormField label="Name as registered" optional hint="The name on the GST certificate.">{(p) => <input className="fv-input" {...p} value={text("legal_name")} maxLength={150} onChange={(e) => set("legal_name", e.target.value)} />}</FormField></div>
              <div className="col-12 col-md-6"><FormField label="Name guests know" optional hint="Printed at the top of the bill.">{(p) => <input className="fv-input" {...p} value={text("trade_name")} maxLength={150} onChange={(e) => set("trade_name", e.target.value)} />}</FormField></div>
              <div className="col-12 col-md-6"><FormField label="Address line 1" optional>{(p) => <input className="fv-input" {...p} value={text("address_line1")} maxLength={150} onChange={(e) => set("address_line1", e.target.value)} />}</FormField></div>
              <div className="col-12 col-md-6"><FormField label="Address line 2" optional>{(p) => <input className="fv-input" {...p} value={text("address_line2")} maxLength={150} onChange={(e) => set("address_line2", e.target.value)} />}</FormField></div>
              <div className="col-6 col-md-3"><FormField label="City" optional>{(p) => <input className="fv-input" {...p} value={text("city")} maxLength={80} onChange={(e) => set("city", e.target.value)} />}</FormField></div>
              <div className="col-6 col-md-3"><FormField label="State" optional>{(p) => <Select id={p.id} value={text("state_code")} onValueChange={(v) => set("state_code", v)} placeholder="Choose a state" options={[{ value: "", label: "Not set" }, ...GST_STATES.map((s) => ({ value: s.code, label: s.name }))]} />}</FormField></div>
              <div className="col-6 col-md-3"><FormField label="PIN code" optional error={touched ? errs.pincode : null}>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={text("pincode")} maxLength={6} onChange={(e) => set("pincode", e.target.value)} />}</FormField></div>
              <div className="col-6 col-md-3"><FormField label="Phone" optional>{(p) => <input className="fv-input" {...p} value={text("phone")} maxLength={20} onChange={(e) => set("phone", e.target.value)} />}</FormField></div>
              <div className="col-12 col-md-6"><FormField label="Email on the bill" optional error={touched ? errs.email : null}>{(p) => <input className="fv-input" {...p} value={text("email")} maxLength={150} onChange={(e) => set("email", e.target.value)} />}</FormField></div>
            </div></fieldset>
          </div>

          <div className="pos-surface p-3 p-md-4 d-flex flex-column gap-3">
            <div className="fv-section-title">GST and food licence</div>
            <fieldset disabled={dis} className="border-0 p-0 m-0"><div className="row g-3">
              <div className="col-12 col-md-6"><FormField label="GST registration">{(p) => <Select id={p.id} value={text("tax_mode")} onValueChange={(v) => set("tax_mode", v)} options={TAX_MODES} />}</FormField></div>
              <div className="col-12 col-md-6"><FormField label="GST number" required={form.tax_mode !== "unregistered"} optional={form.tax_mode === "unregistered"} error={touched ? errs.gstin : null} hint={stateMismatch ? <span style={{ color: "var(--warning, #8a5a00)" }}>The first two digits of this number do not match the state chosen above.</span> : "15 characters."}>{(p) => <input className="fv-input" {...p} value={text("gstin")} maxLength={15} onChange={(e) => set("gstin", e.target.value.toUpperCase())} />}</FormField></div>
              {form.tax_mode === "composition" && <div className="col-6 col-md-3"><FormField label="Composition rate (%)" required error={touched ? errs.composition : null} hint="Restaurants: 5.">{(p) => <input className="fv-input" {...p} inputMode="decimal" value={text("composition_rate_bp")} onChange={(e) => set("composition_rate_bp", e.target.value)} />}</FormField></div>}
              <div className="col-12 col-md-6"><FormField label="How GST is shown on bills">{(p) => <Select id={p.id} value={text("tax_display")} onValueChange={(v) => set("tax_display", v)} options={TAX_DISPLAY} />}</FormField></div>
              <div className="col-12 col-md-6 d-flex align-items-end"><Switch checked={!!form.prices_include_tax} onChange={(v) => set("prices_include_tax", v)} label="New items: price already includes GST" hint="Only the default for items you add later." /></div>
              <div className="col-12 col-md-6"><FormField label="FSSAI number" optional error={touched ? errs.fssai : null} hint="14 digits.">{(p) => <input className="fv-input" {...p} inputMode="numeric" value={text("fssai_number")} maxLength={14} onChange={(e) => set("fssai_number", e.target.value)} />}</FormField></div>
              <div className="col-12 col-md-6 d-flex align-items-end"><Switch checked={!!form.show_fssai_on_bill} onChange={(v) => set("show_fssai_on_bill", v)} label="Print the FSSAI number on the bill" /></div>
            </div></fieldset>
            <div className="fv-hint">Bills of this outlet are titled <strong>{data.derived.bill_title}</strong>{data.derived.charges_gst_to_guest ? " and GST is charged to the guest." : " and GST is not charged to the guest."} Financial year {data.derived.financial_year}.</div>
          </div>

          <div className="pos-surface p-3 p-md-4 d-flex flex-column gap-3">
            <div className="fv-section-title">Service charge, rounding and the day</div>
            <fieldset disabled={dis} className="border-0 p-0 m-0"><div className="row g-3 align-items-end">
              <div className="col-12 col-md-6"><Switch checked={!!form.service_charge_enabled} onChange={(v) => set("service_charge_enabled", v)} label="Add a service charge to bills" hint="Voluntary for the guest. Off by default." /></div>
              {form.service_charge_enabled && <div className="col-6 col-md-3"><FormField label="Service charge (%)" error={touched ? errs.service : null} hint={`Now ${formatBp(percentToBp(text("service_charge_bp")) ?? undefined)}. At most 25%.`}>{(p) => <input className="fv-input" {...p} inputMode="decimal" value={text("service_charge_bp")} onChange={(e) => set("service_charge_bp", e.target.value)} />}</FormField></div>}
              <div className="col-12 col-md-4"><FormField label="Round the bill total">{(p) => <Select id={p.id} value={text("rounding_mode")} onValueChange={(v) => set("rounding_mode", v)} options={ROUNDING} />}</FormField></div>
              <div className="col-6 col-md-4"><FormField label="Time zone" hint="Like Asia/Kolkata.">{(p) => <input className="fv-input" {...p} value={text("timezone")} onChange={(e) => set("timezone", e.target.value)} />}</FormField></div>
              <div className="col-6 col-md-4"><FormField label="The business day ends at" error={touched ? errs.cutoff : null} hint="04:00 means sales until 3:59 am count for the day before.">{(p) => <input className="fv-input" {...p} value={text("business_day_cutoff")} placeholder="04:00" onChange={(e) => set("business_day_cutoff", e.target.value)} />}</FormField></div>
              <div className="col-6 col-md-4"><FormField label="Counters may sell offline for (hours)" error={touched ? errs.offline : null} hint="1 to 168. Default 72.">{(p) => <input className="fv-input" {...p} inputMode="numeric" value={text("offline_window_hours")} onChange={(e) => set("offline_window_hours", e.target.value)} />}</FormField></div>
            </div></fieldset>
          </div>

          <div className="pos-surface p-3 p-md-4 d-flex flex-column gap-3">
            <div className="fv-section-title">How the bill looks</div>
            <fieldset disabled={dis} className="border-0 p-0 m-0"><div className="row g-3">
              <div className="col-6 col-md-3"><FormField label="Paper">{(p) => <Select id={p.id} value={text("paper_width_mm")} onValueChange={(v) => set("paper_width_mm", v)} options={PAPER} />}</FormField></div>
              <div className="col-6 col-md-3"><FormField label="Language">{(p) => <Select id={p.id} value={text("bill_language")} onValueChange={(v) => set("bill_language", v)} options={LANGS} />}</FormField></div>
              <div className="col-12 col-md-6"><FormField label="Top of the bill" optional hint="A line like “Thank you for visiting”.">{(p) => <input className="fv-input" {...p} value={text("bill_header")} maxLength={300} onChange={(e) => set("bill_header", e.target.value)} />}</FormField></div>
              <div className="col-12"><FormField label="Bottom of the bill" optional>{(p) => <input className="fv-input" {...p} value={text("bill_footer")} maxLength={300} onChange={(e) => set("bill_footer", e.target.value)} />}</FormField></div>
            </div></fieldset>
            <div className="fv-hint">Logo upload comes later.</div>
          </div>

          {canManage && (
            <div className="fv-savebar" role="region" aria-label="Save changes">
              <div className="small">{saveError ? <span role="alert" style={{ color: "var(--danger, #b3261e)" }}>{saveError}</span> : dirty ? "You have unsaved changes." : `Saved. Version ${data.version}.`}</div>
              <div className="d-flex gap-2">
                {saveError && saveError.startsWith("Somebody") && <Button variant="secondary" onClick={() => void load()}>Reload</Button>}
                <Button variant="secondary" disabled={!dirty || busy} onClick={() => { setForm(base); setTouched(false); setSaveError(null); }}>Undo changes</Button>
                <Button onClick={() => void save()} disabled={!dirty} loading={busy}>Save settings</Button>
              </div>
            </div>
          )}

          <div className="pos-surface p-3 p-md-4 d-flex flex-column gap-3">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div><div className="fv-section-title mb-1">Bill numbers</div><div className="small text-secondary">Every bill number starts with the code of its series, then the financial year, then a running number. Numbers never restart inside a financial year and a series is never deleted, only retired.</div></div>
              {canManage && <Button size="sm" onClick={() => setSeriesModal(true)}>Add a bill series</Button>}
            </div>
            {series === null ? <LoadingState label="Loading..." /> : series.length === 0 ? <EmptyState title="No bill series yet" description="A shared series is made by the server when the first bill is printed. Add your own series to give a counter its own numbers." /> : (
              <div className="table-responsive"><table className="table fv-table align-middle mb-0">
                <thead><tr><th>Series</th><th>Used by</th><th>Next bill number</th><th>Status</th><th /></tr></thead>
                <tbody>{series.map((s) => (
                  <tr key={s.id} style={s.is_active ? undefined : { opacity: 0.6 }}>
                    <td><div className="fw-semibold">{s.code}</div>{s.label && <div className="small text-secondary">{s.label}</div>}</td>
                    <td>{s.terminal_id ? counters.find((c) => c.id === s.terminal_id)?.name ?? "One counter" : "The whole outlet"}</td>
                    <td className="small">{s.next_example ?? "-"}</td>
                    <td><StatusChip tone={s.is_active ? "success" : "neutral"}>{s.is_active ? "In use" : "Retired"}</StatusChip></td>
                    <td className="text-end">{canManage && s.is_active && <Button size="sm" variant="danger-soft" onClick={() => setRetiring(s)}>Retire</Button>}</td>
                  </tr>))}</tbody></table></div>
            )}
          </div>
        </>
      )}

      {seriesModal && <SeriesModal outletId={outletId} counters={counters.filter((c) => ["pos", "hub", "manager"].includes(String(c.kind)))} onClose={() => setSeriesModal(false)} onSaved={load} />}
      <ConfirmDialog open={!!retiring} title={`Retire series ${retiring?.code ?? ""}?`} description="No new bill will use it. Old bills keep their numbers. A retired series cannot be started again." confirmLabel="Retire series" danger submitting={busy}
        hint="Make sure another series is in use first, or counters will use the shared one." onCancel={() => setRetiring(null)}
        onConfirm={() => { const s = retiring; if (s) void run(() => diningApi.retireSeries(outletId, s.id), { success: "The series was retired.", successTitle: "Retired", onSuccess: async () => { setRetiring(null); await load(); } }); }} />
    </div>
  );
}

function SeriesModal({ outletId, counters, onClose, onSaved }: { outletId: string; counters: PosDevice[]; onClose: () => void; onSaved: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [counter, setCounter] = useState("");
  const [touched, setTouched] = useState(false);
  const err = /^[A-Z0-9]{1,4}$/.test(code) ? null : "1 to 4 capital letters or numbers, like RS1A.";
  const save = async () => {
    setTouched(true);
    if (err) return;
    const ok = await run(() => diningApi.createSeries(outletId, { code, ...(label.trim() ? { label: label.trim() } : {}), ...(counter ? { terminal_id: counter } : {}) }), { success: "The bill series was added.", successTitle: "Added" });
    if (ok) { await onSaved(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title="Add a bill series" size="sm" dismissible={!busy} dirty={!!code}
      description="A short code that starts every bill number of the series. It cannot be used twice in the business."
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Add series</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="Code" required error={touched ? err : null}>{(p) => <input className="fv-input" {...p} value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="RS1A" />}</FormField>
        <FormField label="Name for people" optional>{(p) => <input className="fv-input" {...p} value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} placeholder="Counter 1" />}</FormField>
        <FormField label="Used by" optional hint="Leave empty for a series shared by the whole outlet.">{(p) => <Select id={p.id} value={counter} onValueChange={setCounter} options={[{ value: "", label: "The whole outlet" }, ...counters.map((c) => ({ value: c.id, label: c.name }))]} />}</FormField>
      </div>
    </Modal>
  );
}
