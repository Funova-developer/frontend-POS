"use client";

import { useEffect, useMemo, useState } from "react";
import type { Category, ExpenseApi, Suggestion } from "../../lib/api/expenseApi";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { errText } from "./shared";
import { COLOR, Tab, errorStyle, tint } from "../cash/ui";

type Scope = "outlet" | "business";

/** Who the category is for: this outlet only, or every outlet of the business (only for someone who may). */
function ScopePicker({ value, onChange, canBusiness, outletName }: { value: Scope; onChange: (s: Scope) => void; canBusiness: boolean; outletName: string }) {
  if (!canBusiness) return <p className="text-secondary mb-0" style={{ fontSize: "0.84rem" }}>This category will be seen only at <strong>{outletName}</strong>.</p>;
  return (
    <fieldset className="d-flex flex-column gap-2">
      <legend className="fv-label mb-1" style={{ fontSize: "0.85rem", fontWeight: 600 }}>Who can use it?</legend>
      <label className="d-flex gap-2 align-items-start"><input type="radio" name="scope" checked={value === "outlet"} onChange={() => onChange("outlet")} className="mt-1" />
        <span><span className="fw-semibold">Only {outletName}</span><span className="d-block text-secondary" style={{ fontSize: "0.8rem" }}>The other outlets do not see it.</span></span></label>
      <label className="d-flex gap-2 align-items-start"><input type="radio" name="scope" checked={value === "business"} onChange={() => onChange("business")} className="mt-1" />
        <span><span className="fw-semibold">Every outlet of the business</span><span className="d-block text-secondary" style={{ fontSize: "0.8rem" }}>Everybody picks it, and reports add it up across outlets.</span></span></label>
    </fieldset>
  );
}

/** Make a category, or change the name and heading of one. */
export function CategoryDialog({ api, open, onClose, onSaved, editing, canBusiness, outletName, groups }: {
  api: ExpenseApi; open: boolean; onClose: () => void; onSaved: (c: Category) => void; editing: Category | null; canBusiness: boolean; outletName: string; groups: string[];
}) {
  const { busy, run } = useAction();
  const [name, setName] = useState(""); const [group, setGroup] = useState(""); const [scope, setScope] = useState<Scope>("outlet");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => { setName(editing?.name ?? ""); setGroup(editing?.group_name ?? ""); setScope("outlet"); setError(null); }, 0);
    return () => clearTimeout(t);
  }, [open, editing]);
  const ok = name.trim().length >= 2 && !busy;
  const save = async () => {
    setError(null);
    const done = await run(() => editing
      ? api.editCategory(editing.id, { name: name.trim(), group_name: group.trim() || null })
      : api.addCategory({ name: name.trim(), group_name: group.trim() || undefined, scope }), { silent: true, onError: (_m, e) => setError(errText(e)) });
    if (done) onSaved(done);
  };
  return (
    <Modal open={open} onClose={onClose} title={editing ? "Change category" : "New category"} dismissible={!busy} dirty={name.trim() !== (editing?.name ?? "")} size="md"
      description={editing ? undefined : "A category groups expenses, like Gas, Vegetables or Rent, so the reports show where the money went."}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy} disabled={!ok}>{editing ? "Save" : "Make category"}</Button></>}>
      <form className="d-flex flex-column gap-3" onSubmit={(e) => { e.preventDefault(); if (ok) void save(); }}>
        {error && <div role="alert" style={errorStyle}>{error}</div>}
        <FormField label="Name" required>{(p) => <input {...p} className="fv-input" value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} placeholder="For example: Gas cylinder" />}</FormField>
        <FormField label="Heading" optional hint="Keeps a long list tidy, like Kitchen and stock, or Staff.">
          {(p) => <><input {...p} className="fv-input" list="expense-groups" value={group} maxLength={40} onChange={(e) => setGroup(e.target.value)} /><datalist id="expense-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist></>}
        </FormField>
        {!editing && <ScopePicker value={scope} onChange={setScope} canBusiness={canBusiness} outletName={outletName} />}
        {editing && <p className="text-secondary mb-0" style={{ fontSize: "0.82rem" }}>Old expenses keep working: they show the new name. A category is never deleted, you can only switch it off.</p>}
      </form>
    </Modal>
  );
}

