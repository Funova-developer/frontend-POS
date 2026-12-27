"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FaCheck, FaPlus } from "react-icons/fa";
import { menuApi, type OutletMenuItem } from "../../lib/api/menuApi";
import { posCoreApi } from "../../lib/api/posCoreApi";
import { PosCustomer, PosOrder, PosShift, PosTable, formatPaise } from "../../lib/api/posTypes";
import { ApiError } from "../../lib/apiClient";
import {
  DEFAULT_IN_BAR, DEFAULT_SHORTCUTS, SHORTCUT_LABEL, keyName, rebind, splitCheck, type CartModifier, type DiscountInput, type ShortcutId, type SplitMethod, type SplitPart,
} from "../../lib/counterModel";
import { formatRupees, paiseToInput, rupeesToPaise } from "../../lib/money";
import ApprovalPanel, { type ApprovalGate } from "../pos/tools/ApprovalPanel";
import { METHOD_COLOR, Sheet } from "./CounterBits";

/** Size and add-on choices for one dish. */
export function PickerSheet({ item, onAdd, onClose }: { item: OutletMenuItem; onAdd: (o: { variantId: string | null; variantName: string | null; basePaise: number; modifiers: CartModifier[]; note: string; qty: number }) => void; onClose: () => void }) {
  const def = item.variants.find((v) => v.is_default) ?? item.variants[0] ?? null;
  const [variant, setVariant] = useState<string | null>(def?.id ?? null);
  const [picked, setPicked] = useState<Record<string, string[]>>(() => {
    const init: Record<string, string[]> = {};
    for (const g of item.modifier_groups) init[g.group_id] = g.modifiers.filter((m) => m.is_default && m.available).map((m) => m.id);
    return init;
  });
  const [note, setNote] = useState("");
  const [qty, setQty] = useState(1);
  const v = item.variants.find((x) => x.id === variant) ?? null;
  const base = v ? v.price_paise : item.price_paise;
  const mods: CartModifier[] = item.modifier_groups.flatMap((g) => g.modifiers.filter((m) => picked[g.group_id]?.includes(m.id)).map((m) => ({ id: m.id, name: m.name, price_paise: m.price_paise })));
  const short = item.modifier_groups.find((g) => (picked[g.group_id]?.length ?? 0) < g.min_select);
  const unit = base + mods.reduce((n, m) => n + m.price_paise, 0);
  const toggle = (gid: string, mid: string, max: number | null) => setPicked((p) => {
    const cur = p[gid] ?? [];
    if (cur.includes(mid)) return { ...p, [gid]: cur.filter((x) => x !== mid) };
    if (max === 1) return { ...p, [gid]: [mid] };
    if (max && cur.length >= max) return p;
    return { ...p, [gid]: [...cur, mid] };
  });
  const add = () => { if (!short) onAdd({ variantId: v?.id ?? null, variantName: v?.name ?? null, basePaise: base, modifiers: mods, note: note.trim(), qty }); };
  return (
    <Sheet title={item.name} onClose={onClose} size="narrow"
      footer={<><div className="cp-step"><button onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Less">−</button><span>{qty}</span><button onClick={() => setQty(qty + 1)} aria-label="More">+</button></div>
        <button className="cp-btn pri" disabled={!!short} onClick={add}>{short ? `Choose ${short.name}` : `Add  ${formatRupees(unit * qty)}`}</button></>}>
      {item.variants.length > 0 && (
        <div className="d-flex flex-column gap-2"><b>Size</b>
          {item.variants.map((x) => <button key={x.id} className={`cp-opt ${variant === x.id ? "on" : ""}`} onClick={() => setVariant(x.id)}><span>{x.name}</span><span>{formatRupees(x.price_paise)}</span></button>)}
        </div>
      )}
      {item.modifier_groups.map((g) => (
        <div key={g.group_id} className="d-flex flex-column gap-2"><b>{g.name} <span style={{ fontWeight: 600, fontSize: ".75rem", opacity: .7 }}>{g.min_select > 0 ? `choose at least ${g.min_select}` : "optional"}{g.max_select ? `, up to ${g.max_select}` : ""}</span></b>
          {g.modifiers.filter((m) => m.available).map((m) => <button key={m.id} className={`cp-opt ${picked[g.group_id]?.includes(m.id) ? "on" : ""}`} onClick={() => toggle(g.group_id, m.id, g.max_select)}><span>{m.name}</span><span>{m.price_paise ? `+${formatRupees(m.price_paise)}` : "Free"}</span></button>)}
        </div>
      ))}
      <input className="cp-input" placeholder="Note for the kitchen (optional)" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />
    </Sheet>
  );
}

