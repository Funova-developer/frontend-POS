"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FaChair, FaPlus, FaSyncAlt } from "react-icons/fa";
import { useRouter } from "next/navigation";
import "../tables.css";
import { useAuth } from "../context/AuthContext";
import { DiningTable, Floor, diningApi } from "../lib/api/diningApi";
import { ApiError } from "../lib/apiClient";
import { DropPlan, TableGroup, floorFigures, groupAttention, planDrop, tableGroups, updatedText } from "../lib/tableText";
import { useAction } from "../lib/useAction";
import { useOutletChoice } from "../lib/useOutletChoice";
import { useToast } from "../context/ToastContext";
import PageHeader from "./PageHeader";
import ReadOnlyNote from "./setup/ReadOnlyNote";
import ChangeOrderModal, { ChangeTab } from "./tables/ChangeOrderModal";
import DropConfirm from "./tables/DropConfirm";
import TableCard from "./tables/TableCard";
import TableDrawer from "./tables/TableDrawer";
import { BulkModal, FloorModal, TableModal } from "./tables/TableModals";
import Button from "./ui/Button";
import ConfirmDialog from "./ui/ConfirmDialog";
import Select from "./ui/Select";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

type Filter = "all" | "free" | "used" | "attn" | "off";
const FILTERS: { id: Filter; label: string; dot: string }[] = [
  { id: "all", label: "All tables", dot: "var(--text-primary)" }, { id: "free", label: "Free", dot: "#177a4b" }, { id: "used", label: "In use", dot: "#1d5bd8" },
  { id: "attn", label: "Need attention", dot: "#c97a12" }, { id: "off", label: "Blocked or off", dot: "#c0392b" },
];
const byName = (a: DiningTable, b: DiningTable) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, undefined, { numeric: true });

