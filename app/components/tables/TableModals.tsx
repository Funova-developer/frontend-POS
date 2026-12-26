"use client";

import { useState } from "react";
import { DiningTable, Floor, TableShape, diningApi } from "../../lib/api/diningApi";
import { nextBulkStart } from "../../lib/setupHelpers";
import { seatsProblem } from "../../lib/tableText";
import { useAction } from "../../lib/useAction";
import Switch from "../setup/Switch";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import { LivePreview, SeatsField, ShapeTiles } from "./SeatPicker";
import SeatDrawing from "./SeatDrawing";

export function FloorModal({ outletId, floor, onClose, onSaved }: { outletId: string; floor: Floor | null; onClose: () => void; onSaved: (id?: string) => void | Promise<void> }) {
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
      description="A floor is a hall, a rooftop or a garden. Tables belong to a floor."
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>{floor ? "Save floor" : "Add floor"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="Floor name" required hint="It shows as a tab on this page and on every counter." error={touched ? err : null}>{(p) => <input className="fv-input" {...p} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Ground floor" />}</FormField>
        {floor && <Switch checked={active} onChange={setActive} label="Use this floor" hint={`Off hides the floor and its ${floor.table_count} tables from every counter. It cannot be switched off while a table has a running order.`} />}
      </div>
    </Modal>
  );
}

export function TableModal({ outletId, table, floors, floorId, onClose, onSaved, onDelete }: { outletId: string; table: DiningTable | null; floors: Floor[]; floorId: string; onClose: () => void; onSaved: () => void | Promise<void>; onDelete?: (t: DiningTable) => void }) {
  const { run, busy } = useAction();
  const [name, setName] = useState(table?.name ?? "");
  const [seats, setSeats] = useState(String(table?.seats ?? 4));
  const [shape, setShape] = useState<string>(table?.shape ?? "square");
  const [floor, setFloor] = useState(table?.floor_id ?? floorId);
  const [active, setActive] = useState(table?.is_active ?? true);
  const [touched, setTouched] = useState(false);
  const nameErr = name.trim() ? null : "Give the table a name, for example T5.";
  const seatsErr = seatsProblem(seats);
  const seatsN = Number(seats);
  const save = async () => {
    setTouched(true);
    if (nameErr || seatsErr) return;
    const ok = await run(() => (table
      ? diningApi.updateTable(outletId, table.id, { name: name.trim(), seats: seatsN, shape: shape as TableShape, floor_id: floor, is_active: active })
      : diningApi.createTable(outletId, { floor_id: floor, name: name.trim(), seats: seatsN, shape: shape as TableShape })), { success: "The table was saved.", successTitle: "Saved" });
    if (ok) { await onSaved(); onClose(); }
  };
  const dirty = !table || name !== table.name || seats !== String(table.seats) || shape !== table.shape || floor !== table.floor_id || active !== table.is_active;
  return (
    <Modal open onClose={onClose} title={table ? `Edit ${table.name}` : "Add a table"} size="lg" dismissible={!busy} dirty={dirty}
      description={floors.find((f) => f.id === floor)?.name}
      footer={<>{table && onDelete && table.status !== "occupied" && table.status !== "billed" && <Button variant="danger-soft" className="me-auto" onClick={() => onDelete(table)} disabled={busy}>Delete table</Button>}<Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>{table ? "Save table" : "Add table"}</Button></>}>
      <div className="tb-form2">
        <div className="d-flex flex-column gap-3">
          <div className="row g-3">
            <div className="col-12 col-sm-6"><FormField label="Table name" required error={touched ? nameErr : null}>{(p) => <input className="fv-input" {...p} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="T5" />}</FormField></div>
            <div className="col-12 col-sm-6"><FormField label="Floor">{(p) => <Select id={p.id} value={floor} onValueChange={setFloor} options={floors.filter((f) => f.is_active || f.id === floor).map((f) => ({ value: f.id, label: f.name }))} />}</FormField></div>
          </div>
          <div><div className="fw-semibold small mb-1">Seats</div><SeatsField value={seats} onChange={setSeats} error={touched ? seatsErr : null} /></div>
          <div><div className="fw-semibold small mb-1">Shape</div><ShapeTiles value={shape} seats={seatsN} onChange={setShape} /></div>
          {table && <Switch checked={active} onChange={setActive} label="Use this table" hint="Off removes it from every counter. A table with a running order cannot be switched off." />}
        </div>
        <LivePreview name={name.trim() || "T?"} shape={shape} seats={seatsN} />
      </div>
    </Modal>
  );
}

export function BulkModal({ outletId, floors, floorId, existing, onClose, onSaved }: { outletId: string; floors: Floor[]; floorId: string; existing: DiningTable[]; onClose: () => void; onSaved: () => void | Promise<void> }) {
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
  const seatsErr = seatsProblem(seats);
  const first = `${prefix}${Number.isInteger(fromN) ? fromN : "?"}`;
  const last = `${prefix}${Number.isInteger(fromN) && Number.isInteger(countN) ? fromN + countN - 1 : "?"}`;
  const clash = existing.some((t) => t.floor_id === floor && t.name === first);
  const save = async () => {
    setTouched(true);
    if (countErr || fromErr || seatsErr) return;
    const ok = await run(() => diningApi.createTablesBulk(outletId, { floor_id: floor, prefix, from: fromN, count: countN, seats: seatsN, shape: shape as TableShape }), { success: `${countN} tables were added.`, successTitle: "Added" });
    if (ok) { await onSaved(); onClose(); }
  };
  const total = Number.isInteger(countN) && Number.isInteger(seatsN) ? countN * seatsN : 0;
  return (
    <Modal open onClose={onClose} title="Add many tables" size="lg" dismissible={!busy}
      description={`This will make ${first} to ${last}.`}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Add tables</Button></>}>
      <div className="tb-form2">
        <div className="d-flex flex-column gap-3">
          <FormField label="Floor">{(p) => <Select id={p.id} value={floor} onValueChange={setFloor} options={floors.filter((f) => f.is_active).map((f) => ({ value: f.id, label: f.name }))} />}</FormField>
          <div className="row g-3">
            <div className="col-4"><FormField label="Letters before the number" optional>{(p) => <input className="fv-input" {...p} value={prefix} maxLength={10} onChange={(e) => setPrefix(e.target.value)} />}</FormField></div>
            <div className="col-4"><FormField label="Start from" error={touched ? fromErr : null}>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value)} />}</FormField></div>
            <div className="col-4"><FormField label="How many" error={touched ? countErr : null}>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />}</FormField></div>
          </div>
          <div><div className="fw-semibold small mb-1">Seats on each table</div><SeatsField value={seats} onChange={setSeats} error={touched ? seatsErr : null} /></div>
          <div><div className="fw-semibold small mb-1">Shape</div><ShapeTiles value={shape} seats={seatsN} onChange={setShape} /></div>
          {clash && <div className="fv-notice fv-notice-warn" role="alert">{first} is already on this floor. Change “Start from” so the names are new.</div>}
          {total > 0 && <div className="small text-secondary">{countN} tables, {total} seats in all.</div>}
        </div>
        <div className="tb-preview tb-tone-free"><div className="small text-secondary fw-bold align-self-start">One of them</div><SeatDrawing shape={shape} seats={Number.isInteger(seatsN) && seatsN > 0 ? seatsN : 4} occupied /></div>
      </div>
    </Modal>
  );
}
