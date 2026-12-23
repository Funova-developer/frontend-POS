"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FaDesktop, FaPlus, FaQrcode } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { orgApi } from "../lib/api/orgApi";
import { Outlet, PairingCode, PosDevice } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";
import { agoFromSeconds, timeAgo } from "../lib/format";
import { useTabParam } from "../lib/useTabParam";
import DeviceModal from "./devices/DeviceModal";
import PairWizard from "./devices/PairWizard";
import TillPins from "./devices/TillPins";
import { KINDS, deviceState, kindShort } from "./devices/deviceText";
import PageHeader from "./PageHeader";
import Button from "./ui/Button";
import Select from "./ui/Select";
import StatusChip from "./ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

const TABS = ["devices", "pins"] as const;

export default function DevicesView() {
  const { can, hasPerm } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useTabParam(TABS, "devices");
  const [devices, setDevices] = useState<PosDevice[] | null>(null);
  const [codes, setCodes] = useState<PairingCode[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [clock, setClock] = useState(0);
  const [outletId, setOutletId] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<PosDevice | null>(null);
  const [pairing, setPairing] = useState(false);
  const canManage = hasPerm("device.manage");

  const load = useCallback(async () => {
    try {
      const [d, o, c] = await Promise.all([orgApi.listDevices(), orgApi.listOutlets(), orgApi.listPairingCodes().catch(() => [] as PairingCode[])]);
      setDevices(d);
      setOutlets(o);
      setCodes(c);
      setNow(Date.now());
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load the devices.");
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);
  // Online dots must follow reality. Every 3 seconds, while this page is in view, ask the small "who is online" question and update the dots,
  // the counts and the "last seen" text in place. The whole list is read again every 30 seconds (new counters, renames) and at once when
  // the answer shows a counter we do not know. Coming back to the tab refreshes everything immediately.
  const lastFull = useRef(0);
  useEffect(() => {
    let stopped = false;
    let busy = false;
    const full = async () => { lastFull.current = Date.now(); await load(); };
    const poll = async () => {
      if (stopped || busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        if (Date.now() - lastFull.current > 30000) { await full(); return; }
        const p = await orgApi.devicePresence();
        if (stopped) return;
        let unknown = false;
        setDevices((cur) => {
          if (!cur) return cur;
          const byId = new Map(p.data.map((x) => [x.id, x]));
          const known = new Set(cur.map((d) => d.id));
          unknown = p.data.some((x) => !known.has(x.id)) || cur.some((d) => d.status !== "revoked" && !byId.has(d.id));
          return cur.map((d) => { const x = byId.get(d.id); return x ? { ...d, status: x.status, online: x.online, seconds_since_seen: x.seconds_since_seen, last_seen_at: x.last_seen_at, wipe_requested: x.wipe_requested, app_version: x.app_version ?? d.app_version } : d; });
        });
        setNow(Date.now());
        setClock(Date.now());
        if (unknown) await full();
      } catch { /* a missed check is fine: the next one runs in 3 seconds */ } finally { busy = false; }
    };
    const refreshAll = () => { if (document.visibilityState === "visible") void full(); };
    const t = setInterval(() => void poll(), 3000);
    const clock = setInterval(() => setClock(Date.now()), 5000);   // "x sec ago" keeps counting between answers
    document.addEventListener("visibilitychange", refreshAll);
    window.addEventListener("focus", refreshAll);
    return () => { stopped = true; clearInterval(t); clearInterval(clock); document.removeEventListener("visibilitychange", refreshAll); window.removeEventListener("focus", refreshAll); };
  }, [load]);
  const seenText = (d: PosDevice) => {
    if (!d.last_seen_at) return "Never";
    if (typeof d.seconds_since_seen === "number" && now > 0) return agoFromSeconds(d.seconds_since_seen + Math.max(0, clock - now) / 1000);
    return timeAgo(d.last_seen_at);
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (devices ?? []).filter((d) =>
      (!outletId || d.outlet_id === outletId) && (!kind || d.kind === kind) &&
      (status ? (status === "online" ? d.online && d.status === "active" : d.status === status) : d.status !== "revoked") &&
      (!q || d.name.toLowerCase().includes(q) || (d.station ?? "").toLowerCase().includes(q)));
  }, [devices, outletId, kind, status, search]);

  const live = (devices ?? []).filter((d) => d.status !== "revoked");
  const onlineNow = live.filter((d) => d.online && d.status === "active").length;
  const paused = live.filter((d) => d.status === "suspended").length;

  const cancelCode = async (c: PairingCode) => {
    try { await orgApi.deletePairingCode(c.id); toast.success("The code no longer works.", "Code cancelled"); await load(); }
    catch (e) { toast.error(e instanceof ApiError ? e.message : "Could not cancel the code.", "Failed"); }
  };

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Devices" title="Counters & devices" icon={<FaDesktop />}
        subtitle="Every counter, captain handheld and kitchen screen paired with your business. Pair new ones, pause or remove them, and give staff their PINs."
        actions={canManage ? <Button leftIcon={<FaPlus size={11} />} onClick={() => setPairing(true)}>Pair a device</Button> : undefined} />

      <div className="fv-tabs" role="tablist">
        {([["devices", "Counters & devices"], ["pins", "Counter PINs"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`fv-tab ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === "pins" ? <TillPins outlets={outlets} /> : error ? <ErrorState message={error} onRetry={() => void load()} /> : devices === null ? <LoadingState label="Loading devices..." /> : (
        <>
          <div className="row g-2">
            {[["Devices", live.length], ["Online now", onlineNow], ["Paused", paused], ["Waiting codes", codes.length]].map(([l, v]) => (
              <div className="col-6 col-md-3" key={l}><div className="pos-surface p-3"><div className="fv-hint">{l}</div><div className="h4 fw-bold mb-0">{v}</div></div></div>
            ))}
          </div>

          {codes.length > 0 && (
            <div className="pos-surface p-3 d-flex flex-column gap-2">
              <div className="fw-semibold d-flex align-items-center gap-2"><FaQrcode size={12} /> Codes waiting to be used</div>
              {codes.map((c) => (
                <div key={c.id} className="d-flex flex-wrap justify-content-between align-items-center gap-2 small">
                  <span><strong>{c.name}</strong> · {kindShort(c.kind)} · {c.outlet_name ?? ""} <span className="text-secondary">· {c.expires_at ? `${Math.max(1, Math.ceil((new Date(c.expires_at).getTime() - now) / 60000))} min left` : "expires soon"}{c.created_by_name ? ` · made by ${c.created_by_name}` : ""}</span></span>
                  {canManage && can("device.manage", c.outlet_id ?? undefined) && <Button size="sm" variant="danger-soft" onClick={() => void cancelCode(c)}>Cancel</Button>}
                </div>
              ))}
              <div className="fv-hint">The code itself is not shown again. Cancel it and make a new one if it was lost.</div>
            </div>
          )}

          <div className="pos-surface p-3 p-md-4 d-flex flex-column gap-3">
            <div className="row g-2">
              <div className="col-12 col-md-3"><input aria-label="Search devices" className="fv-input" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
              <div className="col-12 col-md-3"><Select value={outletId} onValueChange={setOutletId} options={[{ value: "", label: "All outlets" }, ...outlets.map((o) => ({ value: o.id, label: o.name }))]} /></div>
              <div className="col-6 col-md-3"><Select value={kind} onValueChange={setKind} options={[{ value: "", label: "All kinds" }, ...KINDS.map((k) => ({ value: k.key, label: k.label }))]} /></div>
              <div className="col-6 col-md-3"><Select value={status} onValueChange={setStatus} options={[{ value: "", label: "All except removed" }, { value: "online", label: "Online now" }, { value: "suspended", label: "Paused" }, { value: "revoked", label: "Removed" }]} /></div>
            </div>
            {rows.length === 0 ? (
              <EmptyState title={live.length === 0 ? "No devices paired yet" : "No device matches"} description={live.length === 0 ? "Pair your first counter or captain handheld to start taking orders." : "Change the filters to see more."}
                action={live.length === 0 && canManage ? <Button onClick={() => setPairing(true)}>Pair a device</Button> : undefined} />
            ) : (
              <div className="table-responsive">
                <table className="table fv-table align-middle mb-0">
                  <thead><tr><th>Device</th><th className="d-none d-md-table-cell">Outlet</th><th>Status</th><th className="d-none d-lg-table-cell">Last seen</th><th className="d-none d-lg-table-cell">App</th></tr></thead>
                  <tbody>
                    {rows.map((d) => {
                      const st = deviceState(d);
                      return (
                        <tr key={d.id} className="fv-row-click" tabIndex={0} onClick={() => setOpen(d)} onKeyDown={(e) => { if (e.key === "Enter") setOpen(d); }}>
                          <td><span className={`fv-dev-dot me-2 ${d.online && d.status === "active" ? "on" : ""}`} aria-hidden /><span className="fw-semibold">{d.name}</span><div className="small text-secondary">{kindShort(d.kind)}{d.station ? ` · ${d.station}` : ""}</div></td>
                          <td className="d-none d-md-table-cell">{d.outlet_name ?? "-"}</td>
                          <td><StatusChip tone={st.tone}>{st.label}</StatusChip></td>
                          <td className="d-none d-lg-table-cell small text-secondary">{seenText(d)}</td>
                          <td className="d-none d-lg-table-cell small text-secondary">{d.app_version ?? "-"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {pairing && <PairWizard outlets={outlets} devices={devices ?? []} initialOutletId={outletId || undefined} onClose={() => setPairing(false)} onDone={load} />}
      {open && <DeviceModal key={open.id} device={open} outlets={outlets} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  );
}
