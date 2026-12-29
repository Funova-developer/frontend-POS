"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FaBuilding, FaImage, FaPen, FaPlus, FaTrash } from "react-icons/fa";
import { listOf, type Bank, type InvoicingApi, type Registration, type RegistrationBody } from "../../lib/api/invoicingApi";
import { logoFileProblem, prepareLogo } from "../../lib/logoImage";
import { gstinProblem, ifscProblem, panOfGstin, pinProblem, stateOfGstin } from "../../lib/invoiceText";
import { useToast } from "../../context/ToastContext";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { Card, Chip, COLOR } from "../cash/ui";
import Select from "../ui/Select";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { errText } from "./shared";

/** The GST registrations (GSTINs) your invoices are issued under, with the bank details printed on them. */
export default function RegistrationsTab({ api, canEdit }: { api: InvoicingApi; canEdit: boolean }) {
  const [rows, setRows] = useState<Registration[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Registration | "new" | null>(null);
  const toast = useToast();
  const load = useCallback(async () => { try { setRows(listOf(await api.registrations())); setError(null); } catch (e) { setError(errText(e)); } }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows) return <LoadingState label="Loading your GST details..." />;
  return (
    <div>
      <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-3">
        <p className="text-secondary mb-0" style={{ fontSize: "0.88rem", maxWidth: 560 }}>Your business name, GSTIN, address and bank account. They are printed in the “Billed by” part of every invoice.</p>
        {canEdit && <Button leftIcon={<FaPlus />} onClick={() => setForm("new")}>Add GST details</Button>}
      </div>
      {!rows.length ? <EmptyState title="No GST details yet" description={canEdit ? "Add your GSTIN first. Without it no invoice can be made." : "Ask the owner to add the GSTIN. Without it no invoice can be made."} /> : (
        <div className="row g-3">
          {rows.map((r) => (
            <div className="col-12 col-lg-6" key={r.id}>
              <Card top={r.is_default ? COLOR.good : undefined} style={{ height: "100%" }}>
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <div><div className="fw-bold">{r.label}</div><div className="text-secondary" style={{ fontSize: "0.85rem" }}>{r.legal_name}</div></div>
                  <div className="d-flex gap-1 flex-wrap justify-content-end">{r.is_default && <Chip tone="green">Default</Chip>}{!r.is_active && <Chip tone="grey">Switched off</Chip>}</div>
                </div>
                <dl className="mt-2 mb-2" style={{ fontSize: "0.85rem" }}>
                  <div className="d-flex gap-2"><dt style={{ minWidth: 70, color: COLOR.mute, fontWeight: 500 }}>GSTIN</dt><dd className="mb-1 fw-semibold">{r.gstin}</dd></div>
                  <div className="d-flex gap-2"><dt style={{ minWidth: 70, color: COLOR.mute, fontWeight: 500 }}>State</dt><dd className="mb-1">{r.state ?? "—"}</dd></div>
                  <div className="d-flex gap-2"><dt style={{ minWidth: 70, color: COLOR.mute, fontWeight: 500 }}>Address</dt><dd className="mb-1">{[r.address_line1, r.city, r.pincode].filter(Boolean).join(", ")}</dd></div>
                  <div className="d-flex gap-2"><dt style={{ minWidth: 70, color: COLOR.mute, fontWeight: 500 }}>Bank</dt><dd className="mb-1">{r.bank ? `${r.bank.bank_name} · ${r.bank.account_number}` : "Not added: the invoice will not show bank details."}</dd></div>
                </dl>
                <LogoBox api={api} reg={r} canEdit={canEdit} onChanged={() => void load()} />
                {canEdit && <Button variant="soft" size="sm" leftIcon={<FaPen />} onClick={() => setForm(r)}>Change</Button>}
              </Card>
            </div>
          ))}
        </div>
      )}
      {form && <RegistrationForm api={api} reg={form === "new" ? null : form} first={!rows.length} onClose={() => setForm(null)} onSaved={(r) => { toast.success(`${r.label} is saved.`, "Saved"); setForm(null); void load(); }} />}
    </div>
  );
}

/** The logo printed at the top right of this registration's invoices. */
function LogoBox({ api, reg, canEdit, onChanged }: { api: InvoicingApi; reg: Registration; canEdit: boolean; onChanged: () => void }) {
  const toast = useToast();
  const [src, setSrc] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let url: string | null = null; let gone = false;
    if (reg.has_logo) api.logo(reg.id).then((r) => { if (gone) return; url = URL.createObjectURL(r.blob); setSrc(url); }).catch(() => { if (!gone) setSrc(null); });
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [api, reg.id, reg.has_logo]);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    const bad = logoFileProblem(f); if (bad) { toast.error(bad, "Logo"); return; }
    setBusy(true);
    try { const p = await prepareLogo(f); URL.revokeObjectURL(p.preview); await api.setLogo(reg.id, p.base64); toast.success("The logo is saved. It prints on every invoice from now on.", "Logo saved"); onChanged(); }
    catch (e) { toast.error(errText(e), "Logo not saved"); }
    finally { setBusy(false); if (file.current) file.current.value = ""; }
  };
  const remove = async () => { setBusy(true); try { await api.removeLogo(reg.id); toast.success("The logo is removed.", "Logo removed"); onChanged(); } catch (e) { toast.error(errText(e), "Not removed"); } finally { setBusy(false); } };
  if (!reg.has_logo && !canEdit) return null;
  return (
    <div className="d-flex align-items-center gap-3 mb-3 p-2 rounded-3 border" style={{ background: "var(--bg-surface, #fff)" }}>
      <div className="d-flex align-items-center justify-content-center rounded-2 border" style={{ width: 88, height: 56, background: "#fff", overflow: "hidden" }}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="Your logo" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
        ) : <FaImage className="text-secondary" />}
      </div>
      <div className="flex-grow-1" style={{ fontSize: "0.82rem" }}>
        <div className="fw-semibold">Logo on invoices</div>
        <div className="text-secondary">{reg.has_logo ? "Printed at the top right of every invoice." : "No logo yet. PNG or JPEG; big pictures are made smaller for you."}</div>
      </div>
      {canEdit && (
        <div className="d-flex gap-1">
          <input ref={file} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => void pick(e.target.files?.[0])} />
          <Button variant="secondary" size="sm" loading={busy} onClick={() => file.current?.click()}>{reg.has_logo ? "Change" : "Upload"}</Button>
          {reg.has_logo && <Button variant="ghost" size="sm" iconOnly aria-label="Remove the logo" disabled={busy} onClick={() => void remove()}><FaTrash /></Button>}
        </div>
      )}
    </div>
  );
}

