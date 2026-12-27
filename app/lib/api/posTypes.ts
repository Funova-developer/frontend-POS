export type OrderChannel = "dine_in" | "takeaway" | "delivery" | "counter";
export type OrderStatus =
  | "open"
  | "billed"
  | "completed"
  | "cancelled"
  | "voided"
  | "partially_refunded"
  | "refunded";
export type OrderItemStatus =
  | "pending"
  | "sent"
  | "preparing"
  | "ready"
  | "served"
  | "cancelled";
export type TableStatus = "free" | "occupied" | "billed" | "blocked";
export type PaymentMethod = "cash" | "upi" | "card" | "wallet" | "store_credit" | "other";

export interface PosMenuCategory {
  id: string;
  name: string;
  name_local?: string | null;
  sort_order?: number;
}

export interface PosMenuVariant {
  id: string;
  name: string;
  name_local?: string | null;
  price_paise: number;
}

export interface PosMenuAddon {
  id: string;
  name: string;
  name_local?: string | null;
  price_paise: number;
}

export interface PosMenuAddonGroup {
  id: string;
  name: string;
  min_select: number;
  max_select: number;
  addons?: PosMenuAddon[];
  modifiers?: PosMenuAddon[];
}

export interface PosComboSlot {
  id: string;
  name: string;
  options: Array<{
    id: string;
    product_id?: string;
    item_id?: string;
    variant_id?: string;
    name: string;
    extra_paise?: number;
  }>;
}

export interface PosMenuItem {
  id: string;
  category_id: string;
  name: string;
  name_local?: string | null;
  short_code?: string | null;
  barcode?: string | null;
  price_paise: number;
  tax_bps?: number;
  available?: boolean;
  is_86?: boolean;
  veg?: boolean;
  variants?: PosMenuVariant[];
  addon_groups?: PosMenuAddonGroup[];
  combo_slots?: PosComboSlot[];
}

export interface PosTable {
  id: string;
  name: string;
  floor_id?: string;
  floor_name?: string;
  seats?: number;
  capacity?: number;
  pos_x?: number;
  pos_y?: number;
  width?: number;
  height?: number;
  rotation?: number;
  shape?: "rect" | "circle" | "square" | string;
  status: TableStatus;
  order_id?: string | null;
  active_order_id?: string | null;
  order_no?: string | number | null;
  active_order_no?: string | number | null;
  total_paise?: number;
  item_count?: number;
  unsent_count?: number;
  minutes_open?: number;
  captain_name?: string | null;
}

export interface PosFloor {
  id: string;
  name: string;
  canvas_width?: number;
  canvas_height?: number;
  tables: PosTable[];
}

export interface PosOrderItem {
  id: string;
  item_id: string;
  name: string;
  name_local?: string | null;
  variant_id?: string | null;
  variant_name?: string | null;
  qty?: number;
  quantity?: number;
  unit_price_paise: number;
  line_total_paise: number;
  note?: string | null;
  course?: number;
  status: OrderItemStatus;
  held?: boolean;
  rush?: boolean;
  addons?: Array<{ id: string; name: string; price_paise: number }>;
}

export interface PosOrder {
  id: string;
  order_no?: number | string;
  bill_no?: string | null;
  order_type?: OrderChannel;
  channel?: OrderChannel;
  status: OrderStatus;
  table_id?: string | null;
  table_name?: string | null;
  guests?: number;
  customer_id?: string | null;
  customer_name?: string | null;
  version: number;
  subtotal_paise: number;
  discount_paise?: number;
  tax_paise?: number;
  service_charge_paise?: number;
  tip_paise?: number;
  total_paise: number;
  paid_paise?: number;
  due_paise?: number;
  unsent_count?: number;
  item_count?: number;
  tables?: Array<{ id: string; name: string; floor_id?: string; floor_name?: string }>;
  payments?: Array<{ id: string; kind: string; method: string; amount_paise: number; change_paise?: number; reference?: string | null; reason?: string | null; created_at: string; received_by_name?: string | null; refund_of?: string | null }>;
  refunded_paise?: number;
  advance_paise?: number;
  print_count?: number;
  note?: string | null;
  cancel_reason?: string | null;
  void_reason?: string | null;
  user_name?: string | null;
  minutes_open?: number | null;
  /** Set on a split bill: the order it was cut from. */
  split_from_id?: string | null;
  /** What the staff called the split bill ("Rohan", "Bill 2"). */
  split_label?: string | null;
  items: PosOrderItem[];
  created_at: string;
  updated_at?: string;
}

