"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FaBolt,
  FaDesktop,
  FaHourglassHalf,
  FaLink,
  FaLock,
  FaPause,
  FaPlusCircle,
  FaQrcode,
  FaSearch,
  FaSyncAlt,
} from "react-icons/fa";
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
import { ErrorState, LoadingState, PagedControls } from "./ui/StateBoxes";

const TABS = ["devices", "pins"] as const;

function DeviceTerminalIllustration({ badge = "check" }: { badge?: "check" | "plus" }) {
  return (
    <div
      className="position-relative d-flex align-items-center justify-content-center"
      style={{
        width: 82,
        height: 82,
        borderRadius: "50%",
        background: "radial-gradient(circle at 30% 30%, rgba(76, 199, 154, 0.24), rgba(16, 185, 129, 0.08))",
      }}
      aria-hidden="true"
    >
      <svg width="56" height="56" viewBox="0 0 64 64" fill="none">
        {/* Stand */}
        <path d="M26 48L24 54H40L38 48H26Z" fill="#1e293b" />
        <rect x="20" y="53" width="24" height="4" rx="2" fill="#0f172a" />
        {/* Screen body */}
        <rect x="12" y="12" width="40" height="34" rx="5" fill="#1e293b" stroke="#334155" strokeWidth="2" />
        <rect x="16" y="16" width="32" height="24" rx="2.5" fill="#e2f5ec" />
        {/* UI tiles on screen */}
        <rect x="19" y="19" width="12" height="8" rx="1.5" fill="#7dd3fc" />
        <rect x="33" y="19" width="12" height="8" rx="1.5" fill="#a7f3d0" />
        <rect x="19" y="29" width="12" height="8" rx="1.5" fill="#c4b5fd" />
        <rect x="33" y="29" width="12" height="8" rx="1.5" fill="#10b981" />
      </svg>
      <span
        className="position-absolute bottom-0 end-0 rounded-circle d-flex align-items-center justify-content-center text-white fw-bold shadow-sm"
        style={{
          width: 22,
          height: 22,
          backgroundColor: "#16a34a",
          border: "2px solid var(--bg-surface)",
          fontSize: "0.72rem",
        }}
      >
        {badge === "plus" ? "+" : "✓"}
      </span>
    </div>
  );
}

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
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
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
      <PageHeader
        variant="hero"
        badge="Devices"
        title="Counters & devices"
        icon={<FaDesktop size={11} />}
        illustration={<DeviceTerminalIllustration badge="check" />}
        subtitle="Every counter, captain handheld and kitchen screen paired with your business. Pair new ones, pause or remove them, and give staff their PINs."
        actions={
          canManage ? (
            <button
              type="button"
              onClick={() => setPairing(true)}
              className="pos-btn-primary rounded-pill px-4 py-2 d-inline-flex align-items-center gap-2"
              style={{ fontSize: "0.86rem" }}
            >
              <FaPlusCircle size={14} />
              <span>Pair a device</span>
            </button>
          ) : undefined
        }
      />

      <div className="d-flex flex-wrap gap-2" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "devices"}
          onClick={() => setTab("devices")}
          className={`pos-pill d-inline-flex align-items-center gap-2 ${tab === "devices" ? "active" : ""}`}
        >
          <FaDesktop size={12} />
          <span>Counters &amp; devices</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "pins"}
          onClick={() => setTab("pins")}
          className={`pos-pill d-inline-flex align-items-center gap-2 ${tab === "pins" ? "active" : ""}`}
        >
          <FaLock size={12} />
          <span>Counter PINs</span>
        </button>
      </div>

      {tab === "pins" ? <TillPins outlets={outlets} /> : error ? <ErrorState message={error} onRetry={() => void load()} /> : devices === null ? <LoadingState label="Loading devices..." /> : (
        <>
          <div className="row g-3">
            {/* 1. Devices */}
            <div className="col-6 col-lg-3">
              <div className="fv-kpi-card fv-kpi-green p-3 h-100 d-flex align-items-center gap-3">
                <div
                  className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: 42, height: 42, backgroundColor: "var(--fv-green-100)", color: "var(--fv-green-800)" }}
                >
                  <FaDesktop size={16} />
                </div>
                <div className="min-w-0 position-relative" style={{ zIndex: 1 }}>
                  <div className="small fw-medium" style={{ color: "var(--text-secondary)" }}>Devices</div>
                  <div className="h4 fw-bold mb-0 tabular-nums">{live.length}</div>
                  <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>Total paired devices</div>
                </div>
                <svg aria-hidden="true" width="44" height="40" viewBox="0 0 44 40" className="position-absolute end-0 bottom-0 me-2 mb-1" style={{ opacity: 0.16, color: "var(--fv-green-800)", pointerEvents: "none" }}>
                  <rect x="6" y="6" width="32" height="22" rx="3" fill="currentColor" />
                  <rect x="16" y="30" width="12" height="4" rx="1" fill="currentColor" />
                </svg>
              </div>
            </div>

            {/* 2. Online now */}
            <div className="col-6 col-lg-3">
              <div className="fv-kpi-card fv-kpi-blue p-3 h-100 d-flex align-items-center gap-3">
                <div
                  className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: 42, height: 42, backgroundColor: "var(--fv-blue-soft)", color: "var(--fv-blue)" }}
                >
                  <FaBolt size={15} />
                </div>
                <div className="min-w-0 position-relative" style={{ zIndex: 1 }}>
                  <div className="small fw-medium" style={{ color: "var(--text-secondary)" }}>Online now</div>
                  <div className="h4 fw-bold mb-0 tabular-nums">{onlineNow}</div>
                  <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>Active devices right now</div>
                </div>
                <svg aria-hidden="true" width="44" height="38" viewBox="0 0 44 38" className="position-absolute end-0 bottom-0 me-2 mb-1" style={{ opacity: 0.16, color: "var(--fv-blue)", pointerEvents: "none" }}>
                  <rect x="8" y="20" width="7" height="14" rx="2" fill="currentColor" />
                  <rect x="19" y="13" width="7" height="21" rx="2" fill="currentColor" />
                  <rect x="30" y="6" width="7" height="28" rx="2" fill="currentColor" />
                </svg>
              </div>
            </div>

            {/* 3. Paused */}
            <div className="col-6 col-lg-3">
              <div className="fv-kpi-card fv-kpi-purple p-3 h-100 d-flex align-items-center gap-3">
                <div
                  className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: 42, height: 42, backgroundColor: "rgba(139, 92, 246, 0.14)", color: "#7c3aed" }}
                >
                  <FaPause size={14} />
                </div>
                <div className="min-w-0 position-relative" style={{ zIndex: 1 }}>
                  <div className="small fw-medium" style={{ color: "var(--text-secondary)" }}>Paused</div>
                  <div className="h4 fw-bold mb-0 tabular-nums">{paused}</div>
                  <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>Paused devices</div>
                </div>
                <svg aria-hidden="true" width="44" height="44" viewBox="0 0 44 44" className="position-absolute end-0 bottom-0 me-2 mb-1" style={{ opacity: 0.16, color: "#7c3aed", pointerEvents: "none" }}>
                  <defs>
                    <mask id="fvPauseCutout">
                      <rect width="44" height="44" fill="white" />
                      <rect x="17" y="15" width="3.5" height="14" rx="1.5" fill="black" />
                      <rect x="23.5" y="15" width="3.5" height="14" rx="1.5" fill="black" />
                    </mask>
                  </defs>
                  <circle cx="22" cy="22" r="16" fill="currentColor" mask="url(#fvPauseCutout)" />
                </svg>
              </div>
            </div>

            {/* 4. Waiting codes */}
            <div className="col-6 col-lg-3">
              <div className="fv-kpi-card fv-kpi-amber p-3 h-100 d-flex align-items-center gap-3">
                <div
                  className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: 42, height: 42, backgroundColor: "var(--fv-amber-soft)", color: "var(--fv-amber)" }}
                >
                  <FaHourglassHalf size={15} />
                </div>
                <div className="min-w-0 position-relative" style={{ zIndex: 1 }}>
                  <div className="small fw-medium" style={{ color: "var(--text-secondary)" }}>Waiting codes</div>
                  <div className="h4 fw-bold mb-0 tabular-nums">{codes.length}</div>
                  <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>Devices waiting for PIN</div>
                </div>
                <svg aria-hidden="true" width="40" height="44" viewBox="0 0 40 44" className="position-absolute end-0 bottom-0 me-2 mb-1" style={{ opacity: 0.16, color: "var(--fv-amber)", pointerEvents: "none" }}>
                  <path d="M10 6H30V11L22 21L30 31V36H10V31L18 21L10 11V6Z" fill="currentColor" />
                </svg>
              </div>
            </div>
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
            <div className="row g-2 align-items-center">
              <div className="col-12 col-lg-3">
                <label className="fv-search w-100" style={{ minWidth: 0 }}>
                  <FaSearch size={12} aria-hidden />
                  <input aria-label="Search devices" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} />
                </label>
              </div>
              <div className="col-6 col-lg-3"><Select value={outletId} onValueChange={setOutletId} size="sm" options={[{ value: "", label: "All outlets" }, ...outlets.map((o) => ({ value: o.id, label: o.name }))]} /></div>
              <div className="col-6 col-lg-2"><Select value={kind} onValueChange={setKind} size="sm" options={[{ value: "", label: "All kinds" }, ...KINDS.map((k) => ({ value: k.key, label: k.label }))]} /></div>
              <div className="col-8 col-lg-2"><Select value={status} onValueChange={setStatus} size="sm" options={[{ value: "", label: "All except removed" }, { value: "online", label: "Online now" }, { value: "suspended", label: "Paused" }, { value: "revoked", label: "Removed" }]} /></div>
              <div className="col-4 col-lg-2 d-flex justify-content-lg-end">
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => {
                    setRefreshing(true);
                    void load().finally(() => setRefreshing(false));
                  }}
                  className="pos-btn-icon rounded-pill px-3 py-2 d-inline-flex align-items-center justify-content-center gap-2 w-100 w-lg-auto"
                  style={{ fontSize: "0.82rem", color: "var(--accent)", borderColor: "var(--accent)" }}
                >
                  <FaSyncAlt size={11} className={refreshing ? "fa-spin" : ""} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>
            {rows.length === 0 ? (
              <div className="text-center py-5 px-3">
                <div className="d-inline-flex justify-content-center mb-3">
                  <DeviceTerminalIllustration badge="plus" />
                </div>
                <h6 className="fw-bold mb-1">{live.length === 0 ? "No devices paired yet" : "No device matches"}</h6>
                <p className="mb-3" style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                  {live.length === 0 ? "Pair your first counter or captain handheld to start taking orders." : "Change the filters to see more."}
                </p>
                {live.length === 0 && canManage && (
                  <button
                    type="button"
                    onClick={() => setPairing(true)}
                    className="pos-btn-primary rounded-pill px-4 py-2 d-inline-flex align-items-center gap-2"
                    style={{ fontSize: "0.84rem" }}
                  >
                    <FaLink size={12} />
                    <span>Pair a device</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="table-responsive">
                  <table className="table fv-table align-middle mb-0">
                    <thead><tr><th>Device</th><th className="d-none d-md-table-cell">Outlet</th><th>Status</th><th className="d-none d-lg-table-cell">Last seen</th><th className="d-none d-lg-table-cell">App</th></tr></thead>
                    <tbody>
                      {rows.slice((Math.min(page, Math.max(1, Math.ceil(rows.length / 10))) - 1) * 10, Math.min(page, Math.max(1, Math.ceil(rows.length / 10))) * 10).map((d) => {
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
                <PagedControls
                  page={Math.min(page, Math.max(1, Math.ceil(rows.length / 10)))}
                  pages={Math.max(1, Math.ceil(rows.length / 10))}
                  total={rows.length}
                  limit={10}
                  onPageChange={setPage}
                />
              </>
            )}
          </div>
        </>
      )}

      {pairing && <PairWizard outlets={outlets} devices={devices ?? []} initialOutletId={outletId || undefined} onClose={() => setPairing(false)} onDone={load} />}
      {open && <DeviceModal key={open.id} device={open} outlets={outlets} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  );
}