/** Table and number of guests (dine-in). */
export function TableSheet({ tables, current, guests, onPick, onClose }: { tables: PosTable[] | null; current: PosTable | null; guests: number; onPick: (t: PosTable | null, guests: number) => void; onClose: () => void }) {
  const [g, setG] = useState(guests);
  return (
    <Sheet title="Choose a table" onClose={onClose} size="wide" footer={<><button className="cp-btn" onClick={() => onPick(null, g)}>No table</button></>}>
      <div className="d-flex align-items-center gap-3"><b>Guests</b>
        <div className="cp-step"><button onClick={() => setG(Math.max(1, g - 1))} aria-label="Fewer guests">−</button><span>{g}</span><button onClick={() => setG(g + 1)} aria-label="More guests">+</button></div></div>
      {tables === null ? <div>Loading tables...</div> : tables.length === 0 ? <div>No tables are set up. Make them on the Tables page.</div> : (
        <div className="cp-tables">
          {tables.map((t) => (
            <button key={t.id} className={`cp-table ${t.status} ${current?.id === t.id ? "on" : ""}`} disabled={t.status === "blocked"} onClick={() => onPick(t, g)}>
              {t.name}<small>{t.status === "free" ? `${t.seats ?? t.capacity ?? ""} seats` : t.status === "occupied" ? `Running${t.total_paise ? " " + formatRupees(t.total_paise) : ""}` : t.status}</small>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

/** Find or add the customer. */
export function CustomerSheet({ current, required, onPick, onClose }: { current: PosCustomer | null; required: boolean; onPick: (c: PosCustomer | null) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<PosCustomer[]>([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) return;
    let live = true;
    const t = setTimeout(() => { void posCoreApi.searchCustomers(q.trim()).then((r) => { if (live) setList(r.slice(0, 8)); }).catch(() => { if (live) setList([]); }); }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  const shown = q.trim().length < 2 ? [] : list;
  const create = async () => {
    if (!name.trim()) { setErr("Type the customer's name."); return; }
    if (phone.trim() && !/^\d{10}$/.test(phone.trim())) { setErr("A mobile number has 10 digits."); return; }
    setBusy(true); setErr(null);
    try { onPick(await posCoreApi.createCustomer({ name: name.trim(), ...(phone.trim() ? { phone: phone.trim() } : {}) })); }
    catch (e) { setErr(e instanceof ApiError ? e.message : "Could not add the customer."); setBusy(false); }
  };
  return (
    <Sheet title="Customer" onClose={onClose} size="narrow" footer={<>{current && <button className="cp-btn red" onClick={() => onPick(null)}>Remove customer</button>}{!required && <button className="cp-btn" onClick={onClose}>Skip</button>}</>}>
      {required && !current && <div style={{ fontWeight: 700, color: "var(--split)" }}>This bill needs a customer.</div>}
      {current && <div className="cp-opt on"><span>{current.name}</span><span>{current.phone ?? ""}</span></div>}
      {!adding ? (
        <>
          <input className="cp-input" autoFocus placeholder="Search by name or mobile number" value={q} onChange={(e) => setQ(e.target.value)} />
          {shown.map((c) => <button key={c.id} className="cp-opt" onClick={() => onPick(c)}><span>{c.name}</span><span>{c.phone ?? ""}</span></button>)}
          {q.trim().length >= 2 && shown.length === 0 && <div style={{ opacity: .7 }}>No customer found.</div>}
          <button className="cp-btn" onClick={() => { setAdding(true); setName(/\d/.test(q) ? "" : q); setPhone(/^\d+$/.test(q) ? q : ""); }}><FaPlus size={11} /> New customer</button>
        </>
      ) : (
        <>
          <input className="cp-input" autoFocus placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="cp-input" inputMode="numeric" placeholder="Mobile number (optional)" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} onKeyDown={(e) => { if (e.key === "Enter") void create(); }} />
          {err && <div style={{ color: "var(--bad)", fontWeight: 700 }}>{err}</div>}
          <div className="d-flex gap-2"><button className="cp-btn pri" disabled={busy} onClick={() => void create()}>Save customer</button><button className="cp-btn" onClick={() => setAdding(false)}>Back</button></div>
        </>
      )}
    </Sheet>
  );
}

/** Discount: a few quick percentages, a percentage of your own, an amount, or free. A bigger discount than allowed asks a manager at payment. */
export function DiscountSheet({ current, subtotal, onSet, onClose }: { current: DiscountInput; subtotal: number; onSet: (d: DiscountInput) => void; onClose: () => void }) {
  const [custom, setCustom] = useState(current.kind === "percent" ? String(current.percent) : "");
  const [flat, setFlat] = useState(current.kind === "amount" ? paiseToInput(current.amount_paise) : "");
  const [reason, setReason] = useState(current.reason ?? "");
  const r = reason.trim() || "Counter discount";
  const apply = (d: DiscountInput) => onSet({ ...d, reason: r });
  const flatPaise = rupeesToPaise(flat);
  return (
    <Sheet title="Discount" onClose={onClose} size="narrow" footer={<>{current.kind !== "none" && <button className="cp-btn red" onClick={() => onSet({ kind: "none" })}>Remove discount</button>}<button className="cp-btn" onClick={onClose}>Close</button></>}>
      <div className="d-flex flex-wrap gap-2">{[5, 10, 15, 20].map((p) => <button key={p} className={`cp-btn ${current.kind === "percent" && current.percent === p ? "pri" : ""}`} onClick={() => apply({ kind: "percent", percent: p })}>{p}%</button>)}</div>
      <div className="d-flex gap-2"><input className="cp-input" inputMode="decimal" placeholder="Other %" value={custom} onChange={(e) => setCustom(e.target.value)} />
        <button className="cp-btn" disabled={!(Number(custom) > 0 && Number(custom) <= 100)} onClick={() => apply({ kind: "percent", percent: Number(custom) })}>Apply</button></div>
      <div className="d-flex gap-2"><input className="cp-input" inputMode="decimal" placeholder="Or an amount in ₹" value={flat} onChange={(e) => setFlat(e.target.value)} />
        <button className="cp-btn" disabled={flatPaise === null || flatPaise <= 0 || flatPaise > subtotal} onClick={() => apply({ kind: "amount", amount_paise: flatPaise ?? 0 })}>Apply</button></div>
      <input className="cp-input" placeholder="Reason (the manager reads it)" value={reason} onChange={(e) => setReason(e.target.value)} />
      <button className="cp-btn" onClick={() => apply({ kind: "free" })}>Give the whole bill free (complimentary)</button>
      <div style={{ fontSize: ".78rem", opacity: .7 }}>A discount bigger than you are allowed needs a manager&apos;s yes. You will be asked when you pay.</div>
    </Sheet>
  );
}

/** Split the bill over cash, UPI and card. Type the amount, then press C, U or D (or click). */
export function SplitSheet({ due, onSettle, onClose }: { due: number; onSettle: (parts: SplitPart[]) => void; onClose: () => void }) {
  const [parts, setParts] = useState<SplitPart[]>([]);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const chk = splitCheck(due, parts);
  const typed = rupeesToPaise(text);
  const add = (m: SplitMethod) => {
    const amt = typed && typed > 0 ? typed : chk.left;
    if (amt <= 0) return;
    setParts((p) => [...p, { method: m, amount_paise: amt }]); setText("");
    input.current?.focus();
  };
  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (e.altKey || e.ctrlKey) return;
    if (k === "c" || k === "u" || k === "d") { e.preventDefault(); add(k === "c" ? "cash" : k === "u" ? "upi" : "card"); }
    if (e.key === "Enter" && chk.ok) { e.preventDefault(); onSettle(parts); }
  };
  return (
    <Sheet title={`Split ${formatRupees(due)}`} onClose={onClose} size="narrow" footer={<><button className="cp-btn" onClick={onClose}>Back</button><button className="cp-btn pri" disabled={!chk.ok} onClick={() => onSettle(parts)}>Settle</button></>}>
      <div style={{ fontWeight: 800, fontSize: "1.3rem", color: chk.left ? "var(--bad)" : "var(--ok)" }}>{chk.left ? `${formatRupees(chk.left)} left` : chk.change ? `Give back ${formatRupees(chk.change)}` : "Fully covered"}</div>
      <input ref={input} className="cp-input" autoFocus inputMode="decimal" placeholder={chk.left ? `Amount (empty = ${formatRupees(chk.left)})` : "Amount"} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} />
      <div className="d-flex gap-2">
        {([["cash", "Cash", "C"], ["upi", "UPI", "U"], ["card", "Card", "D"]] as const).map(([m, l, k]) => <button key={m} className="cp-btn" style={{ flex: 1, borderColor: METHOD_COLOR[m], color: METHOD_COLOR[m] }} onClick={() => add(m)}>{l} <span className="cp-kbd">{k}</span></button>)}
      </div>
      {parts.map((p, i) => <div key={i} className="cp-opt"><span style={{ color: METHOD_COLOR[p.method], textTransform: "capitalize" }}>{p.method}</span><span>{formatRupees(p.amount_paise)} <button className="cp-x" onClick={() => setParts(parts.filter((_, k) => k !== i))} aria-label="Remove">×</button></span></div>)}
      {chk.problem && <div style={{ color: "var(--bad)", fontWeight: 700 }}>{chk.problem}</div>}
    </Sheet>
  );
}

/** A manager must say yes (a discount bigger than the cashier may give). */
export function ApprovalSheet({ gate, onApproved, onClose }: { gate: ApprovalGate; onApproved: (id: string) => void; onClose: () => void }) {
  return <Sheet title="Manager approval" onClose={onClose} size="narrow"><ApprovalPanel gate={gate} onApproved={onApproved} onBack={onClose} /></Sheet>;
}

/** Bills put on hold. */
export function HeldSheet({ orders, onResume, onDrop, onClose }: { orders: PosOrder[] | null; onResume: (o: PosOrder) => void; onDrop: (o: PosOrder) => void; onClose: () => void }) {
  return (
    <Sheet title="Held bills" onClose={onClose}>
      {orders === null ? <div>Loading...</div> : orders.length === 0 ? <div style={{ opacity: .7 }}>No bill is on hold.</div> : orders.map((o) => (
        <div key={o.id} className="cp-opt" style={{ cursor: "default" }}>
          <span><b>#{o.order_no ?? o.id.slice(0, 6)}</b> <span style={{ opacity: .7, fontWeight: 600 }}>{o.table_name ? `${o.table_name} · ` : ""}{o.item_count ?? o.items?.length ?? 0} items · {formatPaise(o.total_paise)}</span></span>
          <span className="d-flex gap-2"><button className="cp-btn red" onClick={() => onDrop(o)}>Drop</button><button className="cp-btn pri" onClick={() => onResume(o)}>Open</button></span>
        </div>
      ))}
    </Sheet>
  );
}

/** What this counter did in this shift. */
export function ShiftSheet({ shift, onMove, onCloseShift, onReprint, onClose }: { shift: PosShift; onMove: () => void; onCloseShift: () => void; onReprint: () => void; onClose: () => void }) {
  const [s, setS] = useState<PosShift>(shift);
  useEffect(() => { let live = true; void posCoreApi.getShiftById(shift.id).then((x) => { if (live) setS(x); }).catch(() => undefined); return () => { live = false; }; }, [shift.id]);
  const m = (k: string) => s.by_method?.find((b) => b.method === k)?.taken_paise ?? 0;
  const orders = s.order_count ?? 0;
  return (
    <Sheet title="This shift" onClose={onClose} size="narrow" footer={<><button className="cp-btn" onClick={onMove}>Cash in / out</button><button className="cp-btn red" onClick={onCloseShift}>Close shift</button></>}>
      <div className="cp-snap">
        <div className="wide"><b>{formatRupees(s.sales_total_paise ?? 0)}</b><span>Sales in this shift · {orders} {orders === 1 ? "bill" : "bills"}{orders ? ` · average ${formatRupees(Math.round((s.sales_total_paise ?? 0) / orders))}` : ""}</span></div>
        <div><b>{formatRupees(m("cash"))}</b><span>Cash</span></div><div><b>{formatRupees(m("upi"))}</b><span>UPI</span></div><div><b>{formatRupees(m("card"))}</b><span>Card</span></div>
      </div>
      {s.blind ? <div style={{ opacity: .75 }}>The cash expected in the drawer is hidden here. You count the drawer when you close the shift.</div> : (
        <div className="cp-sums" style={{ padding: 0, border: 0 }}>
          <div><span>Opening cash</span><span>{formatRupees(s.opening_cash_paise)}</span></div>
          <div><span>Cash sales</span><span>{formatRupees(m("cash"))}</span></div>
          {!!s.paid_in_paise && <div><span>Cash put in</span><span>{formatRupees(s.paid_in_paise)}</span></div>}
          {!!(s.paid_out_paise || s.expenses_paise || s.drops_paise) && <div><span>Taken out (paid out, expenses, safe)</span><span>−{formatRupees((s.paid_out_paise ?? 0) + (s.expenses_paise ?? 0) + (s.drops_paise ?? 0))}</span></div>}
          <div style={{ color: "var(--text-primary)", fontWeight: 800 }}><span>Cash that should be in the drawer</span><span>{formatRupees(s.expected_cash_paise)}</span></div>
        </div>
      )}
      <button className="cp-btn" onClick={onReprint}>Reprint the last bill</button>
    </Sheet>
  );
}

/** Success: what was paid, what to hand back. */
export function PaidSheet({ order, method, change, onPrint, onNew }: { order: PosOrder; method: string; change: number; onPrint: () => void; onNew: () => void }) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); onNew(); } else if (e.key.toLowerCase() === "p" && e.ctrlKey) { e.preventDefault(); onPrint(); } };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, [onNew, onPrint]);
  return (
    <Sheet title="Paid" onClose={onNew} size="narrow" footer={<><button className="cp-btn" onClick={onPrint}>Print bill <span className="cp-kbd">Ctrl+P</span></button><button className="cp-btn pri" onClick={onNew}>New bill <span className="cp-kbd" style={{ background: "rgba(255,255,255,.2)", color: "#fff", border: 0 }}>Enter</span></button></>}>
      <div className="cp-ok"><span className="cp-tick"><FaCheck /></span>
        <div style={{ fontSize: "1.7rem", fontWeight: 900, marginTop: 8 }}>{formatPaise(order.total_paise)}</div>
        <div style={{ opacity: .7, fontWeight: 700, textTransform: "capitalize" }}>{method}{order.bill_no ? ` · Bill ${order.bill_no}` : ""}</div></div>
      {change > 0 && <div className="cp-give">Give back<b>{formatPaise(change)}</b></div>}
    </Sheet>
  );
}

/** Which keys do what. Click Change, then press the key. */
export function ShortcutSheet({ keys, bar, onKeys, onBar, onClose }: { keys: Record<ShortcutId, string>; bar: ShortcutId[]; onKeys: (k: Record<ShortcutId, string>) => void; onBar: (b: ShortcutId[]) => void; onClose: () => void }) {
  const [capturing, setCapturing] = useState<ShortcutId | null>(null);
  useEffect(() => {
    if (!capturing) return;
    const on = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation();
      if (e.key === "Escape") { setCapturing(null); return; }
      const k = keyName(e);
      if (k) { onKeys(rebind(keys, capturing, k)); setCapturing(null); }
    };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, [capturing, keys, onKeys]);
  const ids = useMemo(() => Object.keys(SHORTCUT_LABEL) as ShortcutId[], []);
  return (
    <Sheet title="Keyboard shortcuts" onClose={onClose} footer={<><button className="cp-btn" onClick={() => { onKeys({ ...DEFAULT_SHORTCUTS }); onBar([...DEFAULT_IN_BAR]); }}>Reset to default</button><button className="cp-btn pri" onClick={onClose}>Done</button></>}>
      {ids.map((id) => (
        <div key={id} className="cp-keyrow">
          <span>{SHORTCUT_LABEL[id]}</span>
          <span className="cp-kbd" style={{ minWidth: 70, textAlign: "center" }}>{capturing === id ? "Press a key..." : keys[id] || "None"}</span>
          <button className="cp-btn" style={{ padding: "5px 12px" }} onClick={() => setCapturing(id)}>Change</button>
          <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: ".78rem", fontWeight: 700 }}><input type="checkbox" checked={bar.includes(id)} onChange={(e) => onBar(e.target.checked ? [...bar, id] : bar.filter((x) => x !== id))} />In bar</label>
        </div>
      ))}
    </Sheet>
  );
}

