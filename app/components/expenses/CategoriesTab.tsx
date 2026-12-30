"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaMagic, FaPlus, FaTrashAlt } from "react-icons/fa";
import type { Category, ExpenseApi } from "../../lib/api/expenseApi";
import { useAction } from "../../lib/useAction";
import { useToast } from "../../context/ToastContext";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import { Card, Chip, COLOR } from "../cash/ui";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { CategoryDialog, SuggestionsDialog } from "./CategoryDialogs";
import { CatAvatar, errText } from "./shared";

const NO_GROUP = "Other";

/** The categories of expenses: the owner makes them for the whole business or one outlet, a manager for his own outlet only. */
export default function CategoriesTab({ api, outletName, canManage, canBusiness, canSeeAll, refreshKey, onChanged }: {
  api: ExpenseApi; outletName: string; canManage: boolean; canBusiness: boolean; canSeeAll: boolean; refreshKey: number; onChanged: () => void;
}) {
  const toast = useToast();
  const { busy, run } = useAction();
  const [rows, setRows] = useState<Category[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [find, setFind] = useState("");
  const [showOff, setShowOff] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [dialog, setDialog] = useState<{ editing: Category | null } | null>(null);
  const [suggest, setSuggest] = useState(false);
  const [removing, setRemoving] = useState<Category | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setRows(await api.categories({ include_inactive: showOff, all: showAll })); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, showOff, showAll]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  const groups = useMemo(() => {
    const m = new Map<string, Category[]>();
    for (const c of (rows ?? []).filter((x) => !find.trim() || x.name.toLowerCase().includes(find.trim().toLowerCase()))) { const g = c.group_name || NO_GROUP; m.set(g, [...(m.get(g) ?? []), c]); }
    return [...m.entries()].sort((a, b) => (a[0] === NO_GROUP ? 1 : b[0] === NO_GROUP ? -1 : a[0].localeCompare(b[0])));
  }, [rows, find]);
  const groupNames = useMemo(() => groups.map(([g]) => g).filter((g) => g !== NO_GROUP), [groups]);

  const toggle = async (c: Category) => {
    const done = await run(() => api.editCategory(c.id, { is_active: !c.is_active }), { silent: false, success: c.is_active ? `${c.name} is switched off` : `${c.name} is on again` });
    if (done) { void load(); onChanged(); }
  };

  const remove = async () => {
    if (!removing) return;
    setRemoveError(null);
    const done = await run(() => api.deleteCategory(removing.id), { silent: true, success: `${removing.name} was removed`, onError: (_m, x) => setRemoveError(errText(x)) });
    if (done) { setRemoving(null); void load(); onChanged(); }
  };

  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows) return <LoadingState label="Loading categories..." />;

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap gap-2 align-items-center">
        {canManage && <Button leftIcon={<FaPlus />} onClick={() => setDialog({ editing: null })}>New category</Button>}
        {canManage && <Button variant="soft" leftIcon={<FaMagic />} onClick={() => setSuggest(true)}>Add ready-made categories</Button>}
        <input type="search" className="fv-input" style={{ minHeight: 40, width: 220 }} placeholder="Find a category" aria-label="Find a category" value={find} onChange={(e) => setFind(e.target.value)} />
        <div className="ms-auto d-flex flex-wrap gap-3">
          <label className="d-flex align-items-center gap-2" style={{ fontSize: "0.85rem" }}><input type="checkbox" checked={showOff} onChange={(e) => setShowOff(e.target.checked)} />Show switched-off</label>
          {canSeeAll && <label className="d-flex align-items-center gap-2" style={{ fontSize: "0.85rem" }}><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />Show every outlet&apos;s categories</label>}
        </div>
      </div>
      <p className="mb-0" style={{ fontSize: 14, color: COLOR.mute }}>
        {canBusiness ? "A category for every outlet is seen everywhere. A category for one outlet is seen only there." : "You make categories for your own outlet. Categories of the whole business are made by the owner."}
        {" "}A category is never deleted, so old expenses always keep theirs; you can switch it off.
      </p>

      {!rows.length ? (
        <Card><EmptyState title="No categories yet" description="Categories tell you where the money goes: gas, vegetables, rent, salary. Add the ready-made list and change it later, or make your own."
          action={canManage ? <Button variant="soft" leftIcon={<FaMagic />} onClick={() => setSuggest(true)}>Add ready-made categories</Button> : undefined} /></Card>
      ) : groups.map(([g, items]) => (
        <Card key={g} pad="0" style={{ overflow: "hidden" }}>
          <div className="d-flex align-items-center justify-content-between gap-2" style={{ padding: "12px 20px", background: "var(--bg-surface-muted, transparent)", borderBottom: `1px solid ${COLOR.line}` }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>{g}</div>
            <span style={{ fontSize: 12.5, color: COLOR.mute }}>{items.length} {items.length === 1 ? "category" : "categories"}</span>
          </div>
          <ul className="list-unstyled mb-0">
            {items.map((c, i) => (
              <li key={c.id} className="d-flex flex-wrap align-items-center gap-2" style={{ padding: "12px 20px", borderTop: i ? `1px solid ${COLOR.line}` : undefined, opacity: c.is_active ? 1 : 0.6 }}>
                <CatAvatar name={c.name} size={34} />
                <span style={{ fontWeight: 700, flexGrow: 1, minWidth: 140, fontSize: 15 }}>{c.name}</span>
                {c.scope === "business" ? <Chip tone="blue">All outlets</Chip> : <Chip tone="grey">{c.outlet_name ?? outletName} only</Chip>}
                {!c.is_active && <Chip tone="amber">Switched off</Chip>}
                <span style={{ fontSize: 13, color: COLOR.mute, minWidth: 100, textAlign: "right", whiteSpace: "nowrap" }}>{c.used ? `${c.used} expense${c.used === 1 ? "" : "s"}` : "not used yet"}</span>
                {canManage && c.can_edit && (
                  <span className="d-inline-flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setDialog({ editing: c })}>Rename</Button>
                    <Button size="sm" variant="ghost" onClick={() => void toggle(c)} disabled={busy}>{c.is_active ? "Switch off" : "Switch on"}</Button>
                    {c.used === 0 && <Button size="sm" variant="danger-soft" leftIcon={<FaTrashAlt size={11} />} onClick={() => { setRemoveError(null); setRemoving(c); }} disabled={busy}>Delete</Button>}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      ))}

      <ConfirmDialog open={!!removing} danger title="Delete this category?" confirmLabel="Delete it" submitting={busy} error={removeError}
        description={removing ? `"${removing.name}" has no expense yet, so it can be removed completely. This cannot be undone.` : ""} onCancel={() => setRemoving(null)} onConfirm={() => void remove()} />
      <CategoryDialog api={api} open={!!dialog} editing={dialog?.editing ?? null} onClose={() => setDialog(null)} canBusiness={canBusiness} outletName={outletName} groups={groupNames}
        onSaved={(c) => { toast.success(dialog?.editing ? "Category saved" : `${c.name} is ready to use`); setDialog(null); void load(); onChanged(); }} />
      <SuggestionsDialog api={api} open={suggest} onClose={() => setSuggest(false)} canBusiness={canBusiness} outletName={outletName}
        onAdded={(n) => { toast.success(n ? `${n} categor${n === 1 ? "y" : "ies"} added` : "Nothing new to add"); setSuggest(false); void load(); onChanged(); }} />
    </div>
  );
}
