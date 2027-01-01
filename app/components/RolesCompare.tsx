"use client";

import { useMemo, useState } from "react";
import { FaCheck, FaSearch } from "react-icons/fa";
import type { Role } from "../lib/api/types";
import { PERMISSION_GROUPS } from "../lib/permissionText";
import "../roles.css";

/** The permissions of one role as key -> limit (null = no limit). */
function grants(role: Role): Map<string, number | null> {
  const m = new Map<string, number | null>();
  for (const p of role.permissions ?? []) {
    if (typeof p === "string") m.set(p, null);
    else m.set(p.key, p.limit === null || p.limit === undefined ? null : Number(p.limit));
  }
  return m;
}

/**
 * Roles side by side: one row per thing a role can allow, one column per role.
 * "Only differences" hides the rows where every role says the same, which is what you look for when you choose between two roles.
 */
export default function RolesCompare({ roles }: { roles: Role[] }) {
  const [query, setQuery] = useState("");
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);

  const shown = useMemo(() => {
    const chosen = roles.filter((r) => picked.includes(r.id));
    return chosen.length >= 2 ? chosen : roles;
  }, [roles, picked]);
  const sets = useMemo(() => shown.map(grants), [shown]);

  const q = query.trim().toLowerCase();
  const groups = useMemo(() => {
    return PERMISSION_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter((i) => {
        if (q && !`${i.label} ${i.help} ${g.title}`.toLowerCase().includes(q)) return false;
        if (!onlyDiff) return true;
        const states = sets.map((s) => (s.has(i.key) ? `y${s.get(i.key) ?? ""}` : "n"));
        return new Set(states).size > 1;
      }),
    })).filter((g) => g.items.length > 0);
  }, [q, onlyDiff, sets]);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <div className="rl-compare">
      <div className="rl-compare-bar">
        <label className="fv-search">
          <FaSearch size={12} aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search, for example “refund”" aria-label="Search what roles can do" />
        </label>
        <label className="rl-check">
          <input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} />
          <span>Only what is different</span>
        </label>
      </div>

      <div className="rl-compare-pick" role="group" aria-label="Roles to compare">
        <span className="rl-muted">{picked.length >= 2 ? "Comparing" : "Comparing everything. Pick two or more to narrow it down:"}</span>
        {roles.map((r) => (
          <button key={r.id} type="button" className="rl-pill" aria-pressed={picked.includes(r.id)} onClick={() => toggle(r.id)}>
            {r.name}
          </button>
        ))}
        {picked.length > 0 && <button type="button" className="rl-linkbtn" onClick={() => setPicked([])}>Clear</button>}
      </div>

      <div className="rl-compare-scroll">
        <table className="rl-compare-table">
          <thead>
            <tr>
              <th scope="col" className="rl-cmp-first">What they can do</th>
              {shown.map((r) => (
                <th scope="col" key={r.id}>
                  <span className="rl-cmp-role">{r.name}</span>
                  <span className="rl-cmp-sub">{r.people_count ?? 0} {(r.people_count ?? 0) === 1 ? "person" : "people"}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.length === 0 && (
              <tr><td colSpan={shown.length + 1} className="rl-cmp-empty">{onlyDiff ? "These roles do not differ for this search." : "Nothing matches. Try a different word."}</td></tr>
            )}
            {groups.map((g) => (
              <RowGroup key={g.id} title={g.title} cols={shown.length}>
                {g.items.map((i) => (
                  <tr key={i.key}>
                    <th scope="row" className="rl-cmp-first">{i.label}</th>
                    {sets.map((s, idx) => {
                      const has = s.has(i.key);
                      const lim = s.get(i.key);
                      return (
                        <td key={shown[idx].id} className={has ? "yes" : "no"}>
                          {has ? (
                            <span className="rl-cmp-yes" title={lim === null || lim === undefined ? "Allowed" : `Allowed, up to ${lim}`}>
                              <FaCheck size={10} aria-hidden />
                              {lim !== null && lim !== undefined && i.limit && <em>up to {lim}{i.limit.unit.startsWith("%") ? "%" : ""}</em>}
                              <span className="visually-hidden">Allowed</span>
                            </span>
                          ) : (
                            <span className="rl-cmp-no" aria-label="Not allowed">–</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </RowGroup>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RowGroup({ title, cols, children }: { title: string; cols: number; children: React.ReactNode }) {
  return (
    <>
      <tr className="rl-cmp-group"><th colSpan={cols + 1} scope="colgroup">{title}</th></tr>
      {children}
    </>
  );
}
