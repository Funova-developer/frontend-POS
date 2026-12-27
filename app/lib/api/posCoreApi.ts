import { normalizeOrder, normalizeOrderList } from "./orderModel.ts";
import { ApiError } from "../apiClient";
import { CORE_API_BASE_URL, coreRequest } from "../coreApiClient";
import {
  OfflineQueueCommand,
  OrderChannel,
  PaymentMethod,
  PosApproval,
  PosCashMovement,
  PosCustomer,
  PosFloor,
  PosKdsTicket,
  PosMenuCategory,
  PosMenuItem,
  PosOrder,
  PosQrOrder,
  PosQrRequest,
  PosRegister,
  PosShift,
  PosTable,
} from "./posTypes";

function unwrap<T>(res: T[] | { data?: T[]; items?: T[] } | null | undefined): T[] {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  return res.data || res.items || [];
}

type CoreOpts = Parameters<typeof coreRequest>[1];

/** A call that answers with one order: read it with the names the screens use. */
async function orderRequest(path: string, opts?: CoreOpts): Promise<PosOrder> {
  return normalizeOrder(await coreRequest<unknown>(path, opts));
}

/** Payments and settle answer with the order itself; the change to hand back is on the order. */
async function paidRequest(path: string, opts?: CoreOpts): Promise<{ order: PosOrder; change_due_paise?: number }> {
  const raw = await coreRequest<Record<string, unknown>>(path, opts);
  const order = normalizeOrder(raw);
  const change = Number(raw.change_due_paise ?? 0);
  return { order, change_due_paise: change > 0 ? change : undefined };
}

export interface OrderItemInput {
  id?: string;
  product_id: string;
  variant_id?: string | null;
  quantity: number;
  note?: string;
  course?: number;
  modifier_ids?: string[];
  discount_paise?: number;
  combo?: Array<{
    slot_id: string;
    product_id: string;
    variant_id?: string;
    quantity: number;
  }>;
}

