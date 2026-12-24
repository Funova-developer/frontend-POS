"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FaBuilding, FaDesktop, FaLock, FaPlus, FaStore, FaUsers } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { orgApi } from "../lib/api/orgApi";
import { Outlet, OutletDetail, Property, PropertyDetail } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";
import { timeAgo } from "../lib/format";
import { useTabParam } from "../lib/useTabParam";
import PageHeader from "./PageHeader";
import Button from "./ui/Button";
import ConfirmDialog from "./ui/ConfirmDialog";
import Modal from "./ui/Modal";
import Select from "./ui/Select";
import StatusChip from "./ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

const ORG_TABS = ["outlets", "properties"] as const;
type PropType = "restaurant" | "hotel" | "camp" | "other";
const TYPE_LABEL: Record<string, string> = { restaurant: "Restaurant", hotel: "Hotel", camp: "Camp", other: "Other" };
const TYPE_OPTIONS = (Object.keys(TYPE_LABEL) as PropType[]).map((v) => ({ value: v, label: TYPE_LABEL[v] }));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The server explains refusals in plain words; this only adds a short fallback. */
function errText(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message || fallback : fallback;
}

export default function OrganizationView() {
  const { hasPerm } = useAuth();
  const canManage = hasPerm("org.manage");
  const [tab, setTab] = useTabParam(ORG_TABS);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openOutlet, setOpenOutlet] = useState<string | null>(null);
  const [openProperty, setOpenProperty] = useState<string | null>(null);
  const [creating, setCreating] = useState<"outlet" | "property" | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [o, p] = await Promise.all([orgApi.listOutlets(), orgApi.listProperties()]);
      setOutlets(o);
      setProperties(p);
      setError(null);
    } catch (err) {
      setError(errText(err, "Could not load your outlets and properties."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => void loadAll(), 0);
    return () => clearTimeout(id);
  }, [loadAll]);

  const totals = useMemo(
    () => ({
      outlets: outlets.filter((o) => o.is_active !== false).length,
      people: outlets.reduce((n, o) => n + (o.people_count ?? 0), 0),
      counters: outlets.reduce((n, o) => n + (o.counter_count ?? 0), 0),
    }),
    [outlets]
  );

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        badge="Workspace Structure"
        title="Organization"
        subtitle="Your properties (a restaurant, hotel or camp) and the outlets inside them where orders are taken."
        icon={<FaBuilding size={11} />}
        actions={
          canManage ? (
            <Button size="sm" leftIcon={<FaPlus size={11} />} onClick={() => setCreating(tab === "properties" ? "property" : "outlet")}>
              {tab === "properties" ? "Add property" : "Add outlet"}
            </Button>
          ) : undefined
        }
      />

      <div className="row g-3">
        <Stat label="Outlets open" value={totals.outlets} icon={<FaStore size={14} />} />
        <Stat label="People with access" value={totals.people} icon={<FaUsers size={14} />} />
        <Stat label="Counters" value={totals.counters} icon={<FaDesktop size={14} />} />
      </div>

      <div className="d-flex flex-wrap gap-2">
        <button type="button" onClick={() => setTab("outlets")} className={`pos-pill d-inline-flex align-items-center gap-2 ${tab === "outlets" ? "active" : ""}`}>
          <FaStore size={12} /> Outlets ({outlets.length})
        </button>
        <button type="button" onClick={() => setTab("properties")} className={`pos-pill d-inline-flex align-items-center gap-2 ${tab === "properties" ? "active" : ""}`}>
          <FaBuilding size={12} /> Properties ({properties.length})
        </button>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={() => void loadAll()} />
      ) : loading ? (
        <LoadingState label="Loading..." />
      ) : tab === "outlets" ? (
        outlets.length === 0 ? (
          <EmptyState title="No outlets yet" description="An outlet is a place where orders are taken, like a dining hall or a rooftop bar." action={canManage ? <Button size="sm" onClick={() => setCreating("outlet")}>Add the first outlet</Button> : undefined} />
        ) : (
          <div className="row g-3">
            {outlets.map((o) => (
              <div className="col-12 col-md-6 col-xl-4" key={o.id}>
                <button type="button" className="fv-org-card" onClick={() => setOpenOutlet(o.id)}>
                  <div className="d-flex justify-content-between align-items-start gap-2">
                    <div style={{ minWidth: 0 }}>
                      <div className="fw-bold text-truncate">{o.name}</div>
                      <div className="small text-secondary text-truncate">{o.property_name ?? "-"}</div>
                    </div>
                    <StatusChip tone={o.is_active === false ? "neutral" : "success"}>{o.is_active === false ? "Switched off" : "Open"}</StatusChip>
                  </div>
                  <div className="fv-org-meta">
                    <span><FaUsers size={11} /> {plural(o.people_count ?? 0, "person", "people")}</span>
                    <span><FaDesktop size={11} /> {plural(o.counter_count ?? 0, "counter")}</span>
                  </div>
                </button>
              </div>
            ))}
          </div>
        )
      ) : properties.length === 0 ? (
        <EmptyState title="No properties yet" description="Add your restaurant, hotel or camp first, then its outlets." action={canManage ? <Button size="sm" onClick={() => setCreating("property")}>Add the first property</Button> : undefined} />
      ) : (
        <div className="row g-3">
          {properties.map((p) => (
            <div className="col-12 col-md-6 col-xl-4" key={p.id}>
              <button type="button" className="fv-org-card" onClick={() => setOpenProperty(p.id)}>
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <div style={{ minWidth: 0 }}>
                    <div className="fw-bold text-truncate">{p.name}</div>
                    <div className="small text-secondary text-truncate">{TYPE_LABEL[p.type ?? "restaurant"]}{p.address ? ` · ${p.address}` : ""}</div>
                  </div>
                  <StatusChip tone={p.is_active === false ? "neutral" : "success"}>{p.is_active === false ? "Switched off" : "Open"}</StatusChip>
                </div>
                <div className="fv-org-meta">
                  <span><FaStore size={11} /> {plural(p.outlet_count ?? 0, "outlet")}{p.outlet_count ? ` (${p.active_outlet_count ?? 0} open)` : ""}</span>
                </div>
              </button>
            </div>
          ))}
        </div>
      )}

      {openOutlet && <OutletModal key={openOutlet} id={openOutlet} canManage={canManage} onClose={() => setOpenOutlet(null)} onChanged={loadAll} />}
      {openProperty && <PropertyModal key={openProperty} id={openProperty} canManage={canManage} onClose={() => setOpenProperty(null)} onChanged={loadAll} onOpenOutlet={(id) => { setOpenProperty(null); setTab("outlets"); setOpenOutlet(id); }} />}
      {creating === "outlet" && <CreateOutletModal properties={properties} onClose={() => setCreating(null)} onCreated={loadAll} />}
      {creating === "property" && <CreatePropertyModal onClose={() => setCreating(null)} onCreated={loadAll} />}
    </div>
  );
}