export default function TablesView() {
  const { can } = useAuth();
  const toast = useToast();
  const { run, busy } = useAction();
  const { outlets, outletId, setOutletId, error: outletError, loading: outletsLoading } = useOutletChoice(["table.operate", "table.manage"]);
  const canManage = !!outletId && can("table.manage", outletId);
  const canQr = !!outletId && can("guest.manage", outletId);
  const canTransfer = !!outletId && can("order.transfer", outletId);
  const router = useRouter();
  const [floors, setFloors] = useState<Floor[] | null>(null);
  const [tables, setTables] = useState<DiningTable[] | null>(null);
  const [floorId, setFloorId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [online, setOnline] = useState(true);
  const [lastAt, setLastAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [plan, setPlan] = useState<Exclude<DropPlan, { kind: "none" }> | null>(null);
  const [drawerKey, setDrawerKey] = useState<string | null>(null);
  const [change, setChange] = useState<{ key: string; tab: ChangeTab } | null>(null);
  const [floorModal, setFloorModal] = useState<Floor | "new" | null>(null);
  const [tableModal, setTableModal] = useState<DiningTable | "new" | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [blocking, setBlocking] = useState<DiningTable | null>(null);
  const haveData = useRef(false);

  const load = useCallback(async () => {
    if (!outletId) return;
    try {
      const [f, t] = await Promise.all([diningApi.listFloors(outletId), diningApi.listTables(outletId)]);
      setFloors(f); setTables(t); setError(null); setStale(false); haveData.current = true;
      setLastAt(Date.now()); setNow(Date.now());
      setFloorId((cur) => (f.some((x) => x.id === cur) ? cur : f.find((x) => x.is_active)?.id ?? f[0]?.id ?? ""));
    } catch (e) {
      // Keep showing the last known tables; only a page that never loaded shows an error.
      if (haveData.current) setStale(true); else setError(e instanceof ApiError ? e.message : "Could not load the tables.");
    }
  }, [outletId]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  // Table status follows reality (an order opened at a counter): a quiet refresh every 10 seconds while this page is open.
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") void load(); };
    const t = setInterval(tick, 10000);
    const clock = setInterval(() => setNow(Date.now()), 15000);
    return () => { clearInterval(t); clearInterval(clock); };
  }, [load]);
  useEffect(() => {
    const sync = () => { setOnline(navigator.onLine); if (navigator.onLine) void load(); };
    sync();
    window.addEventListener("online", sync); window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, [load]);
  useEffect(() => {
    if (!picked) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setPicked(null); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [picked]);

  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };
  const sorted = useMemo(() => [...(tables ?? [])].sort(byName), [tables]);
  const allGroups = useMemo(() => tableGroups(sorted), [sorted]);
  const floor = floors?.find((f) => f.id === floorId) ?? null;
  const here = useMemo(() => sorted.filter((t) => t.floor_id === floorId), [sorted, floorId]);
  const hereGroups = useMemo(() => allGroups.filter((g) => g.tables.some((t) => t.floor_id === floorId)), [allGroups, floorId]);
  const figures = useMemo(() => floorFigures(here, now), [here, now]);
  const counts: Record<Filter, number> = { all: figures.tables, free: figures.free, used: figures.inUse, attn: figures.attention, off: figures.offTables };
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return hereGroups.filter((g) => {
      const f = filter === "all" ? true : filter === "free" ? g.status === "free" : filter === "used" ? g.status === "occupied" || g.status === "billed"
        : filter === "attn" ? !!groupAttention(g, now) : g.status === "blocked" || g.status === "inactive";
      return f && (!needle || g.name.toLowerCase().includes(needle));
    });
  }, [hereGroups, filter, q, now]);
  const pickedGroup = picked ? allGroups.find((g) => g.key === picked) ?? null : null;
  const drawerGroup = drawerKey ? allGroups.find((g) => g.key === drawerKey) ?? null : null;
  const changeGroup = change ? allGroups.find((g) => g.key === change.key) ?? null : null;
  const usedSeats = hereGroups.filter((g) => g.status === "occupied").reduce((s, g) => s + g.seats, 0);
  const billSeats = hereGroups.filter((g) => g.status === "billed").reduce((s, g) => s + g.seats, 0);
  const allSeats = Math.max(1, hereGroups.reduce((s, g) => s + g.seats, 0));

  // The order was paid or moved while a window was open: close it instead of showing old numbers.
  useEffect(() => {
    if (tables === null) return;
    const t = setTimeout(() => {
      if (picked && !allGroups.some((g) => g.key === picked)) setPicked(null);
      if (drawerKey && !allGroups.some((g) => g.key === drawerKey)) { setDrawerKey(null); toast.info("That table is free now. The order was closed or moved."); }
      if (change && !allGroups.some((g) => g.key === change.key)) setChange(null);
    }, 0);
    return () => clearTimeout(t);
  }, [allGroups, tables, picked, drawerKey, change, toast]);

  const dropOn = (g: TableGroup) => {
    if (!pickedGroup) return;
    const p = planDrop(pickedGroup, g);
    if (p.kind === "none") { toast.info(p.why); return; }
    setPlan(p);
  };
  const qr = (t: DiningTable) => router.push(`/qr-ordering?tab=tables&table=${t.id}`);
  const afterChange = async () => { setPicked(null); setPlan(null); setDrawerKey(null); await load(); };

  if (outletsLoading) return <LoadingState label="Loading tables..." />;
  if (outletError) return <ErrorState message={outletError} />;

  const offline = !online || stale;
  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Tables" title="Floors and tables" icon={<FaChair />}
        subtitle="Counters and captains see exactly this map. Tap Manage on a running table to move it, join another table or merge bills."
        actions={floors ? (
          <div className="d-flex align-items-center gap-2">
            <button type="button" className={`tb-sync ${refreshing ? "busy" : ""}`} onClick={() => void refresh()} title={updatedText(lastAt, now)} aria-label={`Refresh the tables. ${updatedText(lastAt, now)}`}><FaSyncAlt size={14} /></button>
            {canManage && <Button leftIcon={<FaPlus size={11} />} className="tb-hide-sm" onClick={() => setFloorModal("new")}>Add a floor</Button>}
          </div>
        ) : undefined} />
      {!canManage && <ReadOnlyNote what="the tables" />}
      {offline && tables !== null && <div className="tb-banner tb-banner-offline" role="alert"><span>{!online ? `You are offline. These tables were last updated ${updatedText(lastAt, now).replace("Updated ", "")}. They refresh by themselves when the internet is back.` : "Could not refresh the tables. Showing the last known tables."}</span><Button size="sm" variant="secondary" onClick={() => void refresh()}>Try again</Button></div>}
      {pickedGroup && <div className="tb-banner tb-banner-pick" role="status"><span>Holding {pickedGroup.name}. Tap or drop it on another table: a running table merges the bills, a free table takes the order.</span><Button size="sm" variant="secondary" onClick={() => setPicked(null)}>Cancel</Button></div>}
      {outlets.length > 1 && <div style={{ maxWidth: 320 }}><Select value={outletId} onValueChange={(v) => { setOutletId(v); setFloorId(""); setFloors(null); setTables(null); haveData.current = false; setPicked(null); }} options={outlets.map((o) => ({ value: o.id, label: o.name }))} aria-label="Outlet" /></div>}

      {error ? <ErrorState message={error} onRetry={() => void load()} /> : floors === null || tables === null ? <LoadingState label="Loading tables..." /> : floors.length === 0 ? (
        <EmptyState title="No floor yet" description="Start with a floor (a hall, a rooftop, a garden). Then add the tables to it." action={canManage ? <Button onClick={() => setFloorModal("new")}>Add a floor</Button> : undefined} />
      ) : (
        <>
          <div className="fv-tabs" role="tablist" aria-label="Floors" style={{ overflowX: "auto" }}>
            {floors.map((f) => <button key={f.id} role="tab" aria-selected={floorId === f.id} className={`fv-tab ${floorId === f.id ? "active" : ""}`} onClick={() => { setFloorId(f.id); setFilter("all"); setQ(""); }}>{f.name}{!f.is_active ? " (off)" : ""} <span className="mn-tabn">{f.table_count}</span></button>)}
          </div>
          <div className="tb-stats" role="group" aria-label="Filter the tables">
            {FILTERS.map((f) => <button type="button" key={f.id} className="tb-stat" aria-pressed={filter === f.id} onClick={() => setFilter(filter === f.id && f.id !== "all" ? "all" : f.id)}><b><i style={{ background: f.dot }} />{counts[f.id]}</b><span>{f.label}</span></button>)}
          </div>
          <div className="pos-surface p-3 p-md-4 d-flex flex-column gap-3">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div><div className="fw-bold" style={{ fontSize: "1.05rem" }}>{floor?.name}</div><div className="small text-secondary">{figures.tables} {figures.tables === 1 ? "table" : "tables"}, {figures.seats} seats. {figures.guests} guests seated now.{floor && !floor.is_active ? " This floor is switched off." : ""}</div></div>
              <div className="d-flex flex-wrap gap-2 align-items-center">
                <input className="fv-input" style={{ width: 150, minHeight: 38 }} aria-label="Find a table" placeholder="Find a table" value={q} onChange={(e) => setQ(e.target.value)} />
                {canManage && floor && (
                  <div className="d-flex flex-wrap gap-2 tb-hide-sm">
                    <Button size="sm" variant="secondary" onClick={() => setFloorModal(floor)}>Edit floor</Button>
                    <Button size="sm" variant="secondary" onClick={() => setBulkOpen(true)}>Add many tables</Button>
                    <Button size="sm" leftIcon={<FaPlus size={10} />} onClick={() => setTableModal("new")}>Add a table</Button>
                  </div>
                )}
              </div>
            </div>
            <div>
              <div className="tb-cap" aria-hidden="true"><i style={{ width: `${(usedSeats / allSeats) * 100}%`, background: "#1d5bd8" }} /><i style={{ width: `${(billSeats / allSeats) * 100}%`, background: "#c97a12" }} /></div>
              <div className="tb-legend mt-2"><span><i style={{ background: "#177a4b" }} />Free</span><span><i style={{ background: "#1d5bd8" }} />In use</span><span><i style={{ background: "#c97a12" }} />Bill printed</span><span><i style={{ background: "#c0392b" }} />Blocked</span></div>
            </div>
            {here.length === 0 ? <EmptyState title="No table on this floor" description={canManage ? "Add tables one by one, or many at once (T1 to T20)." : undefined} action={canManage ? <Button onClick={() => setBulkOpen(true)}>Add many tables</Button> : undefined} />
              : shown.length === 0 ? <div className="text-center text-secondary py-4">No table matches. Clear the search or pick another filter.</div> : (
                <div className="tb-grid">
                  {shown.map((g) => (
                    <TableCard key={g.key} group={g} now={now} canManage={canManage} canQr={canQr} canTransfer={canTransfer} pickedKey={picked} busy={busy}
                      onOpen={(x) => setDrawerKey(x.key)} onPick={(x) => setPicked(x.key)} onDropOn={dropOn} onEdit={(t) => setTableModal(t)} onBlock={(t) => setBlocking(t)} onQr={qr}
                      onUnblock={(t) => void run(() => diningApi.unblockTable(outletId, t.id), { success: `${t.name} is open again.`, successTitle: "Unblocked", onSuccess: load })} />
                  ))}
                </div>
              )}
            {canManage && floor && <div className="tb-sticky d-sm-none"><Button variant="secondary" onClick={() => setBulkOpen(true)}>Add many</Button><Button leftIcon={<FaPlus size={11} />} style={{ flex: 2 }} onClick={() => setTableModal("new")}>Add a table</Button></div>}
          </div>
        </>
      )}

      {drawerGroup && !change && <TableDrawer group={drawerGroup} now={now} canTransfer={canTransfer} canManage={canManage} canQr={canQr} onClose={() => setDrawerKey(null)} onChange={(tab) => setChange({ key: drawerGroup.key, tab })} onEdit={(t) => { setDrawerKey(null); setTableModal(t); }} onQr={qr} />}
      {changeGroup && changeGroup.orderId && tables && <ChangeOrderModal group={changeGroup} allTables={tables} initialTab={change?.tab ?? "move"} onClose={() => setChange(null)} onDone={afterChange} />}
      {plan && <DropConfirm plan={plan} onClose={() => setPlan(null)} onDone={afterChange} />}
      {floorModal && <FloorModal outletId={outletId} floor={floorModal === "new" ? null : floorModal} onClose={() => setFloorModal(null)} onSaved={async (id) => { await load(); if (id) setFloorId(id); }} />}
      {tableModal && floors && <TableModal outletId={outletId} table={tableModal === "new" ? null : tableModal} floors={floors} floorId={floorId} onClose={() => setTableModal(null)} onSaved={load} />}
      {bulkOpen && floors && <BulkModal outletId={outletId} floors={floors} floorId={floorId} existing={tables ?? []} onClose={() => setBulkOpen(false)} onSaved={load} />}
      <ConfirmDialog open={!!blocking} title={`Block ${blocking?.name ?? "this table"}?`} description="Nobody can open an order on a blocked table (reserved, broken, being cleaned)." confirmLabel="Block table" danger requireReason reasonSuggestions={["Reserved", "Being cleaned", "Broken"]} hint="You can unblock it at any time." submitting={busy}
        onCancel={() => setBlocking(null)}
        onConfirm={({ reason }) => { const t = blocking; if (t && reason) void run(() => diningApi.blockTable(outletId, t.id, reason), { success: `${t.name} is blocked.`, successTitle: "Blocked", onSuccess: async () => { setBlocking(null); await load(); } }); }} />
    </div>
  );
}
