"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FaBars, FaCashRegister, FaCog, FaSearch, FaUser, FaUtensils } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { PAGE_PATH } from "../../data/navData";
import { diningApi } from "../../lib/api/diningApi";
import { menuApi, type Category, type OutletMenuItem } from "../../lib/api/menuApi";
import { OrderItemInput, posCoreApi } from "../../lib/api/posCoreApi";
import { PosCustomer, PosOrder, PosRegister, PosShift, PosTable, formatPaise, newUuid } from "../../lib/api/posTypes";
import { ApiError } from "../../lib/apiClient";
import { outletStorage } from "../../lib/coreApiClient";
import {
  BillSettings, CartLine, DEFAULT_BILL_SETTINGS, DEFAULT_IN_BAR, DEFAULT_SHORTCUTS, DiscountInput, SHORTCUT_LABEL, ShortcutId, SplitPart, addLine, billFor, cartQty, cashCheck,
  findByTerm, keyName, parseQuick, readShortcuts,
} from "../../lib/counterModel";
import { formatRupees, rupeesToPaise } from "../../lib/money";
import { useOutletChoice } from "../../lib/useOutletChoice";
import ItemPicture from "../ui/ItemPicture";
import type { ApprovalGate } from "../pos/tools/ApprovalPanel";
import PosShiftDialog from "../pos/PosShiftDialog";
import { catColor, DietDot, METHOD_COLOR } from "./CounterBits";
import {
  ApprovalSheet, CustomerSheet, DEFAULT_PREFS, DiscountSheet, HeldSheet, PaidSheet, PickerSheet, PrefsSheet, ShiftSheet, ShortcutSheet, SplitSheet, TableSheet, type CounterPrefs,
} from "./CounterSheets";

type OrderType = "dine_in" | "takeaway" | "delivery";
type Method = "cash" | "upi" | "card" | "split";
type Overlay = null | "table" | "customer" | "discount" | "split" | "held" | "shift" | "keys" | "prefs" | "menu" | { picker: OutletMenuItem } | { approval: { gate: ApprovalGate; parts?: SplitPart[] } };
const TYPE_LABEL: Record<OrderType, string> = { dine_in: "Dine-in", takeaway: "Takeaway", delivery: "Delivery" };
const METHOD_LABEL: Record<Method, string> = { cash: "Cash", upi: "UPI", card: "Card", split: "Split" };
const METHOD_KEY: Record<Method, ShortcutId> = { cash: "cash", upi: "upi", card: "card", split: "split" };

const store = {
  read<T>(key: string, fallback: T): T { try { const v = window.localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; } },
  write(key: string, v: unknown) { try { window.localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage can be blocked */ } },
};
const errText = (e: unknown, fallback: string) => (e instanceof ApiError || e instanceof Error ? e.message : fallback);

