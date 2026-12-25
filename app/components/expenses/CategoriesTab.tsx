"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaPlus, FaMagic } from "react-icons/fa";
import type { Category, ExpenseApi } from "../../lib/api/expenseApi";
import { useAction } from "../../lib/useAction";
import { useToast } from "../../context/ToastContext";
import Button from "../ui/Button";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { CategoryDialog, SuggestionsDialog } from "./CategoryDialogs";
import { errText } from "./shared";

const NO_GROUP = "Other";

/** The categories of expenses: the owner makes them for the whole business or one outlet, a manager for his own outlet only. */
export default function CategoriesTab({ api, outletName, canManage, canBusiness, canSeeAll, refreshKey, onChanged }: {
  api: ExpenseApi; outletName: string; canManage: boolean; canBusiness: boolean; canSeeAll: boolean; refreshKey: number; onChanged: () => void;
}) {
  const toast = useToast();
  const { busy, run } = useAction();
  const [rows, setRows] = useState<Category[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showOff, setShowOff] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [dialog, setDialog] = useState<{ editing: Category | null } | null>(null);
  const [suggest, setSuggest] = useState(false);

  const load = useCallback(async () => {
    try { setRows(await api.categories({ include_inactive: showOff, all: showAll })); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, showOff, showAll]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  const groups = useMemo(() => {
    const m = new Map<string, Category[]>();
    for (const c of rows ?? []) { const g = c.group_name || NO_GROUP; m.set(g, [...(m.get(g) ?? []), c]); }
    return [...m.entries()].sort((a, b) => (a[0] === NO_GROUP ? 1 : b[0] === NO_GROUP ? -1 : a[0].localeCompare(b[0])));
  }, [rows]);
  const groupNames = useMemo(() => groups.map(([g]) => g).filter((g) => g !== NO_GROUP), [groups]);

  const toggle = async (c: Category) => {
    const done = await run(() => api.editCategory(c.id, { is_active: !c.is_active }), { silent: false, success: c.is_active ? `${c.name} is switched off` : `${c.name} is on again` });
    if (done) { void load(); onChanged(); }
  };

  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows) return <LoadingState label="Loading categories..." />;

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap gap-2 align-items-center">
        {canManage && <Button leftIcon={<FaPlus />} onClick={() => setDialog({ editing: null })}>New category</Button>}
        {canManage && <Button variant="soft" leftIcon={<FaMagic />} onClick={() => setSuggest(true)}>Add ready-made categories</Button>}
        <div className="ms-auto d-flex flex-wrap gap-3">
          <label className="d-flex align-items-center gap-2" style={{ fontSize: "0.85rem" }}><input type="checkbox" checked={showOff} onChange={(e) => setShowOff(e.target.checked)} />Show switched-off</label>
          {canSeeAll && <label className="d-flex align-items-center gap-2" style={{ fontSize: "0.85rem" }}><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />Show every outlet&apos;s categories</label>}
        </div>
      </div>
      <p className="text-secondary mb-0" style={{ fontSize: "0.84rem" }}>
        {canBusiness ? "A category for every outlet is seen everywhere. A category for one outlet is seen only there." : "You make categories for your own outlet. Categories of the whole business are made by the owner."}
        {" "}A category is never deleted, so old expenses always keep theirs; you can switch it off.
      </p>

      {!rows.length ? (
        <EmptyState title="No categories yet" description="Categories tell you where the money goes: gas, vegetables, rent, salary. Add the ready-made list and change it later, or make your own."
          action={canManage ? <Button variant="soft" leftIcon={<FaMagic />} onClick={() => setSuggest(true)}>Add ready-made categories</Button> : undefined} />
      ) : groups.map(([g, items]) => (
        <section key={g} aria-label={g}>
          <h3 className="text-secondary text-uppercase fw-semibold mb-2" style={{ fontSize: "0.72rem", letterSpacing: "0.06em" }}>{g}</h3>
          <ul className="list-unstyled mb-0 rounded-3 overflow-hidden" style={{ border: "1px solid var(--border-color)" }}>
            {items.map((c, i) => (
              <li key={c.id} className="d-flex flex-wrap align-items-center gap-2 px-3 py-2" style={{ borderTop: i ? "1px solid var(--border-color)" : undefined, opacity: c.is_active ? 1 : 0.6 }}>
                <span className="fw-semibold flex-grow-1" style={{ minWidth: 140 }}>{c.name}</span>
                {c.scope === "business" ? <StatusChip tone="info" dot={false}>All outlets</StatusChip> : <StatusChip tone="neutral" dot={false}>{c.outlet_name ?? outletName} only</StatusChip>}
                {!c.is_active && <StatusChip tone="warning">Switched off</StatusChip>}
                <span className="text-secondary text-nowrap" style={{ fontSize: "0.8rem", minWidth: 90, textAlign: "right" }}>{c.used ? `${c.used} expense${c.used === 1 ? "" : "s"}` : "not used yet"}</span>
                {canManage && c.can_edit && (
                  <span className="d-inline-flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setDialog({ editing: c })}>Rename</Button>
                    <Button size="sm" variant="ghost" onClick={() => void toggle(c)} disabled={busy}>{c.is_active ? "Switch off" : "Switch on"}</Button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <CategoryDialog api={api} open={!!dialog} editing={dialog?.editing ?? null} onClose={() => setDialog(null)} canBusiness={canBusiness} outletName={outletName} groups={groupNames}
        onSaved={(c) => { toast.success(dialog?.editing ? "Category saved" : `${c.name} is ready to use`); setDialog(null); void load(); onChanged(); }} />
      <SuggestionsDialog api={api} open={suggest} onClose={() => setSuggest(false)} canBusiness={canBusiness} outletName={outletName}
        onAdded={(n) => { toast.success(n ? `${n} categor${n === 1 ? "y" : "ies"} added` : "Nothing new to add"); setSuggest(false); void load(); onChanged(); }} />
    </div>
  );
}