export interface CounterPrefs { photos: boolean; askCustomer: boolean; upi: boolean; card: boolean; split: boolean }
export const DEFAULT_PREFS: CounterPrefs = { photos: true, askCustomer: false, upi: true, card: true, split: true };

/** Switches for this counter. Saved on this computer. */
export function PrefsSheet({ prefs, onChange, onClose }: { prefs: CounterPrefs; onChange: (p: CounterPrefs) => void; onClose: () => void }) {
  const row = (k: keyof CounterPrefs, label: string, hint: string) => (
    <label key={k} className="cp-keyrow" style={{ cursor: "pointer" }}><span>{label}<small style={{ display: "block", fontWeight: 500, opacity: .7 }}>{hint}</small></span>
      <input type="checkbox" checked={prefs[k]} onChange={(e) => onChange({ ...prefs, [k]: e.target.checked })} style={{ width: 20, height: 20 }} /></label>
  );
  return (
    <Sheet title="Counter settings" onClose={onClose} footer={<button className="cp-btn pri" onClick={onClose}>Done</button>}>
      <div style={{ fontSize: ".8rem", opacity: .7 }}>These switches are saved on this computer.</div>
      {row("photos", "Show dish photos", "Off shows a plain list of tiles, faster on a small screen.")}
      {row("upi", "Accept UPI", "Shows the UPI button.")}
      {row("card", "Accept card", "Shows the Card button.")}
      {row("split", "Allow split payment", "Shows the Split button.")}
      {row("askCustomer", "Ask for the customer before paying", "Opens the customer box on Pay when no customer is chosen.")}
    </Sheet>
  );
}

export { menuApi };