export const posCoreApi = {
  // Sync & Menu Bootstrap
  bootstrapSync() {
    return coreRequest<{
      categories?: PosMenuCategory[];
      items?: PosMenuItem[];
      tables?: PosTable[];
      registers?: PosRegister[];
      open_orders?: PosOrder[];
      settings?: Record<string, unknown>;
      series_no?: string;
      timezone?: string;
    }>("/sync/bootstrap");
  },

  pullSync(since?: string) {
    return coreRequest<Record<string, unknown>>("/sync/pull", {
      query: since ? { since } : undefined,
    });
  },

  pushSync(commands: OfflineQueueCommand[]) {
    return coreRequest<{
      applied?: string[];
      attention?: Array<{ id: string; reason?: string; error?: string }>;
    }>("/sync/push", {
      method: "POST",
      body: { commands },
    });
  },

  // Menu & Availability (86)
  async getOutletMenu() {
    const res = await coreRequest<{
      categories?: Array<PosMenuCategory & { items?: PosMenuItem[] }>;
      items?: PosMenuItem[];
      timezone?: string;
      revision?: string | number;
    }>("/menu/outlet");
    const categories = res.categories || [];
    const flatItems =
      res.items && res.items.length > 0
        ? res.items
        : categories.flatMap((c) =>
            (c.items || []).map((it) => ({ ...it, category_id: it.category_id || c.id }))
          );
    return {
      categories,
      items: flatItems,
      timezone: res.timezone || "Asia/Kolkata",
      revision: res.revision,
    };
  },

  getMenuRevision() {
    return coreRequest<{ revision: string | number }>("/menu/revision");
  },

  searchMenu(q: string) {
    return coreRequest<PosMenuItem[] | { data?: PosMenuItem[] }>("/menu/search", {
      query: { q },
    }).then(unwrap);
  },

  getUnavailableItems() {
    return coreRequest<PosMenuItem[] | { data?: PosMenuItem[] }>("/menu/unavailable").then(unwrap);
  },

  toggleItem86(itemId: string, available: boolean) {
    // "86": take an item off the menu of THIS outlet now, or bring it back.
    return coreRequest<void>(`/menu/outlet/items/${itemId}/availability`, {
      method: "POST",
      body: { available },
    });
  },

  priceCheck(payload: {
    lines: Array<{
      product_id: string;
      variant_id?: string | null;
      quantity: number;
      modifier_ids?: string[];
    }>;
  }) {
    return coreRequest<{ subtotal_paise: number; tax_paise: number; total_paise: number }>(
      "/menu/price-check",
      { method: "POST", body: payload }
    );
  },

  // Dining Floor Map
  async getDiningMap(): Promise<{ floors: PosFloor[]; tables: PosTable[] }> {
    const res = await coreRequest<
      PosTable[] | { floors?: PosFloor[]; tables?: PosTable[]; data?: PosTable[] }
    >("/dining/map");
    if (Array.isArray(res)) {
      return { floors: [], tables: res };
    }
    const floors = res.floors || [];
    const tables =
      res.tables ||
      res.data ||
      floors.flatMap((f) =>
        (f.tables || []).map((t) => ({ ...t, floor_id: f.id, floor_name: f.name }))
      );
    return { floors, tables };
  },

  // Orders & Lifecycle
  async listRunningOrders(query?: {
    order_type?: OrderChannel;
    table_id?: string;
    search?: string;
    mine?: boolean;
  }) {
    const res = await coreRequest<unknown>("/orders/running", { query });
    return normalizeOrderList(res);
  },

  async listOrders(query?: {
    page?: number;
    limit?: number;
    status?: string;
    order_type?: string;
    search?: string;
  }) {
    const res = await coreRequest<unknown>("/orders", { query });
    return normalizeOrderList(res);
  },

  getOrder(id: string) {
    return orderRequest(`/orders/${id}`);
  },

  createRunningOrder(
    payload: {
      id?: string;
      order_type: "dine_in" | "takeaway" | "delivery";
      table_ids?: string[];
      covers?: number;
      customer_id?: string | null;
      note?: string;
      source?: "pos";
      items?: OrderItemInput[];
    },
    idempotencyKey?: string
  ) {
    return orderRequest("/orders/running", {
      method: "POST",
      body: { source: "pos", ...payload },
      idempotencyKey,
    });
  },

  quickCounterSale(
    payload: {
      id?: string;
      register_id?: string;
      customer_id?: string | null;
      note?: string;
      source?: "pos";
      items: OrderItemInput[];
      payments: Array<{
        id?: string;
        method: PaymentMethod;
        amount_paise: number;
        reference?: string;
      }>;
    },
    idempotencyKey?: string
  ) {
    return orderRequest("/orders", {
      method: "POST",
      body: { source: "pos", ...payload },
      idempotencyKey,
    });
  },

  updateOrder(
    orderId: string,
    payload: {
      guests?: number;
      note?: string;
      customer_id?: string | null;
      expected_version?: number;
    }
  ) {
    return orderRequest(`/orders/${orderId}`, {
      method: "PATCH",
      body: payload,
    });
  },

  cancelOrder(orderId: string, reason: string, idempotencyKey?: string) {
    return orderRequest(`/orders/${orderId}/cancel`, {
      method: "POST",
      body: { reason },
      idempotencyKey,
    });
  },

  addOrderItems(
    orderId: string,
    payload: { expected_version?: number; items: OrderItemInput[] },
    idempotencyKey?: string
  ) {
    return orderRequest(`/orders/${orderId}/items`, {
      method: "POST",
      body: payload,
      idempotencyKey,
    });
  },

  updateOrderItem(
    orderId: string,
    itemLineId: string,
    payload: { quantity?: number; note?: string; course?: number; expected_version?: number }
  ) {
    return orderRequest(`/orders/${orderId}/items/${itemLineId}`, {
      method: "PATCH",
      body: payload,
    });
  },

  cancelOrderItem(
    orderId: string,
    itemLineId: string,
    reason?: string,
    idempotencyKey?: string
  ) {
    return orderRequest(`/orders/${orderId}/items/${itemLineId}/cancel`, {
      method: "POST",
      body: reason ? { reason } : {},
      idempotencyKey,
    });
  },

  sendToKitchen(
    orderId: string,
    payload?: { course?: number; item_ids?: string[] },
    idempotencyKey?: string
  ) {
    return orderRequest(`/orders/${orderId}/send`, {
      method: "POST",
      body: payload || {},
      idempotencyKey,
    });
  },

  serveItems(orderId: string, itemIds: string[], idempotencyKey?: string) {
    return orderRequest(`/orders/${orderId}/serve`, {
      method: "POST",
      body: { item_ids: itemIds },
      idempotencyKey,
    });
  },

  // Billing & Payments
  previewBill(
    orderId: string,
    payload: {
      discount?: { percent?: number; amount_paise?: number };
      discount_reason?: string;
      complimentary?: boolean;
      complimentary_reason?: string;
      service_charge?: "auto" | "off";
      tip_paise?: number;
      customer_id?: string | null;
      coupon_code?: string;
      redeem_points?: number;
      include_unsent?: boolean;
    }
  ) {
    // The server names the amount to pay `payable_paise` (bill plus tip). The screens read `total_paise`.
    return coreRequest<{
      subtotal_paise: number;
      discount_paise: number;
      tax_paise: number;
      service_charge_paise: number;
      tip_paise: number;
      payable_paise: number;
    }>(`/orders/${orderId}/bill/preview`, {
      method: "POST",
      body: payload,
    }).then((r) => ({ ...r, total_paise: r.payable_paise }));
  },

  createBill(
    orderId: string,
    payload: {
      discount?: { percent?: number; amount_paise?: number };
      discount_reason?: string;
      complimentary?: boolean;
      complimentary_reason?: string;
      service_charge?: "auto" | "off";
      tip_paise?: number;
      customer_id?: string | null;
      coupon_code?: string;
      redeem_points?: number;
      include_unsent?: boolean;
      approval_id?: string;
      expected_version?: number;
    },
    idempotencyKey?: string
  ) {
    return orderRequest(`/orders/${orderId}/bill`, {
      method: "POST",
      body: payload,
      idempotencyKey,
    });
  },

  addPayments(
    orderId: string,
    payload: {
      payments: Array<{
        id?: string;
        method: PaymentMethod;
        amount_paise: number;
        reference?: string;
      }>;
      register_id?: string;
      tip_paise?: number;
    },
    idempotencyKey?: string
  ) {
    return paidRequest(`/orders/${orderId}/payments`, { method: "POST", body: payload, idempotencyKey });
  },

  settleOrder(
    orderId: string,
    payload: {
      bill: {
        discount?: { percent?: number; amount_paise?: number };
        discount_reason?: string;
        complimentary?: boolean;
        complimentary_reason?: string;
        service_charge?: "auto" | "off";
        tip_paise?: number;
        customer_id?: string | null;
        include_unsent?: boolean;
        approval_id?: string;
      };
      payments: Array<{
        id?: string;
        method: PaymentMethod;
        amount_paise: number;
        reference?: string;
      }>;
      register_id?: string;
    },
    idempotencyKey?: string
  ) {
    return paidRequest(`/orders/${orderId}/settle`, { method: "POST", body: payload, idempotencyKey });
  },

  reopenOrder(orderId: string, reason?: string, idempotencyKey?: string) {
    return orderRequest(`/orders/${orderId}/reopen`, {
      method: "POST",
      body: reason ? { reason } : {},
      idempotencyKey,
    });
  },

  cancelBill(orderId: string, reason?: string, idempotencyKey?: string) {
    return orderRequest(`/orders/${orderId}/cancel-bill`, {
      method: "POST",
      body: reason ? { reason } : {},
      idempotencyKey,
    });
  },

  reprintBill(orderId: string, idempotencyKey?: string) {
    return coreRequest<void>(`/printing/print/bill/${orderId}`, {
      method: "POST",
      body: {},
      idempotencyKey,
    });
  },

  printOrderCopies(orderId: string, copies = 1, idempotencyKey?: string) {
    return coreRequest<void>(`/orders/${orderId}/print`, {
      method: "POST",
      body: { copies },
      idempotencyKey,
    });
  },

  getBillDocumentUrl(
    orderId: string,
    format: "html" | "pdf" | "png" = "html",
    language: "en" | "hi" = "en",
    paper: "80mm" | "58mm" | "a4" = "80mm"
  ) {
    return `${CORE_API_BASE_URL}/documents/bills/${orderId}?format=${format}&paper=${paper}&language=${language}`;
  },

  // Till Registers & Shifts (/till/*)
  async listRegisters() {
    const res = await coreRequest<PosRegister[] | { data?: PosRegister[] }>("/till/registers");
    return unwrap(res);
  },

  createRegister(name: string, idempotencyKey?: string) {
    return coreRequest<PosRegister>("/till/registers", {
      method: "POST",
      body: { name },
      idempotencyKey,
    });
  },

  async getCurrentShift(registerId?: string): Promise<PosShift | null> {
    try {
      return await coreRequest<PosShift | null>("/till/shifts/current", {
        query: registerId ? { register_id: registerId } : undefined,
      });
    } catch (err) {
      // "No open shift for this register" is an ordinary answer, not a failure.
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }
  },

  openShift(
    payload: {
      register_id: string;
      /** Leave out when the outlet gives a fixed float or starts from zero. */
      opening_cash_paise?: number;
      note?: string;
    },
    idempotencyKey?: string
  ) {
    return coreRequest<PosShift>("/till/shifts/open", {
      method: "POST",
      body: payload,
      idempotencyKey,
    });
  },

  addCashMovement(
    shiftId: string,
    payload: {
      kind: "paid_in" | "paid_out" | "drop" | "expense";
      amount_paise: number;
      reason: string;
      account?: "main" | "petty";
      approval_id?: string;
    },
    idempotencyKey?: string
  ) {
    return coreRequest<Record<string, unknown>>(`/till/shifts/${shiftId}/cash-movements`, {
      method: "POST",
      body: payload,
      idempotencyKey,
    });
  },

  listCashMovements(shiftId: string) {
    return coreRequest<PosCashMovement[]>(`/till/shifts/${shiftId}/cash-movements`);
  },

  closeShift(
    shiftId: string,
    payload: {
      closing_cash_paise?: number;
      denominations?: Record<string, number>;
      note?: string;
      reason?: string;
      deposit_paise?: number;
      approval_id?: string;
    },
    idempotencyKey?: string
  ) {
    return coreRequest<PosShift>(`/till/shifts/${shiftId}/close`, {
      method: "POST",
      body: payload,
      idempotencyKey,
    });
  },

  /** Count the drawer before closing. A recount needs a reason. The shift stays open. */
  countShift(
    shiftId: string,
    payload: { closing_cash_paise?: number; denominations?: Record<string, number>; reason?: string },
    idempotencyKey?: string
  ) {
    return coreRequest<{
      attempt: number;
      counted_paise: number;
      expected_cash_paise: number;
      variance_paise: number;
      within_tolerance: boolean;
      needs: "nothing" | "note" | "approval";
    }>(`/till/shifts/${shiftId}/count`, { method: "POST", body: payload, idempotencyKey });
  },

  getShiftById(shiftId: string) {
    return coreRequest<PosShift>(`/till/shifts/${shiftId}`);
  },

  // Approvals
  getApprovalActions() {
    return coreRequest<Array<{ action: string; description?: string }>>("/approvals/actions");
  },

  // `mine`: people who cannot grant approvals (cashier, captain) may only list their own requests.
  async listApprovals(status: "pending" | "approved" | "rejected" | "all" = "pending", mine = false) {
    const res = await coreRequest<PosApproval[] | { data?: PosApproval[] }>("/approvals", {
      query: { ...(status === "all" ? {} : { status }), ...(mine ? { mine: true } : {}) },
    });
    return unwrap(res);
  },

  requestApproval(
    payload: {
      action: string;
      subject_type: "order" | "bill" | "payment" | "kot" | "item" | "shift";
      subject_id: string;
      reason: string;
      payload?: Record<string, unknown>;
    },
    idempotencyKey?: string
  ) {
    return coreRequest<PosApproval>("/approvals", {
      method: "POST",
      body: payload,
      idempotencyKey,
    });
  },

  cancelApproval(approvalId: string, idempotencyKey?: string) {
    return coreRequest<void>(`/approvals/${approvalId}/cancel`, {
      method: "POST",
      body: {},
      idempotencyKey,
    });
  },

  decideApproval(
    approvalId: string,
    payload: { decision: "approved" | "rejected"; note?: string },
    idempotencyKey?: string
  ) {
    // The server has two calls: /approve (note optional) and /reject (a reason of 3 or more letters is required).
    const note = payload.note?.trim();
    if (payload.decision === "approved") {
      return coreRequest<PosApproval>(`/approvals/${approvalId}/approve`, {
        method: "POST",
        body: note ? { note } : {},
        idempotencyKey,
      });
    }
    if (!note || note.length < 3) {
      throw new Error("Please give a short reason (at least 3 letters) when you refuse a request.");
    }
    return coreRequest<PosApproval>(`/approvals/${approvalId}/reject`, {
      method: "POST",
      body: { note },
      idempotencyKey,
    });
  },

  // Customers
  async searchCustomers(search: string) {
    const res = await coreRequest<PosCustomer[] | { data?: PosCustomer[] }>("/customers", {
      query: { search },
    });
    return unwrap(res);
  },

  createCustomer(
    payload: {
      name: string;
      phone?: string;
      email?: string;
      address?: string;
      tax_number?: string;
      notes?: string;
    },
    idempotencyKey?: string
  ) {
    return coreRequest<PosCustomer>("/customers", {
      method: "POST",
      body: payload,
      idempotencyKey,
    });
  },

  // QR Orders & KDS (placeholders for later phase)
  async listQrOrders(status = "pending") {
    const res = await coreRequest<PosQrOrder[] | { data?: PosQrOrder[] }>("/qr/orders", {
      query: { status },
    });
    return unwrap(res);
  },
  acceptQrOrder(id: string, idempotencyKey?: string) {
    return orderRequest(`/qr/orders/${id}/accept`, {
      method: "POST",
      body: {},
      idempotencyKey,
    });
  },
  rejectQrOrder(id: string, reason?: string, idempotencyKey?: string) {
    return coreRequest<void>(`/qr/orders/${id}/reject`, {
      method: "POST",
      body: reason ? { reason } : {},
      idempotencyKey,
    });
  },
  async listQrRequests() {
    const res = await coreRequest<PosQrRequest[] | { data?: PosQrRequest[] }>("/qr/requests");
    return unwrap(res);
  },
  resolveQrRequest(id: string, idempotencyKey?: string) {
    // "The call is answered". (`/seen` is the earlier "I am coming" step.)
    return coreRequest<void>(`/qr/requests/${id}/done`, {
      method: "POST",
      body: {},
      idempotencyKey,
    });
  },
  async getKdsQueue(station?: string) {
    const res = await coreRequest<PosKdsTicket[] | { data?: PosKdsTicket[] }>("/kds/queue", {
      query: station ? { station } : undefined,
    });
    return unwrap(res);
  },
  kdsAction(
    payload: {
      ticket_id: string;
      action: "start" | "ready" | "recall" | "serve" | "hold" | "fire" | "rush";
    },
    idempotencyKey?: string
  ) {
    return coreRequest<void>("/kds/actions", {
      method: "POST",
      body: payload,
      idempotencyKey,
    });
  },
  createStreamTicket() {
    return coreRequest<{ ticket: string; stream_url?: string }>("/kds/stream-ticket", {
      method: "POST",
    });
  },
};
