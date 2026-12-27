"use client";

import { useEffect, useState } from "react";
import type { StockApi, StockItem, Unit, Level } from "../../lib/api/stockApi";
import { ApiError } from "../../lib/apiClient";
import { formatRupees } from "../../lib/money";
import { levelText, levelTone, shortText, stockErrorText, UNIT_SHORT, unitsFor } from "../../lib/stockText";
import Select from "../ui/Select";
import StatusChip from "../ui/StatusChip";

/** A short readable message for any failed call. */
export const errText = (e: unknown): string => {
  if (!(e instanceof ApiError)) return "Could not do that. Check the internet and try again.";
  if (e.code === "STOCK_SHORT") return shortText(e.details);
  return stockErrorText(e.code, e.message || "Could not do that.");
};

export const LevelChip = ({ level }: { level: Level }) => <StatusChip tone={levelTone(level)}>{levelText[level]}</StatusChip>;
export const Money = ({ paise, strong }: { paise: number; strong?: boolean }) => <span className={strong ? "fw-bold" : undefined} style={{ fontVariantNumeric: "tabular-nums" }}>{formatRupees(paise)}</span>;

/** All active stock items, loaded once, for the pickers. */
export function useAllItems(api: StockApi, refreshKey = 0) {
  const [items, setItems] = useState<StockItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const out: StockItem[] = []; let page = 1;
        for (;;) {
          const r = await api.items({ page, limit: 100 });
          out.push(...r.data);
          if (page >= r.meta.pages) break;
          page += 1;
        }
        if (live) { setItems(out); setError(null); }
      } catch (e) { if (live) setError(errText(e)); }
    })();
    return () => { live = false; };
  }, [api, refreshKey]);
  return { items, error };
}

export const itemOptions = (items: StockItem[]) => items.map((i) => ({ value: i.id, label: i.name, description: `${i.quantity_text} on the shelf${i.group_name ? ` · ${i.group_name}` : ""}` }));

/** A number box with the unit next to it. The units offered are only those that fit the item. */
export function QtyInput({ id, value, onChange, unit, onUnit, base, invalid, placeholder = "0", disabled }: {
  id?: string; value: string; onChange: (v: string) => void; unit: Unit; onUnit: (u: Unit) => void; base: "g" | "ml" | "pcs"; invalid?: boolean; placeholder?: string; disabled?: boolean;
}) {
  const units = unitsFor(base);
  return (
    <div className="d-flex gap-2">
      <input id={id} className="fv-input" inputMode="decimal" autoComplete="off" placeholder={placeholder} value={value} aria-invalid={invalid ? "true" : undefined} disabled={disabled} onChange={(e) => onChange(e.target.value)} style={{ minWidth: 0 }} />
      {units.length > 1
        ? <div style={{ width: 96, flex: "none" }}><Select value={unit} onValueChange={(v) => onUnit(v as Unit)} options={units.map((u) => ({ value: u, label: UNIT_SHORT[u] }))} aria-label="Unit" disabled={disabled} /></div>
        : <span className="d-inline-flex align-items-center text-secondary px-2" style={{ flex: "none" }}>{UNIT_SHORT[unit]}</span>}
    </div>
  );
}