interface RForm { label: string; legal_name: string; trade_name: string; gstin: string; pan: string; address_line1: string; address_line2: string; city: string; pincode: string; phone: string; email: string; terms: string; bank: { account_name: string; account_number: string; ifsc: string; bank_name: string; account_type: "current" | "savings"; upi_id: string }; is_default: boolean; is_active: boolean }

function RegistrationForm({ api, reg, first, onClose, onSaved }: { api: InvoicingApi; reg: Registration | null; first: boolean; onClose: () => void; onSaved: (r: Registration) => void }) {
  const [f, setF] = useState<RForm>({
    label: reg?.label ?? "", legal_name: reg?.legal_name ?? "", trade_name: reg?.trade_name ?? "", gstin: reg?.gstin ?? "", pan: reg?.pan ?? "", address_line1: reg?.address_line1 ?? "", address_line2: reg?.address_line2 ?? "",
    city: reg?.city ?? "", pincode: reg?.pincode ?? "", phone: reg?.phone ?? "", email: reg?.email ?? "", terms: reg?.terms ?? "",
    bank: { account_name: reg?.bank?.account_name ?? "", account_number: reg?.bank?.account_number ?? "", ifsc: reg?.bank?.ifsc ?? "", bank_name: reg?.bank?.bank_name ?? "", account_type: reg?.bank?.account_type ?? "current", upi_id: reg?.bank?.upi_id ?? "" },
    is_default: reg?.is_default ?? first, is_active: reg?.is_active ?? true,
  });
  const [touched, setTouched] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<RForm>) => setF((x) => ({ ...x, ...patch }));
  const setBank = (patch: Partial<RForm["bank"]>) => setF((x) => ({ ...x, bank: { ...x.bank, ...patch } }));
  const bankAny = Object.entries(f.bank).some(([k, v]) => k !== "account_type" && String(v).trim());
  const p: Record<string, string> = {};
  if (f.label.trim().length < 2) p.label = "Give this a short name, like Main shop.";
  if (f.legal_name.trim().length < 2) p.legal_name = "Type the name as on your GST certificate.";
  const g = gstinProblem(f.gstin); if (g) p.gstin = g;
  if (f.address_line1.trim().length < 2) p.address_line1 = "Type the address.";
  if (f.pincode.trim() && pinProblem(f.pincode)) p.pincode = pinProblem(f.pincode)!;
  if (bankAny) {
    if (f.bank.account_name.trim().length < 2) p.account_name = "Type the account holder name.";
    if (!/^\d{6,20}$/.test(f.bank.account_number.trim())) p.account_number = "An account number has 6 to 20 digits.";
    if (ifscProblem(f.bank.ifsc)) p.ifsc = ifscProblem(f.bank.ifsc)!;
    if (f.bank.bank_name.trim().length < 2) p.bank_name = "Type the bank name.";
  }
  const onGstin = (v: string) => { const x = v.toUpperCase().replace(/\s/g, ""); set({ gstin: x, ...(x.length === 15 ? { pan: panOfGstin(x) } : {}) }); };
  const save = async () => {
    setTouched(true); if (Object.keys(p).length) return;
    setBusy(true); setError(null);
    const t = (s: string) => s.trim();
    const bank: Bank | null = bankAny ? { account_name: t(f.bank.account_name), account_number: t(f.bank.account_number), ifsc: t(f.bank.ifsc).toUpperCase(), bank_name: t(f.bank.bank_name), account_type: f.bank.account_type, ...(t(f.bank.upi_id) ? { upi_id: t(f.bank.upi_id) } : {}) } : null;
    const body: RegistrationBody = {
      label: t(f.label), legal_name: t(f.legal_name), trade_name: t(f.trade_name) || null, gstin: t(f.gstin).toUpperCase(), pan: panOfGstin(f.gstin), address_line1: t(f.address_line1), address_line2: t(f.address_line2) || null,
      city: t(f.city) || null, pincode: t(f.pincode) || null, phone: t(f.phone) || null, email: t(f.email) || null, bank, terms: t(f.terms) || null, is_default: f.is_default,
    };
    try { onSaved(reg ? await api.editRegistration(reg.id, { ...body, is_active: f.is_active }) : await api.addRegistration(body)); }
    catch (e) { setError(errText(e)); } finally { setBusy(false); }
  };
  const e = (k: string) => (touched ? p[k] ?? null : null);
  return (
    <Modal open onClose={onClose} title={reg ? "Change GST details" : "Add GST details"} description="Printed in the “Billed by” part of every invoice." icon={<FaBuilding />} size="lg" dismissible={!busy} dirty
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button loading={busy} onClick={() => void save()}>Save</Button></>}>
      {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
      <div className="row g-3">
        <div className="col-md-4"><FormField label="Short name" required hint="Only for you, like “Main shop”" error={e("label")}>{(x) => <input className="fv-input" {...x} value={f.label} maxLength={100} autoFocus onChange={(ev) => set({ label: ev.target.value })} />}</FormField></div>
        <div className="col-md-8"><FormField label="Legal name" required hint="As on the GST certificate" error={e("legal_name")}>{(x) => <input className="fv-input" {...x} value={f.legal_name} maxLength={150} onChange={(ev) => set({ legal_name: ev.target.value })} />}</FormField></div>
        <div className="col-md-6"><FormField label="GSTIN" required hint={f.gstin.length === 15 && stateOfGstin(f.gstin) ? `State: ${stateOfGstin(f.gstin)} · PAN: ${panOfGstin(f.gstin)}` : "15 characters"} error={e("gstin")}>{(x) => <input className="fv-input" {...x} value={f.gstin} maxLength={15} onChange={(ev) => onGstin(ev.target.value)} />}</FormField></div>
        <div className="col-md-6"><FormField label="Trade name" optional>{(x) => <input className="fv-input" {...x} value={f.trade_name} maxLength={150} onChange={(ev) => set({ trade_name: ev.target.value })} />}</FormField></div>
        <div className="col-12"><FormField label="Address" required error={e("address_line1")}>{(x) => <input className="fv-input" {...x} value={f.address_line1} maxLength={150} onChange={(ev) => set({ address_line1: ev.target.value })} />}</FormField></div>
        <div className="col-md-4"><FormField label="City" optional>{(x) => <input className="fv-input" {...x} value={f.city} maxLength={80} onChange={(ev) => set({ city: ev.target.value })} />}</FormField></div>
        <div className="col-md-4"><FormField label="PIN code" optional error={e("pincode")}>{(x) => <input className="fv-input" {...x} value={f.pincode} inputMode="numeric" maxLength={6} onChange={(ev) => set({ pincode: ev.target.value.replace(/\D/g, "") })} />}</FormField></div>
        <div className="col-md-4"><FormField label="Phone" optional>{(x) => <input className="fv-input" {...x} value={f.phone} maxLength={20} onChange={(ev) => set({ phone: ev.target.value })} />}</FormField></div>
        <div className="col-12"><FormField label="Email" optional>{(x) => <input className="fv-input" {...x} type="email" value={f.email} maxLength={150} onChange={(ev) => set({ email: ev.target.value })} />}</FormField></div>
        <div className="col-12"><div className="fw-bold mt-2" style={{ fontSize: "0.9rem" }}>Bank details <span className="fv-opt">(printed on the invoice so clients can pay you)</span></div></div>
        <div className="col-md-6"><FormField label="Account holder" error={e("account_name")}>{(x) => <input className="fv-input" {...x} value={f.bank.account_name} maxLength={150} onChange={(ev) => setBank({ account_name: ev.target.value })} />}</FormField></div>
        <div className="col-md-6"><FormField label="Account number" error={e("account_number")}>{(x) => <input className="fv-input" {...x} value={f.bank.account_number} inputMode="numeric" maxLength={20} onChange={(ev) => setBank({ account_number: ev.target.value.replace(/\D/g, "") })} />}</FormField></div>
        <div className="col-md-4"><FormField label="IFSC" error={e("ifsc")}>{(x) => <input className="fv-input" {...x} value={f.bank.ifsc} maxLength={11} onChange={(ev) => setBank({ ifsc: ev.target.value.toUpperCase() })} />}</FormField></div>
        <div className="col-md-4"><FormField label="Bank name" error={e("bank_name")}>{(x) => <input className="fv-input" {...x} value={f.bank.bank_name} maxLength={100} onChange={(ev) => setBank({ bank_name: ev.target.value })} />}</FormField></div>
        <div className="col-md-4"><FormField label="Account type">{(x) => <Select id={x.id} value={f.bank.account_type} onValueChange={(v) => setBank({ account_type: v as "current" | "savings" })} options={[{ value: "current", label: "Current" }, { value: "savings", label: "Savings" }]} />}</FormField></div>
        <div className="col-12"><FormField label="UPI ID" optional>{(x) => <input className="fv-input" {...x} value={f.bank.upi_id} maxLength={80} onChange={(ev) => setBank({ upi_id: ev.target.value })} />}</FormField></div>
        <div className="col-12"><FormField label="Terms printed at the bottom" optional>{(x) => <textarea className="fv-input" {...x} rows={2} maxLength={1000} value={f.terms} onChange={(ev) => set({ terms: ev.target.value })} />}</FormField></div>
        <div className="col-12 d-flex flex-column gap-2">
          <label className="d-flex align-items-center gap-2"><input type="checkbox" checked={f.is_default} disabled={reg?.is_default} onChange={(ev) => set({ is_default: ev.target.checked })} /> Use this one first when making a new invoice</label>
          {reg && <label className="d-flex align-items-center gap-2"><input type="checkbox" checked={f.is_active} disabled={reg.is_default} onChange={(ev) => set({ is_active: ev.target.checked })} /> This GSTIN is active</label>}
        </div>
      </div>
    </Modal>
  );
}
