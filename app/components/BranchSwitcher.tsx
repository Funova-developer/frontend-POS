"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { FaCheck, FaChevronDown, FaSearch, FaStore, FaThLarge } from "react-icons/fa";
import { useBranch } from "../context/BranchContext";
import { filterBranches, groupByProperty } from "../lib/branchChoice";

/**
 * The branch (outlet) everything on the screen is about. People with one branch just see its name.
 * People with more (the owner: all of them; a general manager: those of the property) pick from a list grouped by property.
 */
const ALL = "__all__";

export default function BranchSwitcher() {
  const { branches, active, activeId, canSwitch, setActive, loading, supportsAll, allSelected, chooseAll } = useBranch();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [cursor, setCursor] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();

  const shown = useMemo(() => filterBranches(branches, text), [branches, text]);
  const groups = useMemo(() => groupByProperty(shown), [shown]);
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const allRow = supportsAll && !text.trim();

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", key); };
  }, [open]);

  if (loading && !active) return <div className="df-branch df-branch-skeleton" aria-hidden="true" />;
  if (!active) return null;

  const body = (
    <>
      <span className="df-branch-icon">{allSelected ? <FaThLarge size={13} /> : <FaStore size={13} />}</span>
      <span className="df-branch-text">
        <span className="df-branch-name">{allSelected ? "All outlets" : active.name}</span>
        {allSelected ? <span className="df-branch-sub">Whole business</span> : active.property_name && <span className="df-branch-sub">{active.property_name}</span>}
      </span>
    </>
  );

  if (!canSwitch) return <div className="df-branch is-static" title="Your branch">{body}</div>;

  const choose = (id: string) => { if (id === ALL) chooseAll(); else setActive(id); setOpen(false); setText(""); };

  return (
    <div className="position-relative" ref={root}>
      <button
        type="button"
        className="df-branch"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`Branch: ${allSelected ? "All outlets" : active.name}. Change branch`}
        onClick={() => { setOpen((o) => !o); setCursor(Math.max(0, flat.findIndex((b) => b.id === activeId))); }}
      >
        {body}
        <FaChevronDown size={10} className="df-branch-chev" aria-hidden="true" />
      </button>

      {open && (
        <div className="df-branch-menu" role="presentation">
          {branches.length > 6 && (
            <label className="df-branch-search">
              <FaSearch size={11} aria-hidden="true" />
              <input
                autoFocus
                value={text}
                onChange={(e) => { setText(e.target.value); setCursor(0); }}
                placeholder="Find a branch"
                aria-label="Find a branch"
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(flat.length - 1, c + 1)); }
                  if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
                  if (e.key === "Enter" && flat[cursor]) choose(flat[cursor].id);
                }}
              />
            </label>
          )}
          <div id={listId} role="listbox" aria-label="Branches" className="df-branch-list fv-scroll-y">
            {allRow && (
              <button type="button" role="option" aria-selected={allSelected} className={`df-branch-item ${allSelected ? "is-active" : ""}`} onClick={() => choose(ALL)}>
                <span className="text-truncate">All outlets</span>
                {allSelected && <FaCheck size={11} aria-hidden="true" />}
              </button>
            )}
            {groups.length === 0 && <div className="df-branch-empty">No branch matches “{text}”.</div>}
            {groups.map((g) => (
              <div key={g.title ?? "all"}>
                {g.title && <div className="df-branch-group">{g.title}</div>}
                {g.items.map((b) => {
                  const i = flat.indexOf(b);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      role="option"
                      aria-selected={b.id === activeId && !allSelected}
                      className={`df-branch-item ${b.id === activeId && !allSelected ? "is-active" : ""} ${i === cursor ? "is-cursor" : ""}`}
                      onMouseEnter={() => setCursor(i)}
                      onClick={() => choose(b.id)}
                    >
                      <span className="text-truncate">{b.name}</span>
                      {b.id === activeId && !allSelected && <FaCheck size={11} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
