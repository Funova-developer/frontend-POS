"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaChair, FaPlus, FaQrcode } from "react-icons/fa";
import { useRouter } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { DiningTable, Floor, TableShape, diningApi } from "../lib/api/diningApi";
import { ApiError } from "../lib/apiClient";
import { formatRupees } from "../lib/money";
import { nextBulkStart } from "../lib/setupHelpers";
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
import StatusChip, { ChipTone } from "./ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

const STATUS: Record<string, { label: string; tone: ChipTone }> = {
  free: { label: "Free", tone: "success" }, occupied: { label: "In use", tone: "info" }, billed: { label: "Bill printed", tone: "warning" },
  blocked: { label: "Blocked", tone: "danger" }, inactive: { label: "Switched off", tone: "neutral" },
};
const SHAPES = [{ value: "square", label: "Square" }, { value: "rectangle", label: "Rectangle" }, { value: "round", label: "Round" }];

export default function TablesView() {
  const { can } = useAuth();
  const { run, busy } = useAction();
  const { outlets, outletId, setOutletId, error: outletError, loading: outletsLoading } = useOutletChoice(["table.operate", "table.manage"]);
  const canManage = !!outletId && can("table.manage", outletId);
  const canQr = !!outletId && can("guest.manage", outletId);
  const router = useRouter();
  const [floors, setFloors] = useState<Floor[] | null>(null);
  const [tables, setTables] = useState<DiningTable[] | null>(null);
  const [floorId, setFloorId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [floorModal, setFloorModal] = useState<Floor | "new" | null>(null);
  const [tableModal, setTableModal] = useState<DiningTable | "new" | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [blocking, setBlocking] = useState<DiningTable | null>(null);

  const load = useCallback(async () => {
    if (!outletId) return;
    try {
      const [f, t] = await Promise.all([diningApi.listFloors(outletId), diningApi.listTables(outletId)]);
      setFloors(f); setTables(t); setError(null);
      setFloorId((cur) => (f.some((x) => x.id === cur) ? cur : f.find((x) => x.is_active)?.id ?? f[0]?.id ?? ""));
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the tables."); }
  }, [outletId]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  // Table status follows reality (an order opened at a counter): a quiet refresh every 10 seconds while this page is open.
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") void load(); };
    const t = setInterval(tick, 10000);
    return () => clearInterval(t);
  }, [load]);

  const floor = floors?.find((f) => f.id === floorId) ?? null;
  const here = useMemo(() => (tables ?? []).filter((t) => t.floor_id === floorId).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, undefined, { numeric: true })), [tables, floorId]);

  if (outletsLoading) return <LoadingState label="Loading tables..." />;
  if (outletError) return <ErrorState message={outletError} />;

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Tables" title="Floors and tables" icon={<FaChair />}
        subtitle="The halls and tables of an outlet. Counters and captains see exactly this map. A table that has a running order cannot be switched off."
        actions={canManage && floors ? <Button leftIcon={<FaPlus size={11} />} onClick={() => setFloorModal("new")}>Add a floor</Button> : undefined} />
      {!canManage && <ReadOnlyNote what="the tables" />}
      {outlets.length > 1 && <div style={{ maxWidth: 320 }}><Select value={outletId} onValueChange={(v) => { setOutletId(v); setFloorId(""); setFloors(null); setTables(null); }} options={outlets.map((o) => ({ value: o.id, label: o.name }))} aria-label="Outlet" /></div>}

      {error ? <ErrorState message={error} onRetry={() => void load()} /> : floors === null || tables === null ? <LoadingState label="Loading tables..." /> : floors.length === 0 ? (
        <EmptyState title="No floor yet" description="Start with a floor (a hall, a rooftop, a garden). Then add the tables to it." action={canManage ? <Button onClick={() => setFloorModal("new")}>Add a floor</Button> : undefined} />
      ) : (
        <>
          <div className="fv-tabs" role="tablist" aria-label="Floors">
            {floors.map((f) => <button key={f.id} role="tab" aria-selected={floorId === f.id} className={`fv-tab ${floorId === f.id ? "active" : ""}`} onClick={() => setFloorId(f.id)}>{f.name}{!f.is_active ? " (off)" : ""} <span className="text-secondary">{f.table_count}</span></button>)}
          </div>
          <div className="pos-surface p-3 p-md-4">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
              <div><div className="fw-bold">{floor?.name}</div><div className="small text-secondary">{here.length} {here.length === 1 ? "table" : "tables"}{floor && !floor.is_active ? " · this floor is switched off" : ""}</div></div>
              {canManage && floor && (
                <div className="d-flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setFloorModal(floor)}>Edit floor</Button>
                  <Button size="sm" variant="secondary" onClick={() => setBulkOpen(true)}>Add many tables</Button>
                  <Button size="sm" leftIcon={<FaPlus size={10} />} onClick={() => setTableModal("new")}>Add a table</Button>
                </div>
              )}
            </div>
            {here.length === 0 ? <EmptyState title="No table on this floor" description={canManage ? "Add tables one by one, or many at once (T1 to T20)." : undefined} action={canManage ? <Button onClick={() => setBulkOpen(true)}>Add many tables</Button> : undefined} /> : (
              <div className="row g-2">
                {here.map((t) => {
                  const st = STATUS[t.status] ?? STATUS.free;
                  return (
                    <div className="col-6 col-md-4 col-xl-3" key={t.id}>
                      <div className="pos-surface-muted p-3 h-100 d-flex flex-column gap-2" style={t.is_active ? undefined : { opacity: 0.6 }}>
                        <div className="d-flex align-items-start justify-content-between gap-2">
                          <div><div className="fw-bold">{t.name}</div><div className="small text-secondary">{t.seats} {t.seats === 1 ? "seat" : "seats"} · {t.shape}</div></div>
                          <StatusChip tone={st.tone}>{st.label}</StatusChip>
                        </div>
                        {t.seating && <div className="small text-secondary">Order {t.seating.order_no ?? "-"} · {t.seating.item_count} items · {formatRupees(t.seating.total_paise)} · {t.seating.minutes_open} min</div>}
                        {t.is_blocked && t.blocked_reason && <div className="small">{t.blocked_reason}</div>}
                        {(canManage || canQr) && (
                          <div className="d-flex flex-wrap gap-1 mt-auto">
                            {canQr && t.is_active && <Button size="sm" variant="soft" leftIcon={<FaQrcode size={11} />} onClick={() => router.push(`/qr-ordering?tab=tables&table=${t.id}`)}>QR code</Button>}
                            {canManage && <Button size="sm" variant="secondary" onClick={() => setTableModal(t)}>Edit</Button>}
                            {canManage && (t.is_blocked ? <Button size="sm" variant="secondary" loading={busy} onClick={() => void run(() => diningApi.unblockTable(outletId, t.id), { success: `${t.name} is open again.`, successTitle: "Unblocked", onSuccess: load })}>Unblock</Button>
                              : t.is_active && t.status === "free" && <Button size="sm" variant="danger-soft" onClick={() => setBlocking(t)}>Block</Button>)}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {floorModal && <FloorModal outletId={outletId} floor={floorModal === "new" ? null : floorModal} onClose={() => setFloorModal(null)} onSaved={async (id) => { await load(); if (id) setFloorId(id); }} />}
      {tableModal && floors && <TableModal outletId={outletId} table={tableModal === "new" ? null : tableModal} floors={floors} floorId={floorId} onClose={() => setTableModal(null)} onSaved={load} />}
      {bulkOpen && floors && <BulkModal outletId={outletId} floors={floors} floorId={floorId} existing={tables ?? []} onClose={() => setBulkOpen(false)} onSaved={load} />}
      <ConfirmDialog open={!!blocking} title={`Block ${blocking?.name ?? "this table"}?`} description="Nobody can open an order on a blocked table (reserved, broken, being cleaned)." confirmLabel="Block table" danger requireReason reasonSuggestions={["Reserved", "Being cleaned", "Broken"]} hint="You can unblock it at any time." submitting={busy}
        onCancel={() => setBlocking(null)}
        onConfirm={({ reason }) => { const t = blocking; if (t && reason) void run(() => diningApi.blockTable(outletId, t.id, reason), { success: `${t.name} is blocked.`, successTitle: "Blocked", onSuccess: async () => { setBlocking(null); await load(); } }); }} />
    </div>
  );
}

function FloorModal({ outletId, floor, onClose, onSaved }: { outletId: string; floor: Floor | null; onClose: () => void; onSaved: (id?: string) => void | Promise<void> }) {
  const { run, busy } = useAction();
  const [name, setName] = useState(floor?.name ?? "");
  const [active, setActive] = useState(floor?.is_active ?? true);
  const [touched, setTouched] = useState(false);
  const err = name.trim() ? null : "Give the floor a name, for example Ground floor.";
  const save = async () => {
    setTouched(true);
    if (err) return;
    const res = await run(() => (floor ? diningApi.updateFloor(outletId, floor.id, { name: name.trim(), is_active: active }) : diningApi.createFloor(outletId, { name: name.trim() })), { success: "The floor was saved.", successTitle: "Saved" });
    if (res) { await onSaved(res.id); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={floor ? "Edit floor" : "Add a floor"} size="sm" dismissible={!busy} dirty={name !== (floor?.name ?? "")}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>{floor ? "Save" : "Add floor"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="Floor name" required error={touched ? err : null}>{(p) => <input className="fv-input" {...p} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Ground floor" />}</FormField>
        {floor && <Switch checked={active} onChange={setActive} label="Use this floor" hint="Off hides the floor and its tables from every counter. It cannot be switched off while a table has a running order." />}
      </div>
    </Modal>
  );
}

function TableModal({ outletId, table, floors, floorId, onClose, onSaved }: { outletId: string; table: DiningTable | null; floors: Floor[]; floorId: string; onClose: () => void; onSaved: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const [name, setName] = useState(table?.name ?? "");
  const [seats, setSeats] = useState(String(table?.seats ?? 4));
  const [shape, setShape] = useState<string>(table?.shape ?? "square");
  const [floor, setFloor] = useState(table?.floor_id ?? floorId);
  const [active, setActive] = useState(table?.is_active ?? true);
  const [touched, setTouched] = useState(false);
  const nameErr = name.trim() ? null : "Give the table a name, for example T5.";
  const seatsN = Number(seats);
  const seatsErr = Number.isInteger(seatsN) && seatsN >= 1 && seatsN <= 99 ? null : "Seats must be a whole number from 1 to 99.";
  const save = async () => {
    setTouched(true);
    if (nameErr || seatsErr) return;
    const ok = await run(() => (table
      ? diningApi.updateTable(outletId, table.id, { name: name.trim(), seats: seatsN, shape: shape as TableShape, floor_id: floor, is_active: active })
      : diningApi.createTable(outletId, { floor_id: floor, name: name.trim(), seats: seatsN, shape: shape as TableShape })), { success: "The table was saved.", successTitle: "Saved" });
    if (ok) { await onSaved(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={table ? `Edit ${table.name}` : "Add a table"} size="sm" dismissible={!busy} dirty
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>{table ? "Save" : "Add table"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="Table name" required error={touched ? nameErr : null}>{(p) => <input className="fv-input" {...p} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="T5" />}</FormField>
        <div className="row g-3">
          <div className="col-6"><FormField label="Seats" required error={touched ? seatsErr : null}>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={seats} onChange={(e) => setSeats(e.target.value)} />}</FormField></div>
          <div className="col-6"><FormField label="Shape">{(p) => <Select id={p.id} value={shape} onValueChange={setShape} options={SHAPES} />}</FormField></div>
        </div>
        <FormField label="Floor">{(p) => <Select id={p.id} value={floor} onValueChange={setFloor} options={floors.filter((f) => f.is_active || f.id === floor).map((f) => ({ value: f.id, label: f.name }))} />}</FormField>
        {table && <Switch checked={active} onChange={setActive} label="Use this table" hint="Off removes it from every counter. A table with a running order cannot be switched off." />}
      </div>
    </Modal>
  );
}

function BulkModal({ outletId, floors, floorId, existing, onClose, onSaved }: { outletId: string; floors: Floor[]; floorId: string; existing: DiningTable[]; onClose: () => void; onSaved: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const [floor, setFloor] = useState(floorId);
  const [prefix, setPrefix] = useState("T");
  const [from, setFrom] = useState(() => String(nextBulkStart(existing.map((t) => t.name), "T")));
  const [count, setCount] = useState("10");
  const [seats, setSeats] = useState("4");
  const [shape, setShape] = useState("square");
  const [touched, setTouched] = useState(false);
  const countN = Number(count), fromN = Number(from), seatsN = Number(seats);
  const countErr = Number.isInteger(countN) && countN >= 1 && countN <= 200 ? null : "How many: a whole number from 1 to 200.";
  const fromErr = Number.isInteger(fromN) && fromN >= 1 ? null : "Start from a whole number, 1 or more.";
  const seatsErr = Number.isInteger(seatsN) && seatsN >= 1 && seatsN <= 99 ? null : "Seats must be from 1 to 99.";
  const first = `${prefix}${Number.isInteger(fromN) ? fromN : "?"}`;
  const last = `${prefix}${Number.isInteger(fromN) && Number.isInteger(countN) ? fromN + countN - 1 : "?"}`;
  const clash = existing.some((t) => t.floor_id === floor && t.name === first);
  const save = async () => {
    setTouched(true);
    if (countErr || fromErr || seatsErr) return;
    const ok = await run(() => diningApi.createTablesBulk(outletId, { floor_id: floor, prefix, from: fromN, count: countN, seats: seatsN, shape: shape as TableShape }), { success: `${countN} tables were added.`, successTitle: "Added" });
    if (ok) { await onSaved(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title="Add many tables" size="md" dismissible={!busy}
      description={`This will make ${first} to ${last}.`}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Add tables</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="Floor">{(p) => <Select id={p.id} value={floor} onValueChange={setFloor} options={floors.filter((f) => f.is_active).map((f) => ({ value: f.id, label: f.name }))} />}</FormField>
        <div className="row g-3">
          <div className="col-4"><FormField label="Letters before the number" optional>{(p) => <input className="fv-input" {...p} value={prefix} maxLength={10} onChange={(e) => setPrefix(e.target.value)} />}</FormField></div>
          <div className="col-4"><FormField label="Start from" error={touched ? fromErr : null}>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value)} />}</FormField></div>
          <div className="col-4"><FormField label="How many" error={touched ? countErr : null}>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />}</FormField></div>
          <div className="col-6"><FormField label="Seats each" error={touched ? seatsErr : null}>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={seats} onChange={(e) => setSeats(e.target.value)} />}</FormField></div>
          <div className="col-6"><FormField label="Shape">{(p) => <Select id={p.id} value={shape} onValueChange={setShape} options={SHAPES} />}</FormField></div>
        </div>
        {clash && <div className="fv-notice fv-notice-warn" role="alert">{first} is already on this floor. Change “Start from” so the names are new.</div>}
      </div>
    </Modal>
  );
}
