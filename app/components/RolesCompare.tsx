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
          <h2>Who can do what</h2>
          <span className="rl-muted">Out of {TOTAL} things. The coloured fill shows how much of each group a role can do.</span>
        </div>
        <div className="rl-map-scroll">
          <div className="rl-map" style={{ "--cols": PERMISSION_GROUPS.length } as React.CSSProperties} role="table" aria-label="Coverage of each role by group">
            <div className="rl-map-row rl-map-head" role="row">
              <span role="columnheader" className="rl-map-first">Role</span>
              {PERMISSION_GROUPS.map((g) => (
                <span key={g.id} role="columnheader" className="rl-map-col" style={{ "--g": lookOf(g.id).color } as React.CSSProperties} title={g.title}>
                  <GroupIcon id={g.id} />
                  <em>{g.title}</em>
                </span>
              ))}
            </div>
            {bars.map((b) => {
              const pct = Math.round((b.total / TOTAL) * 100);
              return (
                <div key={b.role.id} className="rl-map-row" role="row">
                  <span role="rowheader" className="rl-map-first">
                    <span className="rl-donut" style={{ "--p": pct } as React.CSSProperties} aria-hidden><b>{pct}%</b></span>
                    <span className="rl-map-name">
                      <strong title={b.role.name}>{b.role.name}</strong>
                      <em>{b.total} of {TOTAL} things</em>
                    </span>
                  </span>
                  {b.parts.map((p, i) => {
                    const total = PERMISSION_GROUPS[i].items.length;
                    const share = total ? p.n / total : 0;
                    return (
                      <span
                        key={p.id}
                        role="cell"
                        className={`rl-heat ${p.n === 0 ? "none" : share === 1 ? "full" : ""}`}
                        style={{ "--g": lookOf(p.id).color, "--w": `${Math.round(share * 100)}%` } as React.CSSProperties}
                        title={`${b.role.name} · ${p.title}: ${p.n} of ${total}`}
                      >
                        <i aria-hidden="true" />
                        <span className="rl-heat-t">{p.title}</span>
                        <span className="rl-heat-v">{p.n === 0 ? "–" : share === 1 ? <FaCheck size={12} aria-label="All" /> : <>{p.n}<small>/{total}</small></>}</span>
                      </span>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
        <div className="rl-map-key" aria-hidden="true">
          <span className="rl-map-key-tick"><FaCheck size={9} /> = the whole group</span><span>Empty = nothing in that group</span>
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
