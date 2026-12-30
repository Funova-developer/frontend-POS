"use client";

import { cell, columns, isNumberKey, label, parts, type Row } from "../../lib/autoView";

/** Number tiles. */
export function Stats({ items }: { items: [string, unknown][] }) {
  if (!items.length) return null;
  return (
    <div className="row g-2">
      {items.map(([k, v]) => (
        <div key={k} className="col-6 col-md-4 col-xl-3">
          <div className="pos-surface-muted rounded-3 p-3 h-100">
            <div className="text-secondary" style={{ fontSize: "0.78rem" }}>{label(k)}</div>
            <div className="fw-bold mt-1" style={{ fontSize: "1.2rem", fontVariantNumeric: "tabular-nums", overflowWrap: "anywhere" }}>{cell(k, v)}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** A table of rows. `actions` adds a last column of buttons. */
export function DataTable({ rows, only, actions }: { rows: Row[]; only?: string[]; actions?: (row: Row) => React.ReactNode }) {
  const cols = only ?? columns(rows);
  return (
    <div className="table-responsive">
      <table className="table table-sm align-middle mb-0" style={{ fontSize: "0.85rem" }}>
        <thead>
          <tr>
            {cols.map((c) => <th key={c} scope="col" className={`text-secondary fw-semibold text-nowrap ${isNumberKey(rows, c) ? "text-end" : ""}`}>{c === "label" ? "Name" : label(c)}</th>)}
            {actions && <th scope="col"><span className="visually-hidden">Actions</span></th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={String(r.id ?? r.key ?? i)}>
              {cols.map((c) => <td key={c} className={isNumberKey(rows, c) ? "text-end" : undefined} style={{ fontVariantNumeric: "tabular-nums" }}>{cell(c, r[c])}</td>)}
              {actions && <td className="text-end text-nowrap">{actions(r)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Shows any report object: its numbers, then its tables, then its sections. */
export default function AutoView({ data, skip, depth = 0 }: { data: Row; skip?: string[]; depth?: number }) {
  const p = parts(data, skip);
  const notes = p.stats.filter(([, v]) => typeof v === "string" && v.length > 40);
  if (depth === 0 && !p.stats.length && !p.tables.length && !p.lists.length && !p.groups.length) return <p className="text-secondary mb-0">Nothing in this period.</p>;
  return (
    <div className="d-flex flex-column gap-3">
      <Stats items={p.stats.filter((s) => !notes.includes(s))} />
      {notes.map(([k, v]) => <div key={k}><div className="fw-semibold mb-1">{label(k)}</div><div className="text-secondary" style={{ fontSize: "0.85rem", overflowWrap: "anywhere" }}>{cell(k, v)}</div></div>)}
      {p.lists.map(([k, v]) => (
        <div key={k}><div className="fw-semibold mb-1">{label(k)}</div><div className="text-secondary" style={{ fontSize: "0.85rem" }}>{v.map((x) => cell(k, x)).join(", ")}</div></div>
      ))}
      {p.tables.map(([k, v]) => (
        <section key={k}><h3 className="fw-semibold mb-2" style={{ fontSize: "0.95rem" }}>{k === "data" ? "Details" : label(k)}</h3><DataTable rows={v} /></section>
      ))}
      {depth < 3 && p.groups.map(([k, v]) => (
        <section key={k} className="border rounded-3 p-3"><h3 className="fw-semibold mb-2" style={{ fontSize: "0.95rem" }}>{label(k)}</h3><AutoView data={v} depth={depth + 1} /></section>
      ))}
    </div>
  );
}
