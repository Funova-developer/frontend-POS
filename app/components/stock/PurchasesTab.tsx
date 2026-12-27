"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaBan, FaPlus, FaTimes, FaTruck } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import type { Purchase, PurchaseRow, StockApi, StockItem, Supplier, Unit } from "../../lib/api/stockApi";
import { ApiError } from "../../lib/apiClient";
import { paiseToInput, rupeesToPaise } from "../../lib/money";
import { fmtNum, parseQty, UNIT_SHORT } from "../../lib/stockText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { errText, Money, QtyInput, useAllItems } from "./shared";

const newRef = () => `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dateText = (iso: string) => new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** What came in from suppliers. Each purchase puts stock on the shelf and updates the average price. */
export default function PurchasesTab({ api, caps, refreshKey, onChanged }: { api: StockApi; caps: { purchase: boolean }; refreshKey: number; onChanged: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<PurchaseRow[] | null>(null);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [suppliersOpen, setSuppliersOpen] = useState(false);
  const [view, setView] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { const r = await api.purchases({ page, status: status || undefined }); setRows(r.data); setMeta({ page: r.meta.page, pages: r.meta.pages, total: r.meta.total }); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, page, status]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);
  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows) return <LoadingState label="Loading purchases..." />;
  const changed = () => { onChanged(); void load(); };
  return (
    <div>
      <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
        {([["", "All"], ["received", "Received"], ["void", "Cancelled"]] as const).map(([v, l]) => <button key={v} type="button" className={`pos-pill ${status === v ? "active" : ""}`} aria-pressed={status === v} onClick={() => { setStatus(v); setPage(1); }}>{l}</button>)}
        {caps.purchase && <div className="ms-auto d-flex gap-2"><Button variant="secondary" leftIcon={<FaTruck />} onClick={() => setSuppliersOpen(true)}>Suppliers</Button><Button leftIcon={<FaPlus />} onClick={() => setAdding(true)}>New purchase</Button></div>}
      </div>
      {!rows.length ? (
        <EmptyState title="No purchases yet" description="When stock arrives from a supplier, enter it here. It goes on the shelf at once and the price you paid is remembered for the recipe costs." action={caps.purchase ? <Button leftIcon={<FaPlus />} onClick={() => setAdding(true)}>Enter a purchase</Button> : undefined} />
      ) : (
        <div className="table-responsive">
          <table className="pos-table w-100">
            <thead><tr><th>Date</th><th>Supplier</th><th>Bill no.</th><th className="text-end">Amount</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} style={r.status === "void" ? { opacity: 0.65 } : undefined}>
                  <td className="fw-semibold">{dateText(r.purchase_date)}</td>
                  <td>{r.supplier_name ?? <span className="text-secondary">Not noted</span>}</td>
                  <td>{r.bill_no ?? <span className="text-secondary">—</span>}</td>
                  <td className="text-end"><Money paise={r.total_paise} strong /></td>
                  <td>{r.status === "void" ? <StatusChip tone="neutral">Cancelled</StatusChip> : <StatusChip tone="success">Received</StatusChip>}</td>
                  <td className="text-end"><Button variant="ghost" size="sm" onClick={() => setView(r.id)}>Open</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {meta.pages > 1 && <div className="d-flex align-items-center justify-content-between mt-3"><span className="text-secondary" style={{ fontSize: "0.85rem" }}>{meta.total} purchases · page {meta.page} of {meta.pages}</span><div className="d-flex gap-2"><Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button variant="secondary" size="sm" disabled={page >= meta.pages} onClick={() => setPage(page + 1)}>Next</Button></div></div>}
      {adding && <PurchaseForm api={api} onClose={() => setAdding(false)} onSaved={(p) => { setAdding(false); toast.success(`${p.lines.length} ${p.lines.length === 1 ? "item" : "items"} added to the shelf.`, "Purchase saved"); changed(); }} />}
      {suppliersOpen && <SuppliersDialog api={api} onClose={() => setSuppliersOpen(false)} />}
      {view && <PurchaseView api={api} id={view} canVoid={caps.purchase} onClose={() => setView(null)} onVoided={() => { setView(null); changed(); }} />}
    </div>
  );
}

type L = { key: number; item: string; qty: string; unit: Unit; total: string };
let seq = 0;
const blank = (): L => ({ key: ++seq, item: "", qty: "", unit: "kg", total: "" });

function PurchaseForm({ api, onClose, onSaved }: { api: StockApi; onClose: () => void; onSaved: (p: Purchase) => void }) {
  const { busy, run } = useAction();
  const { items } = useAllItems(api);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplier, setSupplier] = useState("");
  const [bill, setBill] = useState("");
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<L[]>([blank()]);
  const [problem, setProblem] = useState<string | null>(null);
  // One reference per form, so pressing Save twice or retrying after a bad connection never adds the stock twice.
  const [clientRef] = useState(newRef);
  useEffect(() => { api.suppliers().then((r) => setSuppliers(r.data)).catch(() => { /* optional */ }); }, [api]);
  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const patch = (key: number, p: Partial<L>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const pick = (key: number, id: string) => patch(key, { item: id, unit: byId.get(id)?.display_unit ?? "kg" });
  const grand = lines.reduce((s, l) => s + (rupeesToPaise(l.total) ?? 0), 0);

  const save = async () => {
    setProblem(null);
    const out: Array<{ item_id: string; quantity: number; unit: Unit; total_paise: number }> = []; const seen = new Set<string>();
    for (const [n, l] of lines.entries()) {
      if (!l.item && !l.qty && !l.total) continue;
      const name = byId.get(l.item)?.name;
      if (!l.item) { setProblem(`Line ${n + 1}: choose the item.`); return; }
      if (seen.has(l.item)) { setProblem(`${name} is on two lines. Put it on one line.`); return; }
      seen.add(l.item);
      const q = parseQty(l.qty); if (q === null) { setProblem(`${name}: type how much arrived, like 5 or 2.5.`); return; }
      const t = rupeesToPaise(l.total); if (t === null || t < 0) { setProblem(`${name}: type the amount you paid for it, like 1200.`); return; }
      out.push({ item_id: l.item, quantity: q, unit: l.unit, total_paise: t });
    }
    if (!out.length) { setProblem("Add at least one item that arrived."); return; }
    const r = await run(() => api.addPurchase({ supplier_id: supplier || null, bill_no: bill.trim() || null, purchase_date: date, note: note.trim() || null, client_ref: clientRef, lines: out }), { silent: true, onError: (_m, e) => setProblem(errText(e)) });
    if (r) onSaved(r);
  };
  return (
    <Modal open onClose={onClose} title="New purchase" size="lg" dirty={lines.some((l) => l.item || l.qty)} dismissible={!busy} description="Enter what arrived and what you paid for each item. The price per kg or litre is worked out for you."
      footer={<><span className="me-auto fw-semibold">Total <Money paise={grand} /></span><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Save purchase</Button></>}>
      <div className="row g-3 mb-3">
        <div className="col-12 col-md-5"><FormField label="Supplier" optional>{(p) => <Select id={p.id} value={supplier} onValueChange={setSupplier} searchable placeholder="Not noted" options={[{ value: "", label: "Not noted" }, ...suppliers.filter((s) => s.is_active).map((s) => ({ value: s.id, label: s.name }))]} />}</FormField></div>
        <div className="col-6 col-md-4"><FormField label="Bill number" optional>{(p) => <input {...p} className="fv-input" value={bill} maxLength={60} onChange={(e) => setBill(e.target.value)} />}</FormField></div>
        <div className="col-6 col-md-3"><FormField label="Date" required>{(p) => <input {...p} type="date" className="fv-input" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />}</FormField></div>
      </div>
      <div className="table-responsive">
        <table className="pos-table w-100" style={{ minWidth: 600 }}>
          <thead><tr><th style={{ width: "34%" }}>Item</th><th>How much arrived</th><th style={{ width: 150 }}>You paid (₹)</th><th className="text-end">Works out to</th><th /></tr></thead>
          <tbody>
            {lines.map((l) => {
              const it = byId.get(l.item) as StockItem | undefined; const q = parseQty(l.qty); const t = rupeesToPaise(l.total);
              return (
                <tr key={l.key}>
                  <td><Select value={l.item} onValueChange={(v) => pick(l.key, v)} searchable placeholder="Choose the item" aria-label="Item" options={(items ?? []).filter((i) => i.is_active).map((i) => ({ value: i.id, label: i.name, description: `${i.quantity_text} on the shelf` }))} /></td>
                  <td><QtyInput value={l.qty} onChange={(v) => patch(l.key, { qty: v })} unit={l.unit} onUnit={(u) => patch(l.key, { unit: u })} base={it?.unit ?? "g"} invalid={l.qty !== "" && q === null} /></td>
                  <td><input className="fv-input" inputMode="decimal" aria-label="Amount paid" placeholder="0" value={l.total} onChange={(e) => patch(l.key, { total: e.target.value })} /></td>
                  <td className="text-end text-secondary" style={{ fontSize: "0.85rem" }}>{it && q && t !== null ? <>₹{paiseToInput(Math.round(t / q))} / {UNIT_SHORT[l.unit]}</> : "—"}</td>
                  <td className="text-end">{lines.length > 1 && <Button variant="ghost" size="sm" iconOnly aria-label="Remove this line" onClick={() => setLines(lines.filter((x) => x.key !== l.key))}><FaTimes /></Button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Button variant="soft" size="sm" leftIcon={<FaPlus />} onClick={() => setLines([...lines, blank()])}>Add another item</Button>
      <div className="mt-3"><FormField label="Note" optional>{(p) => <input {...p} className="fv-input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />}</FormField></div>
      {problem && <div className="fv-banner fv-banner-warn mt-3" role="alert">{problem}</div>}
    </Modal>
  );
}

function PurchaseView({ api, id, canVoid, onClose, onVoided }: { api: StockApi; id: string; canVoid: boolean; onClose: () => void; onVoided: () => void }) {
  const toast = useToast();
  const { busy, run } = useAction();
  const [p, setP] = useState<Purchase | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  const [voidErr, setVoidErr] = useState<string | null>(null);
  useEffect(() => { api.purchase(id).then(setP).catch((e) => setError(errText(e))); }, [api, id]);
  return (
    <Modal open onClose={onClose} title={p ? `Purchase of ${dateText(p.purchase_date)}` : "Purchase"} size="lg" description={p ? [p.supplier_name, p.bill_no ? `Bill ${p.bill_no}` : null, p.created_by_name ? `entered by ${p.created_by_name}` : null].filter(Boolean).join(" · ") : undefined}
      footer={<>{p && p.status === "received" && canVoid && <Button variant="danger-soft" leftIcon={<FaBan />} className="me-auto" onClick={() => { setVoidErr(null); setAsk(true); }}>Cancel this purchase</Button>}<Button variant="secondary" onClick={onClose}>Close</Button></>}>
      {error ? <ErrorState message={error} /> : !p ? <LoadingState label="Opening..." /> : (
        <>
          {p.status === "void" && <div className="fv-banner fv-banner-warn mb-3">Cancelled{p.voided_at ? ` on ${dateText(p.voided_at)}` : ""}. {p.void_reason ?? ""} The stock was taken off the shelf again.</div>}
          <div className="table-responsive"><table className="pos-table w-100"><thead><tr><th>Item</th><th className="text-end">Arrived</th><th className="text-end">Price</th><th className="text-end">Paid</th></tr></thead><tbody>
            {p.lines.map((l) => <tr key={l.item_id}><td className="fw-semibold">{l.name}</td><td className="text-end">{fmtNum(l.quantity)} {UNIT_SHORT[l.unit]}</td><td className="text-end text-secondary">₹{paiseToInput(l.unit_cost_paise)} / {UNIT_SHORT[l.unit]}</td><td className="text-end"><Money paise={l.total_paise} /></td></tr>)}
          </tbody><tfoot><tr><td colSpan={3} className="text-end fw-semibold">Total</td><td className="text-end"><Money paise={p.total_paise} strong /></td></tr></tfoot></table></div>
          {p.note && <p className="text-secondary mt-2 mb-0">{p.note}</p>}
        </>
      )}
      {ask && p && <ConfirmDialog open danger title="Cancel this purchase?" description="The items are taken off the shelf again. This only works if none of it has been used since: if the shelf has less than this purchase brought, it cannot be cancelled." confirmLabel="Cancel purchase" requireReason reasonSuggestions={["Entered by mistake", "Supplier took it back", "Wrong quantity"]} error={voidErr} submitting={busy} hint="The record stays in the list as Cancelled."
        onCancel={() => setAsk(false)} onConfirm={({ reason }) => void run(() => api.voidPurchase(p.id, reason ?? ""), { silent: true, onSuccess: () => { toast.success("The purchase is cancelled and the stock is taken off.", "Cancelled"); setAsk(false); onVoided(); }, onError: (_m, e) => setVoidErr(e instanceof ApiError ? errText(e) : "Could not cancel.") })} />}
    </Modal>
  );
}

function SuppliersDialog({ api, onClose }: { api: StockApi; onClose: () => void }) {
  const toast = useToast();
  const { busy, run } = useAction();
  const [list, setList] = useState<Supplier[] | null>(null);
  const [form, setForm] = useState<{ id: string | null; name: string; phone: string; gstin: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const load = useCallback(() => api.suppliers(true).then((r) => setList(r.data)).catch((e) => setProblem(errText(e))), [api]);
  useEffect(() => { void load(); }, [load]);
  const save = async () => {
    if (!form) return;
    if (!form.name.trim()) { setProblem("Give the supplier a name."); return; }
    setProblem(null);
    const body = { name: form.name.trim(), phone: form.phone.trim() || null, gstin: form.gstin.trim() || null };
    const r = await run(() => (form.id ? api.editSupplier(form.id, body) : api.addSupplier(body)), { silent: true, onError: (_m, e) => setProblem(errText(e)) });
    if (r) { toast.success(`${r.name} is saved.`, "Supplier saved"); setForm(null); void load(); }
  };
  return (
    <Modal open onClose={onClose} title="Suppliers" size="md" description="The shops and people you buy from." footer={<Button variant="secondary" onClick={onClose}>Done</Button>}>
      {form ? (
        <div className="row g-3">
          <div className="col-12"><FormField label="Name" required>{(p) => <input {...p} className="fv-input" value={form.name} maxLength={120} autoFocus onChange={(e) => setForm({ ...form, name: e.target.value })} />}</FormField></div>
          <div className="col-6"><FormField label="Phone" optional>{(p) => <input {...p} className="fv-input" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />}</FormField></div>
          <div className="col-6"><FormField label="GSTIN" optional>{(p) => <input {...p} className="fv-input" value={form.gstin} maxLength={15} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} />}</FormField></div>
          {problem && <div className="col-12"><div className="fv-banner fv-banner-warn" role="alert">{problem}</div></div>}
          <div className="col-12 d-flex gap-2 justify-content-end"><Button variant="ghost" onClick={() => { setForm(null); setProblem(null); }}>Back</Button><Button onClick={() => void save()} loading={busy}>Save supplier</Button></div>
        </div>
      ) : (
        <>
          {problem && <div className="fv-banner fv-banner-warn mb-2" role="alert">{problem}</div>}
          <div className="mb-2"><Button size="sm" leftIcon={<FaPlus />} onClick={() => setForm({ id: null, name: "", phone: "", gstin: "" })}>Add a supplier</Button></div>
          {!list ? <LoadingState label="Loading..." /> : !list.length ? <p className="text-secondary mb-0">No suppliers yet. You can also enter a purchase without one.</p> : (
            <div className="d-flex flex-column gap-1">
              {list.map((s) => (
                <div key={s.id} className="d-flex align-items-center justify-content-between gap-2 py-2" style={{ borderBottom: "1px solid rgba(0,0,0,.06)", opacity: s.is_active ? 1 : 0.6 }}>
                  <div><div className="fw-semibold">{s.name} {!s.is_active && <StatusChip tone="neutral">Hidden</StatusChip>}</div><div className="text-secondary" style={{ fontSize: "0.8rem" }}>{[s.phone, s.gstin].filter(Boolean).join(" · ") || " "}</div></div>
                  <div className="d-flex gap-1"><Button variant="ghost" size="sm" onClick={() => setForm({ id: s.id, name: s.name, phone: s.phone ?? "", gstin: s.gstin ?? "" })}>Edit</Button><Button variant="ghost" size="sm" onClick={() => void run(() => api.editSupplier(s.id, { is_active: !s.is_active }), { silent: true, onSuccess: () => void load() })}>{s.is_active ? "Hide" : "Show"}</Button></div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
