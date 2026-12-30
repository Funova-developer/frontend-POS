"use client";

import { useCallback, useEffect, useState } from "react";
import { FaPen, FaSearch, FaUserTie } from "react-icons/fa";
import { listOf, type Client, type InvoicingApi } from "../../lib/api/invoicingApi";
import { blankParty, panOfGstin, partyBody, partyProblems, stateOfGstin, type PartyForm } from "../../lib/invoiceText";
import { useToast } from "../../context/ToastContext";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { Card, Chip, COLOR, Grid, th, td, Tile } from "../cash/ui";
import { CatAvatar } from "../expenses/shared";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { errText, StatePick } from "./shared";

const HOVER = "color-mix(in srgb, var(--accent) 9%, transparent)";
const fromClient = (c: Client): PartyForm => ({ name: c.name, gstin: c.gstin ?? "", pan: c.pan ?? "", state_code: c.state_code ?? "", address_line1: c.address_line1 ?? "", address_line2: c.address_line2 ?? "", city: c.city ?? "", pincode: c.pincode ?? "", email: c.email ?? "", phone: c.phone ?? "" });

/** The businesses you send invoices to. */
export default function ClientsTab({ api, canEdit, addSignal = 0 }: { api: InvoicingApi; canEdit: boolean; addSignal?: number }) {
  const [clients, setClients] = useState<Client[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<Client | "new" | null>(null);
  const [seen, setSeen] = useState(addSignal);
  if (addSignal !== seen) { setSeen(addSignal); if (canEdit) setForm("new"); }
  const toast = useToast();
  const load = useCallback(async () => {
    try { setClients(listOf(await api.clients({ search: search.trim() || undefined }))); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, search]);
  useEffect(() => { const t = setTimeout(() => void load(), 250); return () => clearTimeout(t); }, [load]);

  if (error && !clients) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!clients) return <LoadingState label="Loading your clients..." />;
  const active = clients.filter((c) => c.is_active).length;
  return (
    <div className="d-flex flex-column gap-3">
      <Grid min={210}>
        <Tile fill="theme" label="Clients" value={String(clients.length)} hint={`${active} active`} />
        <Tile top={COLOR.good} label="With GSTIN" value={String(clients.filter((c) => c.gstin).length)} hint="Business clients" />
      </Grid>
      <Card pad="16px 20px">
        <div className="d-flex flex-wrap gap-3 justify-content-between align-items-center">
          <div style={{ position: "relative", width: 340, maxWidth: "100%" }}>
            <FaSearch aria-hidden="true" style={{ position: "absolute", left: 14, top: 14, color: COLOR.mute, fontSize: 13 }} />
            <input className="fv-input" style={{ paddingLeft: 38 }} placeholder="Search by name or GSTIN" aria-label="Search clients" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
      </Card>
      <Card pad="0">
        {!clients.length ? (
          <EmptyState title={search ? "No client matches" : "No clients yet"} description={search ? "Try another name or GSTIN." : "Add the businesses you bill. You pick them again and again while making invoices."} />
        ) : (
          <div className="table-responsive">
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 760 }}>
              <thead><tr><th style={th}>Client</th><th style={th}>GSTIN</th><th style={th}>State</th><th style={th}>Contact</th><th style={{ ...th, textAlign: "right" }}>Actions</th></tr></thead>
              <tbody>
                {clients.map((c) => (
                  <tr key={c.id} style={{ opacity: c.is_active ? 1 : 0.6 }} onMouseEnter={(e) => { e.currentTarget.style.background = HOVER; }} onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
                    <td style={{ ...td, verticalAlign: "middle" }}><div className="d-flex align-items-center gap-3"><CatAvatar name={c.name} /><div><div style={{ fontWeight: 700 }}>{c.name}</div>{!c.is_active && <Chip tone="grey">Switched off</Chip>}</div></div></td>
                    <td style={{ ...td, verticalAlign: "middle" }}>{c.gstin ? <span style={{ fontWeight: 600 }}>{c.gstin}</span> : <Chip tone="grey">No GSTIN</Chip>}</td>
                    <td style={{ ...td, verticalAlign: "middle" }}>{c.state ?? "—"}</td>
                    <td style={{ ...td, verticalAlign: "middle", color: COLOR.mute }}>{[c.email, c.phone].filter(Boolean).join(" · ") || "—"}</td>
                    <td style={{ ...td, verticalAlign: "middle", textAlign: "right" }}>{canEdit && <Button variant="soft" size="sm" leftIcon={<FaPen />} onClick={() => setForm(c)}>Edit</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {form && <ClientForm api={api} client={form === "new" ? null : form} onClose={() => setForm(null)} onSaved={(c) => { toast.success(`${c.name} is saved.`, "Saved"); setForm(null); void load(); }} />}
    </div>
  );
}

/** Add or change a client. Also used while making an invoice. */
export function ClientForm({ api, client, onClose, onSaved }: { api: InvoicingApi; client: Client | null; onClose: () => void; onSaved: (c: Client) => void }) {
  const [f, setF] = useState<PartyForm>(client ? fromClient(client) : blankParty());
  const [active, setActive] = useState(client?.is_active ?? true);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const p = partyProblems(f, { gstinRequired: false, addressRequired: false });
  const set = (patch: Partial<PartyForm>) => setF((x) => ({ ...x, ...patch }));
  const onGstin = (v: string) => {
    const g = v.toUpperCase().replace(/\s/g, "");
    const patch: Partial<PartyForm> = { gstin: g };
    if (g.length === 15) { const st = g.slice(0, 2); if (stateOfGstin(g)) patch.state_code = st; patch.pan = panOfGstin(g); }
    set(patch);
  };
  const save = async () => {
    setTouched(true);
    if (Object.keys(p).length) return;
    setBusy(true); setError(null);
    try {
      const body = partyBody(f);
      const saved = client ? await api.editClient(client.id, { ...body, ...(f.gstin.trim() ? {} : { gstin: null }), is_active: active } as never) : await api.addClient(body as never);
      onSaved(saved);
    } catch (e) { setError(errText(e)); } finally { setBusy(false); }
  };
  const err = (k: keyof PartyForm) => (touched ? p[k] ?? null : null);
  return (
    <Modal open onClose={onClose} title={client ? "Change client" : "Add a client"} description="Their GSTIN fills the state and PAN by itself." icon={<FaUserTie />} size="lg" dismissible={!busy} dirty
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button loading={busy} onClick={() => void save()}>Save client</Button></>}>
      {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
      <div className="row g-3">
        <div className="col-12"><FormField label="Company or person name" required error={err("name")}>{(x) => <input className="fv-input" {...x} value={f.name} maxLength={150} autoFocus onChange={(e) => set({ name: e.target.value })} />}</FormField></div>
        <div className="col-md-6"><FormField label="GSTIN" optional hint="Leave empty for a client without GST. The state and PAN fill by themselves." error={err("gstin")}>{(x) => <input className="fv-input" {...x} value={f.gstin} maxLength={15} onChange={(e) => onGstin(e.target.value)} placeholder="15 characters" />}</FormField></div>
        <div className="col-md-6"><FormField label="PAN" optional error={err("pan")}>{(x) => <input className="fv-input" {...x} value={f.pan} maxLength={10} onChange={(e) => set({ pan: e.target.value.toUpperCase() })} />}</FormField></div>
        <div className="col-md-6"><FormField label="State" optional hint="Decides CGST + SGST or IGST on the invoice.">{(x) => <StatePick id={x.id} value={f.state_code} onChange={(v) => set({ state_code: v })} />}</FormField></div>
        <div className="col-md-6"><FormField label="City" optional>{(x) => <input className="fv-input" {...x} value={f.city} maxLength={80} onChange={(e) => set({ city: e.target.value })} />}</FormField></div>
        <div className="col-12"><FormField label="Address" optional>{(x) => <input className="fv-input" {...x} value={f.address_line1} maxLength={150} onChange={(e) => set({ address_line1: e.target.value })} />}</FormField></div>
        <div className="col-md-4"><FormField label="PIN code" optional error={err("pincode")}>{(x) => <input className="fv-input" {...x} value={f.pincode} inputMode="numeric" maxLength={6} onChange={(e) => set({ pincode: e.target.value.replace(/\D/g, "") })} />}</FormField></div>
        <div className="col-md-4"><FormField label="Email" optional error={err("email")}>{(x) => <input className="fv-input" {...x} type="email" value={f.email} maxLength={150} onChange={(e) => set({ email: e.target.value })} />}</FormField></div>
        <div className="col-md-4"><FormField label="Phone" optional>{(x) => <input className="fv-input" {...x} value={f.phone} maxLength={20} onChange={(e) => set({ phone: e.target.value })} />}</FormField></div>
        {client && <div className="col-12"><label className="d-flex align-items-center gap-2"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> <span>This client is active (switch off to hide them from new invoices)</span></label></div>}
      </div>
    </Modal>
  );
}