/** Ready-made categories: tick the ones you want and add them in one go. Nothing is added unless the person says so. */
export function SuggestionsDialog({ api, open, onClose, onAdded, canBusiness, outletName }: {
  api: ExpenseApi; open: boolean; onClose: () => void; onAdded: (n: number) => void; canBusiness: boolean; outletName: string;
}) {
  const { busy, run } = useAction();
  const [scope, setScope] = useState<Scope>("outlet");
  const [list, setList] = useState<Suggestion[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    const t = setTimeout(() => {
      setList(null); setLoadError(null); setError(null);
      api.suggestions(scope).then((r) => { if (live) { setList(r); setPicked(new Set(r.filter((s) => !s.already_added).map((s) => s.key))); } }).catch((e) => { if (live) setLoadError(errText(e)); });
    }, 0);
    return () => { live = false; clearTimeout(t); };
  }, [open, scope, api]);

  const groups = useMemo(() => {
    const m = new Map<string, Suggestion[]>();
    for (const s of list ?? []) m.set(s.group_name, [...(m.get(s.group_name) ?? []), s]);
    return [...m.entries()];
  }, [list]);
  const free = (list ?? []).filter((s) => !s.already_added);
  const toggle = (k: string) => setPicked((cur) => { const n = new Set(cur); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const add = async () => {
    setError(null);
    const done = await run(() => api.seed(scope, [...picked]), { silent: true, onError: (_m, e) => setError(errText(e)) });
    if (done) onAdded(done.added);
  };
  return (
    <Modal open={open} onClose={onClose} title="Ready-made categories" size="lg" dismissible={!busy}
      description="Tick the ones your outlet needs. You can change the names later, and add your own."
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void add()} loading={busy} disabled={!picked.size || busy}>{picked.size ? `Add ${picked.size} categor${picked.size === 1 ? "y" : "ies"}` : "Add"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        {error && <div role="alert" style={errorStyle}>{error}</div>}
        {canBusiness ? (
          <div className="d-flex flex-wrap gap-2" role="group" aria-label="Who can use them">
            <Tab on={scope === "outlet"} onClick={() => setScope("outlet")}>Only {outletName}</Tab>
            <Tab on={scope === "business"} onClick={() => setScope("business")}>Every outlet</Tab>
          </div>
        ) : <p className="text-secondary mb-0" style={{ fontSize: "0.84rem" }}>They will be seen only at <strong>{outletName}</strong>.</p>}
        {loadError ? <ErrorState message={loadError} /> : !list ? <LoadingState label="Loading the list..." /> : !groups.length ? <EmptyState title="No suggestions" /> : (
          <>
            <div className="d-flex gap-2 align-items-center">
              <Button size="sm" variant="ghost" onClick={() => setPicked(new Set(free.map((s) => s.key)))} disabled={!free.length}>Select all</Button>
              <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())} disabled={!picked.size}>Select none</Button>
              {!free.length && <span className="text-secondary" style={{ fontSize: "0.84rem" }}>Everything on this list is already added.</span>}
            </div>
            <div className="row g-3 align-items-start">
              {groups.map(([g, items]) => {
                const left = items.filter((s) => !s.already_added);
                const all = left.length > 0 && left.every((s) => picked.has(s.key));
                return (
                  <div key={g} className="col-12 col-md-6">
                    <div style={{ border: `1px solid ${COLOR.line}`, borderRadius: 14, overflow: "hidden" }}>
                      <div className="d-flex justify-content-between align-items-center" style={{ padding: "10px 14px", background: "var(--bg-surface-muted, transparent)", borderBottom: `1px solid ${COLOR.line}` }}>
                        <span style={{ fontWeight: 700, fontSize: 14 }}>{g}</span>
                        {left.length > 0 && <button type="button" className="border-0 bg-transparent" style={{ fontSize: 12.5, fontWeight: 600, color: "var(--accent)" }}
                          onClick={() => setPicked((cur) => { const n = new Set(cur); for (const x of left) { if (all) n.delete(x.key); else n.add(x.key); } return n; })}>{all ? "Clear" : "Pick all"}</button>}
                      </div>
                      <div className="d-flex flex-wrap gap-2" style={{ padding: 12 }}>
                        {items.map((s) => {
                          const on = s.already_added || picked.has(s.key);
                          return (
                            <button key={s.key} type="button" disabled={s.already_added} aria-pressed={on} onClick={() => toggle(s.key)} className="border-0"
                              style={{ padding: "6px 12px", borderRadius: 999, fontSize: 13.5, fontWeight: 600, cursor: s.already_added ? "default" : "pointer", color: "inherit", opacity: s.already_added ? 0.55 : 1,
                                background: on ? tint(COLOR.good, 20) : "var(--bg-surface-muted, rgba(127,127,127,0.1))", boxShadow: on ? `inset 0 0 0 1.5px ${COLOR.good}` : "none" }}>
                              {on ? "✓ " : ""}{s.name}{s.already_added ? " · added" : ""}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
