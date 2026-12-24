"use client";

import { useCallback, useEffect, useState } from "react";
import { FaBalanceScale, FaPen, FaPlus, FaTrashAlt } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import type { StockApi, StockItem } from "../../lib/api/stockApi";
import { fmtNum } from "../../lib/stockText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import Select from "../ui/Select";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { AdjustDialog, ItemForm, WasteDialog } from "./ItemDialogs";
import { errText, LevelChip, Money } from "./shared";

const LEVELS = [{ value: "", label: "Everything" }, { value: "attention", label: "Needs attention" }, { value: "low", label: "Running low" }, { value: "out", label: "Finished" }, { value: "negative", label: "Below zero" }];

/** Every item on the shelf with how much is left. */
export default function ItemsTab({ api, caps, refreshKey, onChanged, dishes, initialLevel }: {
  api: StockApi; caps: { manage: boolean; adjust: boolean; waste: boolean }; refreshKey: number; onChanged: () => void; dishes: Array<{ id: string; name: string }>; initialLevel?: string;
}) {
  const toast = useToast();
  const { busy, run } = useAction();
  const [rows, setRows] = useState<StockItem[] | null>(null);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(""); const [group, setGroup] = useState(""); const [level, setLevel] = useState(initialLevel ?? "");
  const [groups, setGroups] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<StockItem | "new" | null>(null);
  const [adjust, setAdjust] = useState<StockItem | null>(null);
  const [waste, setWaste] = useState<StockItem | null>(null);
  const [archive, setArchive] = useState<StockItem | null>(null);
  const [showOff, setShowOff] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api.items({ page, limit: 25, search: search.trim() || undefined, group: group || undefined, level: level || undefined, include_inactive: showOff || undefined });
      setRows(r.data); setMeta({ page: r.meta.page, pages: r.meta.pages, total: r.meta.total }); setError(null);
    } catch (e) { setError(errText(e)); }
  }, [api, page, search, group, level, showOff]);
  useEffect(() => { const t = setTimeout(() => void load(), 200); return () => clearTimeout(t); }, [load, refreshKey]);
  useEffect(() => { api.groups().then((g) => setGroups(g.data)).catch(() => { /* the list still works */ }); }, [api, refreshKey]);

  const changed = () => { onChanged(); void load(); };
  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows) return <LoadingState label="Loading your stock..." />;
  const filtered = !!(search || group || level);
  return (
    <div>
      <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
        <input className="fv-input" style={{ maxWidth: 260 }} placeholder="Search an item" aria-label="Search stock items" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <div style={{ width: 190 }}><Select value={level} onValueChange={(v) => { setLevel(v); setPage(1); }} options={LEVELS} aria-label="Show" /></div>
        {!!groups.length && <div style={{ width: 170 }}><Select value={group} onValueChange={(v) => { setGroup(v); setPage(1); }} options={[{ value: "", label: "All headings" }, ...groups.map((g) => ({ value: g, label: g }))]} aria-label="Heading" /></div>}
        <label className="d-inline-flex align-items-center gap-2 text-secondary ms-1" style={{ fontSize: "0.85rem" }}><input type="checkbox" checked={showOff} onChange={(e) => { setShowOff(e.target.checked); setPage(1); }} /> Show archived</label>
        <div className="ms-auto d-flex gap-2">
          {caps.manage && <Button leftIcon={<FaPlus />} onClick={() => setForm("new")}>Add an item</Button>}
        </div>
      </div>
      {!rows.length ? (
        <EmptyState title={filtered ? "No item matches" : "No stock items yet"} description={filtered ? "Try another word, or show everything." : caps.manage ? "Add what you keep on the shelf: paneer, oil, ketchup, buns, gas. Then say what each dish is made of in Recipes." : "Ask a manager to add the stock items."}
          action={!filtered && caps.manage ? <Button leftIcon={<FaPlus />} onClick={() => setForm("new")}>Add the first item</Button> : undefined} />
      ) : (
        <div className="table-responsive">
          <table className="pos-table w-100">
            <thead><tr><th>Item</th><th className="text-end">On the shelf</th><th>Status</th><th className="text-end">Low at</th><th className="text-end">Worth</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} style={r.is_active ? undefined : { opacity: 0.6 }}>
                  <td><div className="fw-semibold">{r.name} {!r.is_active && <StatusChip tone="neutral">Archived</StatusChip>}</div><div className="text-secondary" style={{ fontSize: "0.78rem" }}>{[r.group_name, r.sku].filter(Boolean).join(" · ") || " "}</div></td>
                  <td className="text-end fw-semibold" style={{ fontVariantNumeric: "tabular-nums", color: r.level === "negative" ? "var(--fv-danger, #b42318)" : undefined }}>{r.quantity_text}</td>
                  <td><LevelChip level={r.level} /></td>
                  <td className="text-end text-secondary">{r.reorder_level_display > 0 ? `${fmtNum(r.reorder_level_display)} ${r.display_unit}` : "—"}</td>
                  <td className="text-end"><Money paise={r.value_paise} /></td>
                  <td className="text-end text-nowrap">
                    {r.is_active && caps.adjust && <Button variant="ghost" size="sm" leftIcon={<FaBalanceScale />} onClick={() => setAdjust(r)}>Correct</Button>}
                    {r.is_active && caps.waste && <Button variant="ghost" size="sm" leftIcon={<FaTrashAlt />} onClick={() => setWaste(r)}>Waste</Button>}
                    {caps.manage && <Button variant="ghost" size="sm" leftIcon={<FaPen />} onClick={() => setForm(r)}>Edit</Button>}
                    {caps.manage && !r.is_active && <Button variant="soft" size="sm" loading={busy} onClick={() => void run(() => api.editItem(r.id, { is_active: true }), { success: `${r.name} is back.`, onSuccess: changed })}>Bring back</Button>}
                    {caps.manage && r.is_active && <Button variant="ghost" size="sm" onClick={() => setArchive(r)}>Archive</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {meta.pages > 1 && (
        <div className="d-flex align-items-center justify-content-between mt-3">
          <span className="text-secondary" style={{ fontSize: "0.85rem" }}>{meta.total} items · page {meta.page} of {meta.pages}</span>
          <div className="d-flex gap-2"><Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button variant="secondary" size="sm" disabled={page >= meta.pages} onClick={() => setPage(page + 1)}>Next</Button></div>
        </div>
      )}
      {form && <ItemForm api={api} item={form === "new" ? null : form} groups={groups} canOpening={caps.adjust} onClose={() => setForm(null)} onSaved={(i) => { toast.success(`${i.name} is saved.`, "Saved"); setForm(null); changed(); }} />}
      {adjust && <AdjustDialog api={api} item={adjust} onClose={() => setAdjust(null)} onDone={() => { setAdjust(null); changed(); }} />}
      {waste && <WasteDialog api={api} items={rows} item={waste} dishes={dishes} onClose={() => setWaste(null)} onDone={() => { setWaste(null); changed(); }} />}
      {archive && <ConfirmDialog open title={`Archive ${archive.name}?`} description="It disappears from the lists and can be brought back any time. An item that is used in a recipe cannot be archived." confirmLabel="Archive" hint="You can bring it back from Show archived." submitting={busy}
        onCancel={() => setArchive(null)} onConfirm={() => void run(() => api.editItem(archive.id, { is_active: false }), { success: `${archive.name} is archived.`, onSuccess: () => { setArchive(null); changed(); }, onError: () => setArchive(null) })} />}
    </div>
  );
}