function Stat({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="col-4">
      <div className="pos-surface p-3 h-100 d-flex align-items-center gap-3">
        <span className="fv-org-icon">{icon}</span>
        <div>
          <div className="h4 fw-bold mb-0 tabular-nums">{value}</div>
          <div className="small text-secondary">{label}</div>
        </div>
      </div>
    </div>
  );
}

function Locked({ label, value, why }: { label: string; value: string; why: string }) {
  return (
    <div className="col-sm-6">
      <div className="fv-hint d-flex align-items-center gap-1">{label} <FaLock size={9} aria-hidden /></div>
      <div className="fw-semibold">{value}</div>
      <div className="small text-secondary">{why}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ outlet */

function OutletModal({ id, canManage, onClose, onChanged }: { id: string; canManage: boolean; onClose: () => void; onChanged: () => Promise<void> }) {
  const toast = useToast();
  const [o, setO] = useState<OutletDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await orgApi.getOutlet(id);
      setO(d);
      setName(d.name);
      setError(null);
    } catch (err) {
      setError(errText(err, "Could not open this outlet."));
    }
  }, [id]);
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const rename = async () => {
    if (!o) return;
    const next = name.trim();
    if (next.length < 2) return setFormError("The name needs at least 2 letters.");
    setSaving(true);
    setFormError(null);
    try {
      await orgApi.updateOutlet(o.id, { name: next });
      toast.success("The outlet was renamed.", "Saved");
      await Promise.all([load(), onChanged()]);
    } catch (err) {
      setFormError(errText(err, "Could not save."));
    } finally {
      setSaving(false);
    }
  };

  const flip = async (on: boolean) => {
    if (!o) return;
    setToggling(true);
    setToggleError(null);
    try {
      await orgApi.updateOutlet(o.id, { is_active: on });
      toast.success(on ? "The outlet is open again." : "The outlet is switched off.", on ? "Switched on" : "Switched off");
      setConfirmOff(false);
      await Promise.all([load(), onChanged()]);
    } catch (err) {
      setToggleError(errText(err, "Could not change this outlet."));
    } finally {
      setToggling(false);
    }
  };

  const active = o?.is_active !== false;
  return (
    <Modal open onClose={onClose} title={o?.name ?? "Outlet"} description={o ? `${o.property_name ?? ""}` : undefined} size="lg">
      {error ? <ErrorState message={error} onRetry={() => void load()} /> : !o ? <LoadingState label="Loading..." /> : (
        <div className="d-flex flex-column gap-3">
          <div className="d-flex flex-wrap gap-2 align-items-center">
            <StatusChip tone={active ? "success" : "neutral"}>{active ? "Open" : "Switched off"}</StatusChip>
            <span className="small text-secondary">{plural(o.people_count ?? 0, "person", "people")} · {plural(o.counters.length, "counter")}</span>
          </div>

          <div className="row g-3">
            <Locked label="Code" value={o.code ?? "-"} why="Used in bills and reports, so it cannot change." />
            <Locked label="Currency" value={o.currency ?? "INR"} why="Bills already use it, so it cannot change." />
          </div>

          <div>
            <label className="fv-label" htmlFor="outlet-name">Outlet name</label>
            <div className="d-flex gap-2">
              <input id="outlet-name" className="fv-input" value={name} disabled={!canManage} maxLength={80} onChange={(e) => { setName(e.target.value); setFormError(null); }} onKeyDown={(e) => { if (e.key === "Enter") void rename(); }} />
              {canManage && <Button onClick={() => void rename()} loading={saving} disabled={name.trim() === o.name}>Save</Button>}
            </div>
            {formError && <div className="fv-error mt-1" role="alert">{formError}</div>}
          </div>

          <div className="pos-surface-muted p-3">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <div className="fw-semibold">Counters</div>
              <Link href="/devices" className="fv-link-btn">Manage counters</Link>
            </div>
            {o.counters.length === 0 ? <div className="small text-secondary">No counters are set up here yet.</div> : (
              <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
                {o.counters.map((c) => (
                  <li key={c.id} className="d-flex justify-content-between align-items-center gap-2">
                    <span><span className="fw-semibold">{c.name}</span> <span className="small text-secondary">{c.last_seen_at ? `seen ${timeAgo(c.last_seen_at)}` : "never connected"}</span></span>
                    <StatusChip tone={c.status === "active" ? "success" : "warning"}>{c.status === "active" ? "Working" : "Paused"}</StatusChip>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="d-flex flex-wrap gap-2">
            <Link href={`/staff?outlet=${o.id}`} className="fv-btn fv-btn-secondary fv-btn-sm"><FaUsers size={11} /> See the people here</Link>
          </div>

          {canManage && (
            <div className="pos-surface-muted p-3">
              <div className="fw-semibold mb-1">{active ? "Switch this outlet off" : "Switch this outlet on again"}</div>
              <div className="small text-secondary mb-2">
                {active
                  ? "No new orders can be taken here. Old bills and reports stay as they are. You must remove its counters first."
                  : o.property_is_active === false ? "Its property is switched off. Switch the property on first." : "Orders can be taken here again."}
              </div>
              {toggleError && !confirmOff && <div className="fv-error mb-2" role="alert">{toggleError}</div>}
              {active ? (
                <Button variant="danger-soft" size="sm" onClick={() => { setToggleError(null); setConfirmOff(true); }}>Switch off</Button>
              ) : (
                <Button variant="success-soft" size="sm" loading={toggling} disabled={o.property_is_active === false} onClick={() => void flip(true)}>Switch on</Button>
              )}
            </div>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirmOff}
        danger
        title={`Switch off ${o?.name ?? "this outlet"}?`}
        description="No new orders can be taken here until you switch it on again. Nothing already recorded is lost."
        confirmLabel="Yes, switch off"
        hint="You can switch it on again whenever you like."
        submitting={toggling}
        error={toggleError}
        onCancel={() => setConfirmOff(false)}
        onConfirm={() => void flip(false)}
      />
    </Modal>
  );
}

/* ---------------------------------------------------------------- property */

function PropertyModal({ id, canManage, onClose, onChanged, onOpenOutlet }: { id: string; canManage: boolean; onClose: () => void; onChanged: () => Promise<void>; onOpenOutlet: (id: string) => void }) {
  const toast = useToast();
  const [p, setP] = useState<PropertyDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<PropType>("restaurant");
  const [address, setAddress] = useState("");
  const [gstin, setGstin] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await orgApi.getProperty(id);
      setP(d);
      setName(d.name);
      setType((d.type ?? "restaurant") as PropType);
      setAddress(d.address ?? "");
      setGstin(d.gstin ?? "");
      setError(null);
    } catch (err) {
      setError(errText(err, "Could not open this property."));
    }
  }, [id]);
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const dirty = p && (name.trim() !== p.name || type !== (p.type ?? "restaurant") || address.trim() !== (p.address ?? "") || gstin.trim() !== (p.gstin ?? ""));

  const save = async () => {
    if (!p) return;
    if (name.trim().length < 2) return setFormError("The name needs at least 2 letters.");
    setSaving(true);
    setFormError(null);
    try {
      await orgApi.updateProperty(p.id, { name: name.trim(), type, address: address.trim() || null, gstin: gstin.trim() || null });
      toast.success("The property was updated.", "Saved");
      await Promise.all([load(), onChanged()]);
    } catch (err) {
      setFormError(errText(err, "Could not save."));
    } finally {
      setSaving(false);
    }
  };

  const flip = async (on: boolean) => {
    if (!p) return;
    setToggling(true);
    setToggleError(null);
    try {
      await orgApi.updateProperty(p.id, { is_active: on });
      toast.success(on ? "The property is open again." : "The property is switched off.", on ? "Switched on" : "Switched off");
      setConfirmOff(false);
      await Promise.all([load(), onChanged()]);
    } catch (err) {
      setToggleError(errText(err, "Could not change this property."));
    } finally {
      setToggling(false);
    }
  };

  const active = p?.is_active !== false;
  return (
    <Modal open onClose={onClose} title={p?.name ?? "Property"} description={p ? TYPE_LABEL[p.type ?? "restaurant"] : undefined} size="lg">
      {error ? <ErrorState message={error} onRetry={() => void load()} /> : !p ? <LoadingState label="Loading..." /> : (
        <div className="d-flex flex-column gap-3">
          <div className="d-flex flex-wrap gap-2 align-items-center">
            <StatusChip tone={active ? "success" : "neutral"}>{active ? "Open" : "Switched off"}</StatusChip>
            <span className="small text-secondary">Code {p.code ?? "-"}</span>
          </div>

          <div className="row g-3">
            <div className="col-sm-8">
              <label className="fv-label" htmlFor="prop-name">Name</label>
              <input id="prop-name" className="fv-input" value={name} disabled={!canManage} maxLength={80} onChange={(e) => { setName(e.target.value); setFormError(null); }} />
            </div>
            <div className="col-sm-4">
              <label className="fv-label">Kind</label>
              <Select value={type} onValueChange={(v) => setType(v as PropType)} options={TYPE_OPTIONS} disabled={!canManage} />
            </div>
            <div className="col-sm-8">
              <label className="fv-label" htmlFor="prop-addr">Address</label>
              <input id="prop-addr" className="fv-input" value={address} disabled={!canManage} maxLength={300} placeholder="Shown on bills" onChange={(e) => setAddress(e.target.value)} />
            </div>
            <div className="col-sm-4">
              <label className="fv-label" htmlFor="prop-gstin">GSTIN</label>
              <input id="prop-gstin" className="fv-input" value={gstin} disabled={!canManage} maxLength={15} placeholder="Optional" onChange={(e) => setGstin(e.target.value.toUpperCase())} />
            </div>
          </div>
          {formError && <div className="fv-error" role="alert">{formError}</div>}
          {canManage && <div><Button onClick={() => void save()} loading={saving} disabled={!dirty}>Save changes</Button></div>}

          <div className="pos-surface-muted p-3">
            <div className="fw-semibold mb-2">Outlets in this property</div>
            {p.outlets.length === 0 ? <div className="small text-secondary">No outlets yet. Add one from the Outlets tab.</div> : (
              <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
                {p.outlets.map((o) => (
                  <li key={o.id} className="d-flex justify-content-between align-items-center gap-2">
                    <button type="button" className="fv-link-btn text-start" onClick={() => onOpenOutlet(o.id)}>{o.name}</button>
                    <span className="d-flex align-items-center gap-2">
                      <span className="small text-secondary">{plural(o.people_count ?? 0, "person", "people")}</span>
                      <StatusChip tone={o.is_active === false ? "neutral" : "success"}>{o.is_active === false ? "Switched off" : "Open"}</StatusChip>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {canManage && (
            <div className="pos-surface-muted p-3">
              <div className="fw-semibold mb-1">{active ? "Switch this property off" : "Switch this property on again"}</div>
              <div className="small text-secondary mb-2">{active ? "Switch off its outlets first. Nothing already recorded is lost." : "Its outlets can then be switched on one by one."}</div>
              {toggleError && !confirmOff && <div className="fv-error mb-2" role="alert">{toggleError}</div>}
              {active ? (
                <Button variant="danger-soft" size="sm" onClick={() => { setToggleError(null); setConfirmOff(true); }}>Switch off</Button>
              ) : (
                <Button variant="success-soft" size="sm" loading={toggling} onClick={() => void flip(true)}>Switch on</Button>
              )}
            </div>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirmOff}
        danger
        title={`Switch off ${p?.name ?? "this property"}?`}
        description="Nothing already recorded is lost. You can switch it on again later."
        confirmLabel="Yes, switch off"
        hint="You can switch it on again whenever you like."
        submitting={toggling}
        error={toggleError}
        onCancel={() => setConfirmOff(false)}
        onConfirm={() => void flip(false)}
      />
    </Modal>
  );
}

/* ------------------------------------------------------------------ create */

function CreateOutletModal({ properties, onClose, onCreated }: { properties: Property[]; onClose: () => void; onCreated: () => Promise<void> }) {
  const toast = useToast();
  const open = properties.filter((p) => p.is_active !== false);
  const [name, setName] = useState("");
  const [propertyId, setPropertyId] = useState(open[0]?.id ?? "");
  const [code, setCode] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    if (name.trim().length < 2) return setErr("Give the outlet a name of at least 2 letters.");
    if (!propertyId) return setErr("Choose the property this outlet belongs to.");
    setBusy(true);
    setErr(null);
    try {
      await orgApi.createOutlet({ name: name.trim(), property_id: propertyId, code: code.trim() || undefined, currency: currency.trim() || "INR" });
      toast.success(`${name.trim()} was added.`, "Outlet added");
      await onCreated();
      onClose();
    } catch (e) {
      setErr(errText(e, "Could not add the outlet."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Add an outlet" description="A place where orders are taken, like a dining hall or rooftop bar." size="md" dirty={name !== ""}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={open.length === 0}>Add outlet</Button></>}>
      {open.length === 0 ? <EmptyState title="Add a property first" description="Every outlet belongs to a property, such as your restaurant or hotel." /> : (
        <div className="d-flex flex-column gap-3">
          <div>
            <label className="fv-label" htmlFor="new-outlet-name">Outlet name</label>
            <input id="new-outlet-name" className="fv-input" autoFocus value={name} maxLength={80} placeholder="e.g. Rooftop Bar" onChange={(e) => { setName(e.target.value); setErr(null); }} />
          </div>
          <div>
            <label className="fv-label">Property</label>
            <Select value={propertyId} onValueChange={setPropertyId} options={open.map((p) => ({ value: p.id, label: p.name }))} />
          </div>
          <div className="row g-3">
            <div className="col-6">
              <label className="fv-label" htmlFor="new-outlet-code">Code <span className="fv-opt">optional</span></label>
              <input id="new-outlet-code" className="fv-input" value={code} maxLength={20} onChange={(e) => setCode(e.target.value.toUpperCase())} />
              <div className="fv-hint">Cannot be changed later.</div>
            </div>
            <div className="col-6">
              <label className="fv-label" htmlFor="new-outlet-cur">Currency</label>
              <input id="new-outlet-cur" className="fv-input" value={currency} maxLength={3} onChange={(e) => setCurrency(e.target.value.toUpperCase())} />
              <div className="fv-hint">Cannot be changed later.</div>
            </div>
          </div>
          {err && <div className="fv-error" role="alert">{err}</div>}
        </div>
      )}
    </Modal>
  );
}

function CreatePropertyModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => Promise<void> }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [type, setType] = useState<PropType>("restaurant");
  const [address, setAddress] = useState("");
  const [gstin, setGstin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    if (name.trim().length < 2) return setErr("Give the property a name of at least 2 letters.");
    setBusy(true);
    setErr(null);
    try {
      await orgApi.createProperty({ name: name.trim(), type, address: address.trim() || undefined, gstin: gstin.trim() || undefined });
      toast.success(`${name.trim()} was added.`, "Property added");
      await onCreated();
      onClose();
    } catch (e) {
      setErr(errText(e, "Could not add the property."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Add a property" description="Your restaurant, hotel or camp. Outlets are added inside it." size="md" dirty={name !== ""}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} loading={busy}>Add property</Button></>}>
      <div className="d-flex flex-column gap-3">
        <div>
          <label className="fv-label" htmlFor="new-prop-name">Name</label>
          <input id="new-prop-name" className="fv-input" autoFocus value={name} maxLength={80} onChange={(e) => { setName(e.target.value); setErr(null); }} />
        </div>
        <div>
          <label className="fv-label">Kind</label>
          <Select value={type} onValueChange={(v) => setType(v as PropType)} options={TYPE_OPTIONS} />
        </div>
        <div>
          <label className="fv-label" htmlFor="new-prop-addr">Address <span className="fv-opt">optional</span></label>
          <input id="new-prop-addr" className="fv-input" value={address} maxLength={300} onChange={(e) => setAddress(e.target.value)} />
        </div>
        <div>
          <label className="fv-label" htmlFor="new-prop-gstin">GSTIN <span className="fv-opt">optional</span></label>
          <input id="new-prop-gstin" className="fv-input" value={gstin} maxLength={15} onChange={(e) => setGstin(e.target.value.toUpperCase())} />
        </div>
        {err && <div className="fv-error" role="alert">{err}</div>}
      </div>
    </Modal>
  );
}