export interface PosShift {
  id: string;
  register_id?: string;
  register_name?: string;
  status: "open" | "closed";
  opened_by_name?: string;
  opening_cash_paise: number;
  expected_cash_paise?: number;
  closing_cash_paise?: number;
  counted_cash_paise?: number;
  short_over_paise?: number;
  /** Counted minus expected, sent when a shift is closed (negative = cash is short). */
  difference_paise?: number;
  /** Bills still unpaid when the shift was closed. */
  unpaid_bills?: number;
  opened_at: string;
  closed_at?: string | null;
  /** True while the counter must not see the expected cash (blind count). The amounts are then null. */
  blind?: boolean;
  /** Where the opening cash came from: typed in, nothing, a float from the safe, or what the last shift left. */
  opening_source?: "manual" | "zero" | "float" | "carry";
  variance_paise?: number | null;
  deposited_paise?: number | null;
  retained_paise?: number | null;
  /** The drawer holds more than the outlet likes: the cashier should move cash to the safe. */
  drop_suggested?: boolean;
  by_method?: Array<{ method: string; taken_paise: number | null; refunded_paise: number | null; count: number }>;
  paid_in_paise?: number;
  paid_out_paise?: number;
  drops_paise?: number;
  expenses_paise?: number;
  sales_total_paise?: number;
  order_count?: number;
  /** Set on the answer to closing a shift. */
  within_tolerance?: boolean;
  needs?: "nothing" | "note" | "approval";
}

export interface PosRegister {
  id: string;
  name: string;
  outlet_id: string;
  active_shift_id?: string | null;
}

export interface PosApproval {
  id: string;
  action: string;
  subject_type?: string;
  subject_id?: string;
  reason?: string | null;
  requested_by_name?: string;
  status: "pending" | "approved" | "rejected" | "expired" | "used";
  ttl_minutes?: number;
  payload?: Record<string, unknown>;
  created_at: string;
  expires_at?: string;
}

export interface PosQrOrder {
  id: string;
  table_id?: string;
  table_name?: string;
  guest_name?: string | null;
  status: "pending" | "accepted" | "rejected";
  items: Array<{ item_id: string; name: string; qty: number; note?: string }>;
  total_paise?: number;
  created_at: string;
}

export interface PosQrRequest {
  id: string;
  table_id?: string;
  table_name?: string;
  kind: string;
  note?: string | null;
  status: "pending" | "acknowledged" | "resolved";
  created_at: string;
}

export interface PosKdsTicket {
  id: string;
  order_id: string;
  order_no?: number | string;
  table_name?: string | null;
  channel?: OrderChannel;
  station?: string;
  course?: number;
  status: "pending" | "preparing" | "ready" | "served" | "held";
  items: Array<{
    id: string;
    name: string;
    name_local?: string | null;
    qty: number;
    note?: string | null;
    status: OrderItemStatus;
  }>;
  created_at: string;
}

export interface PosCustomer {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  tax_number?: string | null;
  gstin?: string | null;
  notes?: string | null;
  /** Loyalty points now. Only meaningful when the business has loyalty on. */
  loyalty_points?: number;
}

export interface OfflineQueueCommand {
  id: string;
  seq: number;
  type: string;
  payload: Record<string, unknown>;
  created_at: string;
  status: "pending" | "syncing" | "attention";
  error?: string;
}

export function formatPaise(paise: number | undefined | null, currency = "₹"): string {
  const val = (Number(paise || 0) / 100).toFixed(2);
  return `${currency}${val}`;
}

export function rupeesToPaise(rupees: string | number): number {
  const num = typeof rupees === "number" ? rupees : parseFloat(rupees);
  if (Number.isNaN(num)) return 0;
  return Math.round(num * 100);
}

export function newUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function formatOutletTime(iso?: string | null, timeZone = "Asia/Kolkata"): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "short",
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString();
  }
}

export interface PosCashMovement {
  id: string;
  kind: "paid_in" | "paid_out" | "drop" | "expense";
  amount_paise: number;
  reason: string;
  created_by_name?: string | null;
  created_at: string;
}
