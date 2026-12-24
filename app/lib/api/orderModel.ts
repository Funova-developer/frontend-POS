import type { OrderItemStatus, PosOrder, PosOrderItem } from "./posTypes.ts";

/**
 * The backend names order fields one way (grand_total_paise, bill_number, tables[], covers, product_name ...).
 * The counter screens were written with other names (total_paise, bill_no, table_name, guests, name ...).
 * Every order that comes from the server goes through normalizeOrder once, so every screen reads the same names
 * and shows the right money, table and bill number. Fields the server sends are kept as they are.
 */

type Raw = Record<string, unknown>;

const num = (v: unknown, fallback = 0): number => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return fallback;
};
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

export interface OrderTable {
  id: string;
  name: string;
  floor_id?: string;
  floor_name?: string;
}

export interface OrderPayment {
  id: string;
  kind: "payment" | "advance" | "refund" | string;
  method: string;
  amount_paise: number;
  change_paise?: number;
  reference?: string | null;
  reason?: string | null;
  created_at: string;
  received_by_name?: string | null;
  refund_of?: string | null;
}

export function normalizeItem(raw: Raw): PosOrderItem {
  const quantity = num(raw.quantity ?? raw.qty, 1);
  const modifiers = Array.isArray(raw.modifiers) ? (raw.modifiers as Raw[]) : [];
  return {
    ...(raw as unknown as PosOrderItem),
    id: String(raw.id),
    item_id: String(raw.product_id ?? raw.item_id ?? ""),
    name: str(raw.product_name) ?? str(raw.name) ?? "Item",
    quantity,
    qty: quantity,
    unit_price_paise: num(raw.unit_price_paise),
    line_total_paise: num(raw.line_total_paise),
    note: str(raw.item_note) ?? str(raw.note),
    status: (str(raw.status) ?? "pending") as OrderItemStatus,
    addons: modifiers.map((m) => ({
      id: String(m.id ?? m.modifier_id ?? ""),
      name: String(m.name ?? m.modifier_name ?? ""),
      price_paise: num(m.price_paise ?? m.unit_price_paise),
    })),
  };
}

export function normalizeOrder(input: unknown): PosOrder {
  const raw = (input ?? {}) as Raw;
  const tables = (Array.isArray(raw.tables) ? raw.tables : []) as OrderTable[];
  const payments = (Array.isArray(raw.payments) ? raw.payments : []) as OrderPayment[];
  const items = (Array.isArray(raw.items) ? (raw.items as Raw[]) : []).map(normalizeItem);
  const total = num(raw.grand_total_paise ?? raw.total_paise);
  const status = String(raw.status ?? "open");
  const paid = num(raw.amount_paid_paise ?? raw.paid_paise, 0);
  const refunded = num(raw.refunded_paise);
  // Money still to collect. Only an open or billed order has something to collect.
  const collecting = status === "open" || status === "billed";
  const advance = payments
    .filter((p) => p.kind === "advance")
    .reduce((sum, p) => sum + num(p.amount_paise) - num(p.change_paise), 0);
  const due = collecting ? Math.max(0, total - paid) : 0;
  const order: PosOrder = {
    ...(raw as unknown as PosOrder),
    id: String(raw.id),
    order_no: (raw.order_no as number | string | undefined) ?? undefined,
    bill_no: str(raw.bill_number) ?? str(raw.bill_no),
    order_type: (raw.order_type ?? raw.channel) as PosOrder["order_type"],
    channel: (raw.channel ?? raw.order_type) as PosOrder["channel"],
    status: status as PosOrder["status"],
    table_id: tables[0]?.id ?? str(raw.table_id),
    table_name: tables.length ? tables.map((t) => t.name).join(" + ") : str(raw.table_name),
    guests: num(raw.covers ?? raw.guests, 0) || undefined,
    customer_id: str(raw.customer_id),
    customer_name: str(raw.customer_name),
    version: num(raw.version, 1),
    subtotal_paise: num(raw.subtotal_paise),
    discount_paise: num(raw.discount_total_paise ?? raw.discount_paise),
    tax_paise: num(raw.tax_total_paise ?? raw.tax_paise),
    service_charge_paise: num(raw.service_charge_paise),
    tip_paise: num(raw.tip_paise),
    total_paise: total,
    paid_paise: paid,
    due_paise: due,
    unsent_count: num(raw.unsent_count),
    items,
    created_at: String(raw.ordered_at ?? raw.created_at ?? ""),
    updated_at: str(raw.updated_at) ?? undefined,
  };
  return Object.assign(order, {
    tables,
    payments,
    refunded_paise: refunded,
    advance_paise: advance,
    covers: raw.covers ?? null,
    print_count: num(raw.print_count),
    note: str(raw.note),
    cancel_reason: str(raw.cancel_reason),
    void_reason: str(raw.void_reason),
    item_count: raw.item_count === undefined ? items.length : num(raw.item_count),
    business_date: str(raw.business_date),
    user_name: str(raw.user_name),
    minutes_open: raw.minutes_open === null || raw.minutes_open === undefined ? null : num(raw.minutes_open),
    split_from_id: str(raw.split_from_id),
    split_label: str(raw.split_label),
  }) as PosOrder;
}

/** The server answers a list as an array, or as { data, meta }. */
export function normalizeOrderList(res: unknown): PosOrder[] {
  const list = Array.isArray(res) ? res : ((res as Raw | null)?.data ?? (res as Raw | null)?.items ?? []);
  return (list as unknown[]).map(normalizeOrder);
}
