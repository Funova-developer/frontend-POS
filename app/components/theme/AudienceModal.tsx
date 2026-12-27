"use client";

import { useMemo, useState } from "react";
import { FaSearch } from "react-icons/fa";
import type { Audience } from "../../lib/api/themeApi";
import type { TenantInfo } from "../../lib/api/types";
import Button from "../ui/Button";
import Modal from "../ui/Modal";

/** Who may use a theme: every business, or only the ones you tick. Built for many businesses at once: search, tick all, apply once. */
export default function AudienceModal({
  open, themeName, tenants, initialMode, initialIds, busy, error, onClose, onSave,
}: {
  open: boolean;
  themeName: string;
  tenants: TenantInfo[];
  initialMode: Audience;
  initialIds: string[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (mode: Audience, ids: string[]) => void;
}) {
  const [mode, setMode] = useState<Audience>(initialMode);
  const [ids, setIds] = useState<Set<string>>(new Set(initialIds));
  const [q, setQ] = useState("");
  const shown = useMemo(() => tenants.filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase())), [tenants, q]);
  const allShownOn = shown.length > 0 && shown.every((t) => ids.has(t.id));
  const toggleShown = () => setIds((old) => { const n = new Set(old); shown.forEach((t) => (allShownOn ? n.delete(t.id) : n.add(t.id))); return n; });
  const unknown = initialIds.filter((id) => !tenants.some((t) => t.id === id)).length;
  const same = mode === initialMode && (mode === "all" || (ids.size === initialIds.length && initialIds.every((i) => ids.has(i))));

  return (
    <Modal open={open} onClose={onClose} size="lg" title={`Who can use ${themeName}?`} description="A rule you set for one business still wins over this." dirty={!same && !busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button loading={busy} disabled={same} onClick={() => onSave(mode, [...ids])}>{mode === "all" ? "Open to everybody" : `Save for ${ids.size} ${ids.size === 1 ? "business" : "businesses"}`}</Button></>}>
      <div className="df-seg-group mb-3">
        <button type="button" className={`df-seg-btn ${mode === "all" ? "active" : ""}`} onClick={() => setMode("all")}>Every business</button>
        <button type="button" className={`df-seg-btn ${mode === "selected" ? "active" : ""}`} onClick={() => setMode("selected")}>Only chosen businesses</button>
      </div>
      {mode === "all" ? (
        <div style={{ color: "var(--text-secondary)", fontSize: "0.88rem" }}>Every business, including the ones you add later, can pick this theme. Nothing to tick.</div>
      ) : (
        <>
          <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
            <div className="position-relative flex-grow-1" style={{ minWidth: 200 }}>
              <FaSearch size={12} style={{ position: "absolute", left: 10, top: 12, color: "var(--text-secondary)" }} />
              <input className="form-control form-control-sm ps-4" placeholder="Search businesses" aria-label="Search businesses" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <Button size="sm" variant="secondary" onClick={toggleShown} disabled={shown.length === 0}>{allShownOn ? "Untick" : "Tick"} all {q.trim() ? "found" : `${shown.length}`}</Button>
            <Button size="sm" variant="ghost" onClick={() => setIds(new Set())} disabled={ids.size === 0}>Clear</Button>
          </div>
          <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }} className="mb-2">{ids.size} of {tenants.length} ticked{unknown > 0 ? ` (${unknown} ticked no longer in the list)` : ""}</div>
          {ids.size === 0 && <div role="alert" className="mb-2" style={{ fontSize: "0.8rem", color: "var(--fv-amber)" }}>Nobody is ticked, so no business will see this theme.</div>}
          <div style={{ maxHeight: 340, overflowY: "auto", border: "1px solid var(--border-color)", borderRadius: "var(--radius-card)" }}>
            {shown.length === 0 ? <div className="p-3" style={{ color: "var(--text-secondary)" }}>No business matches &ldquo;{q}&rdquo;.</div> : shown.map((t) => (
              <label key={t.id} className="d-flex align-items-center gap-2 px-3 py-2" style={{ borderBottom: "1px solid var(--border-color)", cursor: "pointer" }}>
                <input type="checkbox" className="form-check-input m-0" checked={ids.has(t.id)} onChange={() => setIds((old) => { const n = new Set(old); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); return n; })} />
                <span className="fw-semibold">{t.name}</span>
                {t.status && t.status !== "active" && <span className="fv-chip">{t.status}</span>}
              </label>
            ))}
          </div>
        </>
      )}
      {error && <div role="alert" className="mt-2" style={{ color: "var(--fv-red)", fontSize: "0.82rem" }}>{error}</div>}
    </Modal>
  );
}
