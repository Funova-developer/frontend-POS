"use client";

import { Fragment, useMemo, useState } from "react";
import { FaCheck, FaSearch } from "react-icons/fa";
import type { Role } from "../lib/api/types";
import { PERMISSION_GROUPS } from "../lib/permissionText";
import { GroupIcon, lookOf } from "./PermGlance";
import "../roles.css";

/** The permissions of one role as key -> limit (null = no limit). */
export function grantsOf(role: Role): Map<string, number | null> {
  const m = new Map<string, number | null>();
  for (const p of role.permissions ?? []) {
    if (typeof p === "string") m.set(p, null);
    else m.set(p.key, p.limit === null || p.limit === undefined ? null : Number(p.limit));
  }
  return m;
}

const TOTAL = PERMISSION_GROUPS.reduce((n, g) => n + g.items.length, 0);

/**
 * Roles side by side. The top shows how much each role can do as one bar, coloured by group; below, a table with one row
 * per thing a role can allow and one column per role. "Only what is different" hides the rows where every role agrees.
 */
export default function RolesCompare({ roles }: { roles: Role[] }) {
  const [query, setQuery] = useState("");
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);

  const shown = useMemo(() => {
    const chosen = roles.filter((r) => picked.includes(r.id));
    return chosen.length >= 2 ? chosen : roles;
  }, [roles, picked]);
  const sets = useMemo(() => shown.map(grantsOf), [shown]);

  const q = query.trim().toLowerCase();
  const groups = useMemo(
    () =>
      PERMISSION_GROUPS.map((g) => ({
        ...g,
        items: g.items.filter((i) => {
          if (q && !`${i.label} ${i.help} ${g.title}`.toLowerCase().includes(q)) return false;
          if (!onlyDiff) return true;
          return new Set(sets.map((s) => (s.has(i.key) ? `y${s.get(i.key) ?? ""}` : "n"))).size > 1;
        }),
      })).filter((g) => g.items.length > 0),
    [q, onlyDiff, sets],
  );

  const bars = useMemo(
    () =>
      shown
        .map((r, idx) => {
          const set = sets[idx];
          const parts = PERMISSION_GROUPS.map((g) => ({ id: g.id, title: g.title, n: g.items.filter((i) => set.has(i.key)).length }));
          return { role: r, parts, total: parts.reduce((n, p) => n + p.n, 0) };
        })
        .sort((a, b) => b.total - a.total),
    [shown, sets],
  );

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <div className="rl-compare">
      <section className="rl-card" aria-label="How much each role can do">
        <div className="rl-card-head">
          <h2>How much each role can do</h2>
          <span className="rl-muted">Out of {TOTAL} things. Each colour is one group.</span>
        </div>
        <div className="rl-bars">
          {bars.map((b) => (
            <div key={b.role.id} className="rl-barrow">
              <span className="rl-barname" title={b.role.name}>{b.role.name}</span>
              <span className="rl-stack" role="img" aria-label={`${b.role.name}: ${b.total} of ${TOTAL}`}>
                {b.parts.filter((p) => p.n > 0).map((p) => (
                  <i key={p.id} style={{ width: `${(p.n / TOTAL) * 100}%`, background: lookOf(p.id).color }} title={`${p.title}: ${p.n}`} />
                ))}
              </span>
              <span className="rl-barnum"><b>{b.total}</b> of {TOTAL}</span>
            </div>
          ))}
        </div>
        <div className="rl-legend">
          {PERMISSION_GROUPS.map((g) => (
            <span key={g.id}><i style={{ background: lookOf(g.id).color }} />{g.title}</span>
          ))}
        </div>
      </section>

      <section className="rl-card" aria-label="Roles side by side">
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
          <span className="rl-muted">{picked.length >= 2 ? "Comparing:" : "Comparing all roles. Pick two or more to narrow it down:"}</span>
          {roles.map((r) => (
            <button key={r.id} type="button" className="rl-pill" aria-pressed={picked.includes(r.id)} onClick={() => toggle(r.id)}>{r.name}</button>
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
              {groups.map((g) => {
                const full = PERMISSION_GROUPS.find((x) => x.id === g.id)!;
                return (
                  <Fragment key={g.id}>
                    <tr className="rl-cmp-group" style={{ "--g": lookOf(g.id).color } as React.CSSProperties}>
                      <th scope="row" className="rl-cmp-first"><GroupIcon id={g.id} /> {g.title}</th>
                      {sets.map((s, idx) => {
                        const n = full.items.filter((i) => s.has(i.key)).length;
                        return (
                          <td key={shown[idx].id}>
                            <span className="rl-mini"><i style={{ width: `${(n / full.items.length) * 100}%` }} /></span>
                            <span className="rl-mini-n">{n}/{full.items.length}</span>
                          </td>
                        );
                      })}
                    </tr>
                    {g.items.map((i) => (
                      <tr key={i.key}>
                        <th scope="row" className="rl-cmp-first">{i.label}</th>
                        {sets.map((s, idx) => {
                          const has = s.has(i.key);
                          const lim = s.get(i.key);
                          return (
                            <td key={shown[idx].id}>
                              {has ? (
                                <span className="rl-cmp-yes" title={lim === null || lim === undefined ? "Allowed" : `Allowed, up to ${lim}`}>
                                  <span className="rl-tick"><FaCheck size={9} aria-hidden /></span>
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
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