/** The counter: take an order, send it to the kitchen, take the money. One screen, keyboard first. */
export default function CounterPos() {
  const router = useRouter();
  const toast = useToast();
  const { can, logout, user } = useAuth();
  const { outletId, loading: outletLoading, error: outletError } = useOutletChoice(["order.create", "payment.take"]);

  // ---- data
  const [menu, setMenu] = useState<OutletMenuItem[] | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [menuRev, setMenuRev] = useState<string | number | undefined>(undefined);
  const [settings, setSettings] = useState<BillSettings>(DEFAULT_BILL_SETTINGS);
  const [registers, setRegisters] = useState<PosRegister[]>([]);
  const [shift, setShift] = useState<PosShift | null>(null);
  const [tables, setTables] = useState<PosTable[] | null>(null);
  const [heldCount, setHeldCount] = useState(0);
  const [held, setHeld] = useState<PosOrder[] | null>(null);
  const [online, setOnline] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // ---- the bill on the screen
  const [orderType, setOrderType] = useState<OrderType>("takeaway");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [order, setOrder] = useState<PosOrder | null>(null);
  const [draftId, setDraftId] = useState(() => newUuid());
  const [table, setTable] = useState<PosTable | null>(null);
  const [guests, setGuests] = useState(2);
  const [customer, setCustomer] = useState<PosCustomer | null>(null);
  const [discount, setDiscount] = useState<DiscountInput>({ kind: "none" });
  const [svc, setSvc] = useState(true);
  const [method, setMethod] = useState<Method>("cash");
  const [cashText, setCashText] = useState("");
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState<{ order: PosOrder; method: string; change: number } | null>(null);
  const [lastPaidId, setLastPaidId] = useState<string | null>(null);

  // ---- the menu panel
  const [catId, setCatId] = useState("");
  const [diet, setDiet] = useState("");
  const [query, setQuery] = useState("");
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [shiftDialog, setShiftDialog] = useState<"open" | "movement" | "close" | null>(null);

  // ---- this counter's own choices (saved on this computer)
  const [keys, setKeys] = useState<Record<ShortcutId, string>>(() => (typeof window === "undefined" ? DEFAULT_SHORTCUTS : readShortcuts(store.read("funova_counter_keys", null))));
  const [bar, setBar] = useState<ShortcutId[]>(() => (typeof window === "undefined" ? DEFAULT_IN_BAR : store.read("funova_counter_bar", DEFAULT_IN_BAR)));
  const [prefs, setPrefs] = useState<CounterPrefs>(() => (typeof window === "undefined" ? DEFAULT_PREFS : { ...DEFAULT_PREFS, ...store.read<Partial<CounterPrefs>>("funova_counter_prefs", {}) }));
  const searchRef = useRef<HTMLInputElement>(null);
  const cashRef = useRef<HTMLInputElement>(null);

  const canSell = !!outletId && can("order.create", outletId);
  const canTake = !!outletId && can("payment.take", outletId);
  const canTables = !!outletId && can("table.operate", outletId);

  // ---- loading
  const loadMenu = useCallback(async () => {
    if (!outletId) return;
    const m = await menuApi.outletMenu(outletId);
    setMenu(m.items.filter((i) => i.is_active && i.listed && !i.combo));
    setCats(m.categories ?? []);
    setMenuRev(m.revision);
  }, [outletId]);

  const loadShift = useCallback(async (regs: PosRegister[]) => {
    for (const r of regs) {
      try { const s = await posCoreApi.getCurrentShift(r.id); if (s) { setShift(s); return; } } catch { /* try the next register */ }
    }
    setShift(null);
  }, []);

  const loadHeld = useCallback(async () => {
    try { const list = await posCoreApi.listRunningOrders(); setHeld(list); setHeldCount(list.length); } catch { setHeld([]); }
  }, []);

  useEffect(() => {
    if (!outletId) return;
    outletStorage.setOutletId(outletId);
    let live = true;
    const t = setTimeout(() => {
      void (async () => {
        const [m, st, rg, mp] = await Promise.allSettled([loadMenu(), diningApi.getSettings(outletId), posCoreApi.listRegisters(), canTables ? posCoreApi.getDiningMap() : Promise.resolve(null)]);
        if (!live) return;
        if (m.status === "rejected") setLoadError(errText(m.reason, "Could not load the menu."));
        if (st.status === "fulfilled") setSettings({ tax_display: st.value.settings.tax_display, tax_mode: st.value.settings.tax_mode, service_charge_enabled: st.value.settings.service_charge_enabled, service_charge_bp: st.value.settings.service_charge_bp, rounding_mode: st.value.settings.rounding_mode });
        if (rg.status === "fulfilled") { setRegisters(rg.value); await loadShift(rg.value); }
        if (mp.status === "fulfilled" && mp.value) setTables(mp.value.tables);
        void loadHeld();
      })();
    }, 0);
    return () => { live = false; clearTimeout(t); };
  }, [outletId, canTables, loadMenu, loadShift, loadHeld]);

  // The menu changes in the back office: pick it up within a minute.
  useEffect(() => {
    if (!outletId) return;
    const id = setInterval(() => { void posCoreApi.getMenuRevision().then((r) => { if (r.revision !== menuRev) void loadMenu(); }).catch(() => undefined); }, 60_000);
    return () => clearInterval(id);
  }, [outletId, menuRev, loadMenu]);

  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    window.addEventListener("online", on); window.addEventListener("offline", on);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", on); };
  }, []);

  // ---- the figures
  const bill = useMemo(() => billFor(cart, settings, discount, svc), [cart, settings, discount, svc]);
  const due = bill?.payable_paise ?? 0;
  const typedCash = cashText.trim() === "" ? null : rupeesToPaise(cashText);
  const cash = cashCheck(due, typedCash);
  const fresh = cart.filter((l) => !l.serverId && !l.locked);
  const lockedAny = cart.some((l) => l.locked);

  const shown = useMemo(() => {
    const top = new Set(cats.filter((c) => c.parent_id === catId).map((c) => c.id));
    return (menu ?? []).filter((i) => (!catId || i.category_id === catId || (i.category_id && top.has(i.category_id))) && (!diet || i.diet === diet) && (!query.trim() || [i.name, i.name_local, i.short_code, i.sku].some((t) => t?.toLowerCase().includes(parseQuick(query).term.toLowerCase()))));
  }, [menu, cats, catId, diet, query]);
  const topCats = useMemo(() => cats.filter((c) => !c.parent_id).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)), [cats]);
  const inCart = useMemo(() => { const m = new Map<string, number>(); for (const l of cart) m.set(l.itemId, (m.get(l.itemId) ?? 0) + l.qty); return m; }, [cart]);
  const menuById = useMemo(() => new Map((menu ?? []).map((i) => [i.id, i])), [menu]);

  // ---- the cart
  const lineOf = useCallback((item: OutletMenuItem, o: { variantId: string | null; variantName: string | null; basePaise: number; modifiers: { id: string; name: string; price_paise: number }[]; note: string; qty: number }): CartLine => ({
    key: newUuid(), itemId: item.id, name: item.name, diet: item.diet, variantId: o.variantId, variantName: o.variantName, unitPaise: o.basePaise + o.modifiers.reduce((n, m) => n + m.price_paise, 0),
    taxBp: item.tax_rate_bp, taxInclusive: item.tax_inclusive, modifiers: o.modifiers, qty: o.qty, note: o.note,
  }), []);

  const addItem = useCallback((item: OutletMenuItem, qty = 1) => {
    if (!canSell) { toast.error("You may not ring up sales at this outlet."); return; }
    if (!item.available_now) { toast.error(`${item.name} is not available right now${item.unavailable_reason ? `: ${item.unavailable_reason}` : ""}.`); return; }
    if (item.variants.length > 0 || item.modifier_groups.length > 0) { setOverlay({ picker: item }); return; }
    setCart((c) => addLine(c, lineOf(item, { variantId: null, variantName: null, basePaise: item.price_paise, modifiers: [], note: "", qty })));
  }, [canSell, lineOf, toast]);

  const linesFromOrder = useCallback((o: PosOrder): CartLine[] => o.items.filter((i) => i.status !== "cancelled").map((i) => {
    const m = menuById.get(i.item_id);
    return { key: i.id, itemId: i.item_id, name: i.name, diet: m?.diet ?? null, variantId: i.variant_id ?? null, variantName: i.variant_name ?? null, unitPaise: i.unit_price_paise, taxBp: m?.tax_rate_bp ?? 0,
      taxInclusive: m?.tax_inclusive ?? false, modifiers: (i.addons ?? []).map((a) => ({ id: a.id, name: a.name, price_paise: a.price_paise })), qty: i.quantity ?? i.qty ?? 1, note: i.note ?? "", serverId: i.id, locked: i.status !== "pending" };
  }), [menuById]);

  const reset = useCallback(() => {
    setCart([]); setOrder(null); setDraftId(newUuid()); setTable(null); setCustomer(null); setDiscount({ kind: "none" }); setCashText(""); setSvc(true); setPaid(null); setOverlay(null);
    searchRef.current?.focus();
  }, []);

  const openOrder = useCallback(async (summary: PosOrder) => {
    try {
      const o = await posCoreApi.getOrder(summary.id);
      setOrder(o); setCart(linesFromOrder(o)); setDraftId(o.id);
      setOrderType((o.order_type === "dine_in" || o.order_type === "delivery" ? o.order_type : "takeaway") as OrderType);
      setCustomer(o.customer_id ? { id: o.customer_id, name: o.customer_name ?? "Customer" } : null);
      setTable(o.table_id ? ({ id: o.table_id, name: o.table_name ?? "Table", status: "occupied" } as PosTable) : null);
      setOverlay(null);
    } catch (e) { toast.error(errText(e, "Could not open that bill.")); }
  }, [linesFromOrder, toast]);

  /** Makes sure the server has this bill with everything on the screen. Returns the order and the cart as the server now has it. */
  const syncOrder = useCallback(async (): Promise<PosOrder> => {
    const items: OrderItemInput[] = fresh.map((l) => ({ product_id: l.itemId, ...(l.variantId ? { variant_id: l.variantId } : {}), quantity: l.qty, ...(l.note ? { note: l.note } : {}), ...(l.modifiers.length ? { modifier_ids: l.modifiers.map((m) => m.id) } : {}) }));
    let o: PosOrder;
    if (!order) {
      o = await posCoreApi.createRunningOrder({ id: draftId, order_type: orderType, ...(table ? { table_ids: [table.id] } : {}), covers: orderType === "dine_in" ? guests : undefined, customer_id: customer?.id ?? null, items }, draftId);
    } else if (items.length) {
      o = await posCoreApi.addOrderItems(order.id, { expected_version: order.version, items });
    } else o = order;
    const known = new Set(cart.filter((l) => l.serverId).map((l) => l.serverId));
    const added = o.items.filter((i) => !known.has(i.id) && i.status !== "cancelled");
    if (added.length === fresh.length) {
      const idByKey = new Map(fresh.map((l, i) => [l.key, added[i].id]));
      setCart((c) => c.map((l) => (idByKey.has(l.key) ? { ...l, serverId: idByKey.get(l.key) } : l)));
    } else setCart(linesFromOrder(o));
    setOrder(o);
    return o;
  }, [fresh, order, draftId, orderType, table, guests, customer, cart, linesFromOrder]);

  const changeQty = useCallback(async (l: CartLine, delta: number) => {
    const qty = l.qty + delta;
    if (l.locked) return;
    if (!l.serverId || !order) { setCart((c) => (qty <= 0 ? c.filter((x) => x.key !== l.key) : c.map((x) => (x.key === l.key ? { ...x, qty } : x)))); return; }
    try {
      const o = qty <= 0 ? await posCoreApi.cancelOrderItem(order.id, l.serverId, "Removed at the counter") : await posCoreApi.updateOrderItem(order.id, l.serverId, { quantity: qty, expected_version: order.version });
      setOrder(o);
      setCart((c) => (qty <= 0 ? c.filter((x) => x.key !== l.key) : c.map((x) => (x.key === l.key ? { ...x, qty } : x))));
    } catch (e) { toast.error(errText(e, "Could not change the item.")); }
  }, [order, toast]);

  // ---- actions
  const hold = useCallback(async () => {
    if (!cart.length) return;
    setBusy(true);
    try { const o = await syncOrder(); toast.success(`Bill #${o.order_no ?? ""} is on hold.`); reset(); void loadHeld(); }
    catch (e) { toast.error(errText(e, "Could not hold the bill.")); } finally { setBusy(false); }
  }, [cart.length, syncOrder, toast, reset, loadHeld]);

  const sendKot = useCallback(async () => {
    if (!fresh.length) { toast.error(lockedAny ? "Everything is already with the kitchen." : "Add an item first."); return; }
    setBusy(true);
    try {
      const o = await syncOrder();
      const sent = await posCoreApi.sendToKitchen(o.id);
      setOrder(sent); setCart(linesFromOrder(sent));
      toast.success("Sent to the kitchen.");
    } catch (e) { toast.error(errText(e, "Could not send to the kitchen.")); } finally { setBusy(false); }
  }, [fresh.length, lockedAny, syncOrder, linesFromOrder, toast]);

  const billPayload = useCallback((approvalId?: string) => ({
    include_unsent: true, customer_id: customer?.id ?? null, service_charge: svc ? ("auto" as const) : ("off" as const),
    ...(discount.kind === "percent" ? { discount: { percent: discount.percent }, discount_reason: discount.reason } : {}),
    ...(discount.kind === "amount" ? { discount: { amount_paise: discount.amount_paise }, discount_reason: discount.reason } : {}),
    ...(discount.kind === "free" ? { complimentary: true, complimentary_reason: discount.reason ?? "Complimentary" } : {}),
    ...(approvalId ? { approval_id: approvalId } : {}),
  }), [customer, svc, discount]);

  const pay = useCallback(async (m: Method, parts?: SplitPart[], approvalId?: string) => {
    if (!cart.length || busy) return;
    if (!bill) { toast.error("The discount is more than the bill."); return; }
    if (!canTake) { toast.error("You may not take payments at this outlet."); return; }
    if (orderType === "delivery" && !customer) { setOverlay("customer"); toast.error("A delivery bill needs a customer."); return; }
    if (prefs.askCustomer && !customer && !approvalId) { setOverlay("customer"); return; }
    const usesCash = m === "cash" || (m === "split" && parts?.some((p) => p.method === "cash"));
    if (usesCash && !shift) { toast.error("Open the shift first to take cash."); setShiftDialog("open"); return; }
    if (m === "cash" && cash.short > 0) { toast.error(`${formatRupees(cash.short)} short. Type the full amount, or use Split.`); cashRef.current?.focus(); return; }
    const payments = m === "split" ? (parts ?? []).map((p) => ({ id: newUuid(), method: p.method, amount_paise: p.amount_paise }))
      : [{ id: newUuid(), method: m, amount_paise: m === "cash" ? cash.given : due }];
    setBusy(true);
    let oid: string | null = order?.id ?? null;
    try {
      const o = await syncOrder();
      oid = o.id;
      const res = await posCoreApi.settleOrder(o.id, { bill: billPayload(approvalId), payments, register_id: shift?.register_id ?? registers[0]?.id }, newUuid());
      if (res.order.status === "completed") {
        setPaid({ order: res.order, method: m, change: res.change_due_paise ?? 0 }); setLastPaidId(res.order.id); setOverlay(null);
        if (shift) void posCoreApi.getShiftById(shift.id).then(setShift).catch(() => undefined);
        void loadHeld();
      } else { setOrder(res.order); toast.error(`${formatPaise(res.order.due_paise ?? 0)} is still to pay.`); }
    } catch (e) {
      if (e instanceof ApiError && e.code === "APPROVAL_REQUIRED" && oid) {
        const det = (e.details ?? {}) as { approval_action?: string; requested_percent?: number };
        const action = det.approval_action ?? (discount.kind === "free" ? "bill.complimentary" : "order.discount.over_limit");
        setOverlay({ approval: { gate: { action, subjectId: oid, reason: discount.reason ?? "Discount", summary: "Discount", ...(action === "order.discount.over_limit" ? { payload: { percent: det.requested_percent ?? bill.discount_percent } } : {}) }, parts } });
      } else toast.error(errText(e, "Payment failed. Nothing was charged."));
    } finally { setBusy(false); }
  }, [cart.length, busy, bill, canTake, orderType, customer, prefs.askCustomer, shift, cash, due, syncOrder, billPayload, registers, order, discount.reason, discount.kind, loadHeld, toast]);

  const payClick = useCallback(() => { if (method === "split") setOverlay("split"); else void pay(method); }, [method, pay]);

  const printLast = useCallback(async () => {
    try {
      let id = lastPaidId;
      if (!id) { const l = await posCoreApi.listOrders({ limit: 1 }); id = l[0]?.id ?? null; }
      if (!id) { toast.error("There is no bill to print yet."); return; }
      await posCoreApi.reprintBill(id, newUuid()); toast.success("Sent to the printer.");
    } catch (e) { toast.error(errText(e, "Could not print the bill.")); }
  }, [lastPaidId, toast]);

  const chooseMethod = useCallback((m: Method) => {
    if ((m === "upi" && !prefs.upi) || (m === "card" && !prefs.card) || (m === "split" && !prefs.split)) return;
    setMethod(m); setCashText("");
    if (m === "cash") setTimeout(() => cashRef.current?.focus(), 0);
  }, [prefs]);

  const quickAdd = () => {
    const { qty, term } = parseQuick(query);
    const hit = findByTerm((menu ?? []).filter((i) => i.available_now), term);
    if (!hit) { toast.error(`Nothing found for "${term}".`); return; }
    addItem(hit, qty); setQuery("");
  };

  // ---- keyboard
  const actions = useMemo<Record<ShortcutId, () => void>>(() => ({
    search: () => searchRef.current?.focus(), table: () => { if (orderType !== "dine_in") setOrderType("dine_in"); setOverlay("table"); }, customer: () => setOverlay("customer"),
    hold: () => void hold(), kot: () => void sendKot(), discount: () => { if (cart.length) setOverlay("discount"); }, pay: payClick,
    cash: () => chooseMethod("cash"), upi: () => chooseMethod("upi"), card: () => chooseMethod("card"), split: () => chooseMethod("split"),
    shift: () => { if (shift) setOverlay("shift"); else setShiftDialog("open"); }, reprint: () => void printLast(), clear: () => { if (!order) reset(); else toast.error("This bill is already on the server. Hold it or pay it."); },
    held: () => { void loadHeld(); setOverlay("held"); },
  }), [orderType, hold, sendKot, cart.length, payClick, chooseMethod, shift, printLast, order, reset, loadHeld, toast]);
  const actionsRef = useRef(actions);
  useEffect(() => { actionsRef.current = actions; }, [actions]);
  const busyUi = overlay !== null || shiftDialog !== null || paid !== null;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (busyUi) return;
      const name = keyName(e);
      if (!name) return;
      const id = (Object.keys(keys) as ShortcutId[]).find((k) => keys[k] === name);
      if (!id) return;
      e.preventDefault();
      actionsRef.current[id]();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [keys, busyUi]);

  const saveKeys = (k: Record<ShortcutId, string>) => { setKeys(k); store.write("funova_counter_keys", k); };
  const saveBar = (b: ShortcutId[]) => { setBar(b); store.write("funova_counter_bar", b); };
  const savePrefs = (p: CounterPrefs) => { setPrefs(p); store.write("funova_counter_prefs", p); if (!p[method === "upi" ? "upi" : method === "card" ? "card" : method === "split" ? "split" : "photos"]) setMethod("cash"); };

  const sub = bill?.subtotal_paise ?? 0;
  const methodList = (["cash", "upi", "card", "split"] as Method[]).filter((m) => m === "cash" || prefs[m]);
  const payBlocked = !cart.length || busy || (method === "cash" && cash.short > 0);

  if (outletLoading) return <div className="cp"><div style={{ gridRow: "1 / -1", display: "grid", placeItems: "center" }}>Loading the counter...</div></div>;
  if (outletError || !outletId) return <div className="cp"><div style={{ gridRow: "1 / -1", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>{outletError ?? "No outlet is available for this counter."}</div></div>;

  const t = shift?.by_method ?? [];
  const taken = (k: string) => t.find((b) => b.method === k)?.taken_paise ?? 0;

  return (
    <div className="cp">
      <header className="cp-top">
        <button className="cp-icon" onClick={() => setOverlay("menu")} aria-label="Menu"><FaBars /></button>
        <div className="cp-brand">Funova<small>Counter</small></div>
        <div className="cp-types" role="tablist" aria-label="Order type">
          {(Object.keys(TYPE_LABEL) as OrderType[]).map((k) => <button key={k} role="tab" aria-selected={orderType === k} className={orderType === k ? "on" : ""} disabled={!!order && order.order_type !== k} onClick={() => { setOrderType(k); if (k === "dine_in") setOverlay("table"); else setTable(null); }}>{TYPE_LABEL[k]}</button>)}
        </div>
        {orderType === "dine_in" && <button className="cp-chip" onClick={() => setOverlay("table")}><FaUtensils size={12} />{table ? `${table.name} · ${guests} guests` : "Table"} <kbd>{keys.table}</kbd></button>}
        <button className="cp-chip" onClick={() => setOverlay("customer")}><FaUser size={12} />{customer ? customer.name : "Customer"} <kbd>{keys.customer}</kbd></button>
        <div className="cp-spacer" />
        <span className={`cp-net ${online ? "" : "off"}`} title={online ? "Online" : "No internet"} />
        <button className={`cp-chip ${shift ? "amber" : "warn"}`} onClick={() => (shift ? setOverlay("shift") : setShiftDialog("open"))}><FaCashRegister size={12} />{shift ? `Shift ${formatRupees(shift.sales_total_paise ?? 0)}` : "Open shift"} <kbd>{keys.shift}</kbd></button>
        <button className="cp-icon" onClick={() => setOverlay("prefs")} aria-label="Counter settings"><FaCog /></button>
      </header>

      <div className="cp-body">
        <nav className="cp-rail" aria-label="Categories">
          <button className={`cp-cat ${catId === "" ? "on" : ""}`} style={catId === "" ? { background: "var(--accent)" } : undefined} onClick={() => setCatId("")}>All<b>{menu?.length ?? 0}</b></button>
          {topCats.map((c, i) => <button key={c.id} className={`cp-cat ${catId === c.id ? "on" : ""}`} style={catId === c.id ? { background: catColor(i) } : { borderLeft: `5px solid ${catColor(i)}` }} onClick={() => setCatId(c.id)}>{c.name}</button>)}
        </nav>

        <section className="cp-menu">
          <div className="cp-tools">
            <div className="cp-search"><FaSearch size={13} aria-hidden />
              <input ref={searchRef} aria-label="Search the menu" placeholder='Type a name or code. "2 pt" then Enter adds 2' value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); quickAdd(); } else if (e.key === "Escape") setQuery(""); }} autoFocus />
              <kbd>{keys.search}</kbd></div>
            <div className="cp-seg" role="group" aria-label="Veg or non-veg">{([["", "All"], ["veg", "Veg"], ["non_veg", "Non-veg"]] as const).map(([k, l]) => <button key={k} className={diet === k ? "on" : ""} onClick={() => setDiet(k)}>{l}</button>)}</div>
            <div className="cp-seg" role="group" aria-label="Photos"><button className={prefs.photos ? "on" : ""} onClick={() => savePrefs({ ...prefs, photos: true })}>Photos</button><button className={!prefs.photos ? "on" : ""} onClick={() => savePrefs({ ...prefs, photos: false })}>Text only</button></div>
          </div>
          {loadError ? <div style={{ padding: 20, color: "var(--bad)", fontWeight: 700 }}>{loadError}</div> : menu === null ? <div style={{ padding: 20 }}>Loading the menu...</div> : shown.length === 0 ? <div style={{ padding: 20, opacity: .7 }}>{menu.length === 0 ? "The menu is empty. Add items on the Menu page." : "No item matches."}</div> : (
            <div className="cp-grid">
              {shown.map((i) => {
                const n = inCart.get(i.id);
                return (
                  <button key={i.id} className={`cp-tile ${prefs.photos ? "" : "nophoto"} ${i.available_now ? "" : "out"}`} onClick={() => addItem(i)} aria-label={`${i.name}, ${formatRupees(i.price_paise)}`}>
                    <div className="cp-pic"><ItemPicture itemId={i.id} rev={i.image_rev} outletId={outletId} name={i.name} rounded={false} /></div>
                    <div className="cp-tile-body">
                      <div className="cp-tile-name"><DietDot diet={i.diet} /><span>{i.name}</span></div>
                      <div className="cp-tile-row"><span className="cp-price">{i.variants.length ? `from ${formatRupees(Math.min(...i.variants.map((v) => v.price_paise)))}` : formatRupees(i.price_paise)}</span>{i.variants.length > 0 ? <span className="cp-sizes">sizes</span> : i.short_code ? <span className="cp-code">{i.short_code}</span> : null}</div>
                    </div>
                    {n ? <span className="cp-badge">{n}</span> : null}
                    {!i.available_now && <span className="cp-sold">SOLD OUT</span>}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <aside className="cp-bill" aria-label="The bill">
          <div className="cp-bill-head">
            <div><h2>{order ? `Bill #${order.order_no ?? ""}` : "New bill"}</h2><small>{TYPE_LABEL[orderType]}{table ? ` · ${table.name}` : ""}{cart.length ? ` · ${cartQty(cart)} items` : ""}</small></div>
            <button className="cp-linkbtn" onClick={() => { void loadHeld(); setOverlay("held"); }}>Held bills{heldCount ? ` (${heldCount})` : ""} <kbd style={{ font: "inherit", opacity: .7 }}>{keys.held}</kbd></button>
          </div>

          {cart.length === 0 ? (
            <div className="cp-empty">
              <h3>Today at this counter</h3>
              {shift ? (
                <div className="cp-snap">
                  <div className="wide"><b>{formatRupees(shift.sales_total_paise ?? 0)}</b><span>{shift.order_count ?? 0} bills in this shift</span></div>
                  <div><b>{formatRupees(taken("cash"))}</b><span>Cash</span></div><div><b>{formatRupees(taken("upi"))}</b><span>UPI</span></div><div><b>{formatRupees(taken("card"))}</b><span>Card</span></div>
                </div>
              ) : <div style={{ opacity: .75 }}>No shift is open. Open the shift to take cash.<br /><button className="cp-btn pri" style={{ marginTop: 10 }} onClick={() => setShiftDialog("open")}>Open shift</button></div>}
              <div className="d-flex gap-2"><button className="cp-btn" style={{ flex: 1 }} onClick={() => shift && setOverlay("shift")} disabled={!shift}>Shift summary</button><button className="cp-btn" style={{ flex: 1 }} onClick={() => void printLast()}>Reprint last bill</button></div>
              <div style={{ opacity: .6, fontSize: ".82rem" }}>Tap a dish, or type a code in the search box and press Enter.</div>
            </div>
          ) : (
            <div className="cp-lines">
              {cart.map((l) => (
                <div className="cp-line" key={l.key}>
                  <div className="cp-line-name"><DietDot diet={l.diet} /><span>{l.name}{l.variantName ? ` (${l.variantName})` : ""}</span></div>
                  <div className="cp-step"><button disabled={l.locked} onClick={() => void changeQty(l, -1)} aria-label={`Less ${l.name}`}>−</button><span>{l.qty}</span><button disabled={l.locked} onClick={() => void changeQty(l, 1)} aria-label={`More ${l.name}`}>+</button></div>
                  <div className="cp-amt">{formatRupees(l.unitPaise * l.qty)}</div>
                  <div className="cp-line-sub">{l.locked ? <span className="cp-line-lock">In the kitchen, locked</span> : null}{l.modifiers.length ? ` ${l.modifiers.map((m) => m.name).join(", ")}` : ""}{l.note ? ` · ${l.note}` : ""}</div>
                </div>
              ))}
            </div>
          )}

          {bill && (
            <div className="cp-sums">
              <div><span>Subtotal</span><span>{formatRupees(sub)}</span></div>
              {bill.discount_paise > 0 && <div className="neg"><span>{discount.kind === "free" ? "Complimentary" : `Discount${discount.kind === "percent" ? ` ${discount.percent}%` : ""}`}</span><span>−{formatRupees(bill.discount_paise)}</span></div>}
              {bill.service_charge_paise > 0 && <div><span>Service charge <button className="cp-x" style={{ fontSize: ".72rem", padding: 0, textDecoration: "underline" }} onClick={() => setSvc(false)}>remove</button></span><span>{formatRupees(bill.service_charge_paise + bill.service_charge_tax_paise)}</span></div>}
              {settings.service_charge_enabled && !svc && <div><span>Service charge removed <button className="cp-x" style={{ fontSize: ".72rem", padding: 0, textDecoration: "underline" }} onClick={() => setSvc(true)}>add back</button></span><span /></div>}
              {bill.tax_paise > 0 && <div><span>GST (CGST + SGST)</span><span>{formatRupees(bill.tax_paise)}</span></div>}
              {bill.round_off_paise !== 0 && <div><span>Round off</span><span>{bill.round_off_paise > 0 ? "+" : "−"}{formatRupees(Math.abs(bill.round_off_paise))}</span></div>}
            </div>
          )}
          <div className="cp-total"><span>Total</span><b>{formatRupees(due)}</b></div>

          <div className="cp-acts">
            <button className="cp-act" disabled={!cart.length} onClick={() => setOverlay("discount")}>Discount<small>{keys.discount}</small></button>
            <button className="cp-act" disabled={!cart.length || busy} onClick={() => void hold()}>Hold<small>{keys.hold}</small></button>
            <button className="cp-act" disabled={!fresh.length || busy} onClick={() => void sendKot()}>Send KOT<small>{keys.kot}</small></button>
          </div>
          <div className="cp-methods" role="radiogroup" aria-label="How is it paid">
            {methodList.map((m) => <button key={m} role="radio" aria-checked={method === m} className={`cp-m ${method === m ? "on" : ""}`} style={method === m ? { background: METHOD_COLOR[m] } : undefined} onClick={() => chooseMethod(m)}>{METHOD_LABEL[m]}<small>{keys[METHOD_KEY[m]]}</small></button>)}
          </div>
          {method === "cash" && (
            <div className="cp-cashbox"><label htmlFor="cp-cash">Cash given</label>
              <input id="cp-cash" ref={cashRef} inputMode="decimal" placeholder={due ? formatRupees(due).replace("₹", "") : "0"} value={cashText} onChange={(e) => setCashText(e.target.value.replace(/[^\d.]/g, ""))} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void pay("cash"); } }} />
              {cart.length > 0 && (cash.short > 0 ? <span className="cp-cashnote bad">{formatRupees(cash.short)} short</span> : cash.change > 0 ? <span className="cp-cashnote ok">Return {formatRupees(cash.change)}</span> : null)}
            </div>
          )}
          <button className="cp-pay" style={{ background: METHOD_COLOR[method] }} disabled={payBlocked} onClick={payClick}>{busy ? "Please wait..." : method === "split" ? `Split ${formatRupees(due)}` : `Pay ${formatRupees(method === "cash" ? Math.max(due, 0) : due)}`}<kbd>{keys.pay}</kbd></button>
        </aside>
      </div>

      <footer className="cp-bar" aria-label="Keyboard shortcuts">
        {bar.filter((id) => keys[id]).map((id) => <button key={id} className="cp-pill" onClick={() => actions[id]()}>{SHORTCUT_LABEL[id]} <kbd>{keys[id]}</kbd></button>)}
        <div className="cp-spacer" /><button className="cp-pill" onClick={() => setOverlay("keys")}>Edit shortcuts</button>
      </footer>

      {overlay === "table" && <TableSheet tables={tables} current={table} guests={guests} onClose={() => setOverlay(null)} onPick={(tb, g) => { setGuests(g); setOverlay(null); if (!tb) { setTable(null); return; } const oid = tb.active_order_id ?? tb.order_id; if (oid && tb.status !== "free") void openOrder({ id: oid } as PosOrder); else setTable(tb); }} />}
      {overlay === "customer" && <CustomerSheet current={customer} required={orderType === "delivery"} onClose={() => setOverlay(null)} onPick={(c) => { setCustomer(c); setOverlay(null); if (c && prefs.askCustomer && cart.length) setTimeout(() => payClick(), 0); }} />}
      {overlay === "discount" && <DiscountSheet current={discount} subtotal={sub} onClose={() => setOverlay(null)} onSet={(d) => { setDiscount(d); setOverlay(null); }} />}
      {overlay === "split" && <SplitSheet due={due} onClose={() => setOverlay(null)} onSettle={(parts) => { setOverlay(null); void pay("split", parts); }} />}
      {overlay === "held" && <HeldSheet orders={held} onClose={() => setOverlay(null)} onResume={(o) => void openOrder(o)} onDrop={(o) => void posCoreApi.cancelOrder(o.id, "Held bill dropped", newUuid()).then(() => loadHeld()).catch((e) => toast.error(errText(e, "Could not drop the bill.")))} />}
      {overlay === "shift" && shift && <ShiftSheet shift={shift} onClose={() => setOverlay(null)} onMove={() => { setOverlay(null); setShiftDialog("movement"); }} onCloseShift={() => { setOverlay(null); setShiftDialog("close"); }} onReprint={() => void printLast()} />}
      {overlay === "keys" && <ShortcutSheet keys={keys} bar={bar} onKeys={saveKeys} onBar={saveBar} onClose={() => setOverlay(null)} />}
      {overlay === "prefs" && <PrefsSheet prefs={prefs} onChange={savePrefs} onClose={() => setOverlay(null)} />}
      {overlay !== null && typeof overlay === "object" && "picker" in overlay && <PickerSheet item={overlay.picker} onClose={() => setOverlay(null)} onAdd={(o) => { const item = overlay.picker; setOverlay(null); setCart((c) => addLine(c, lineOf(item, o))); }} />}
      {overlay !== null && typeof overlay === "object" && "approval" in overlay && <ApprovalSheet gate={overlay.approval.gate} onClose={() => setOverlay(null)} onApproved={(id) => { const parts = overlay.approval.parts; setOverlay(null); void pay(method, parts, id); }} />}
      {overlay === "menu" && <DrawerSheet onClose={() => setOverlay(null)} onGo={(p) => router.push(p)} name={user?.name ?? "You"} onSignOut={() => void logout().then(() => router.replace("/login"))} />}
      {paid && <PaidSheet order={paid.order} method={paid.method} change={paid.change} onPrint={() => void posCoreApi.reprintBill(paid.order.id, newUuid()).then(() => toast.success("Sent to the printer.")).catch((e) => toast.error(errText(e, "Could not print the bill.")))} onNew={reset} />}
      {shiftDialog && <PosShiftDialog open mode={shiftDialog} registers={registers} activeShift={shift} onClose={() => setShiftDialog(null)} onUpdated={(s) => { setShift(s); if (shiftDialog !== "movement") void loadHeld(); }} />}
    </div>
  );

}

const DRAWER_LINKS: Array<{ label: string; path: string }> = [
  { label: "Dashboard", path: PAGE_PATH.dashboard }, { label: "Orders, tables and approvals", path: "/pos/floor" }, { label: "Kitchen", path: PAGE_PATH.kitchen }, { label: "Tables", path: PAGE_PATH.tables },
  { label: "Menu", path: PAGE_PATH.menu }, { label: "Cash and shifts", path: PAGE_PATH.cash }, { label: "Customers", path: PAGE_PATH.customers }, { label: "Attendance", path: PAGE_PATH.attendance },
  { label: "Settings", path: PAGE_PATH["outlet-settings"] },
];

function DrawerSheet({ onClose, onGo, name, onSignOut }: { onClose: () => void; onGo: (p: string) => void; name: string; onSignOut: () => void }) {
  return (
    <div className="cp-ov" style={{ justifyContent: "flex-start", alignItems: "stretch", padding: 0 }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        className="cp-sheet pos-sidebar"
        style={{
          width: 300,
          borderRadius: 0,
          maxHeight: "none",
          background: "var(--bg-sidebar)",
          color: "var(--text-sidebar)",
          borderRight: "1px solid var(--sidebar-border)",
        }}
      >
        <div
          className="cp-sheet-h"
          style={{ borderBottomColor: "var(--sidebar-border)" }}
        >
          <h3 style={{ color: "var(--text-sidebar)" }}>{name}</h3>
          <button
            className="cp-x"
            style={{ color: "var(--text-sidebar-muted)" }}
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>
        <div className="cp-sheet-b" style={{ gap: 6 }}>
          {DRAWER_LINKS.map((l) => (
            <button
              key={l.path}
              type="button"
              className="pos-nav-btn"
              onClick={() => onGo(l.path)}
            >
              <span>{l.label}</span>
            </button>
          ))}
        </div>
        <div
          className="cp-sheet-f"
          style={{ borderTopColor: "var(--sidebar-border)" }}
        >
          <button
            type="button"
            className="cp-btn w-100"
            style={{
              background: "rgba(248, 113, 113, 0.16)",
              borderColor: "rgba(248, 113, 113, 0.35)",
              color: "#fecaca",
            }}
            onClick={onSignOut}
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
