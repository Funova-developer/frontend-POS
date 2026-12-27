import { coreRequest } from "../coreApiClient";
import { newUuid } from "./posTypes";
import type { PaymentMethod, PosApproval, PosCustomer, PosOrder } from "./posTypes";
import { normalizeOrder } from "./orderModel.ts";

/**
 * Everything a person does to an order after it is taken: move it, join or split it, take a deposit,
 * give money back, cancel or void it. Each call answers with the order as the screens read it.
 * A call that needs a manager's yes fails with code APPROVAL_REQUIRED; ask with `approvalsApi.ask`,
 * wait for the answer and call again with `approval_id`.
 */

const post = async (path: string, body: unknown, key = newUuid()): Promise<PosOrder> =>
  normalizeOrder(await coreRequest<unknown>(path, { method: "POST", body, idempotencyKey: key }));

export interface SplitPart {
  label?: string;
  lines: Array<{ item_id: string; quantity: number }>;
}
export interface SplitResult {
  /** The original order, with what is left on it. */
  order: PosOrder;
  /** The new bills, in the order they were asked for. */
  parts: PosOrder[];
}

export interface MoveItemsResult {
  from: PosOrder;
  to: PosOrder;
}

export const orderToolsApi = {
  /** Cuts lines into bills of their own (own bill number, own payments). The original keeps the rest. */
  async split(orderId: string, parts: SplitPart[]): Promise<SplitResult> {
    const res = await coreRequest<{ order: unknown; parts: unknown[] }>(`/orders/${orderId}/split`, {
      method: "POST",
      body: { parts },
      idempotencyKey: newUuid(),
    });
    return { order: normalizeOrder(res.order), parts: (res.parts ?? []).map(normalizeOrder) };
  },

  transferTable: (orderId: string, toTableId: string, fromTableId?: string) =>
    post(`/orders/${orderId}/transfer-table`, { to_table_id: toTableId, ...(fromTableId ? { from_table_id: fromTableId } : {}) }),

  addTable: (orderId: string, tableId: string) => post(`/orders/${orderId}/tables`, { table_id: tableId }),

  async removeTable(orderId: string, tableId: string): Promise<PosOrder> {
    return normalizeOrder(
      await coreRequest<unknown>(`/orders/${orderId}/tables/${tableId}`, { method: "DELETE", idempotencyKey: newUuid() })
    );
  },

  async moveItems(orderId: string, itemIds: string[], target: { toOrderId?: string; toTableId?: string }): Promise<MoveItemsResult> {
    const res = await coreRequest<{ from: unknown; to: unknown }>(`/orders/${orderId}/move-items`, {
      method: "POST",
      body: {
        item_ids: itemIds,
        ...(target.toOrderId ? { to_order_id: target.toOrderId } : {}),
        ...(target.toTableId ? { to_table_id: target.toTableId } : {}),
      },
      idempotencyKey: newUuid(),
    });
    return { from: normalizeOrder(res.from), to: normalizeOrder(res.to) };
  },

  merge: (intoOrderId: string, fromOrderId: string) => post(`/orders/${intoOrderId}/merge`, { from_order_id: fromOrderId }),

  advance: (orderId: string, body: { method: PaymentMethod; amount_paise: number; reference?: string; register_id?: string }) =>
    post(`/orders/${orderId}/advance`, { id: newUuid(), ...body }),

  refund: (
    orderId: string,
    body: { amount_paise: number; method: PaymentMethod; reason: string; register_id?: string; payment_id?: string; approval_id?: string }
  ) => post(`/orders/${orderId}/refund`, body),

  voidOrder: (orderId: string, reason: string) => post(`/orders/${orderId}/void`, { reason }),

  cancelOrder: (orderId: string, reason: string, approvalId?: string) =>
    post(`/orders/${orderId}/cancel`, { reason, ...(approvalId ? { approval_id: approvalId } : {}) }),

  cancelBill: (orderId: string, reason: string, approvalId?: string) =>
    post(`/orders/${orderId}/cancel-bill`, { reason, ...(approvalId ? { approval_id: approvalId } : {}) }),

  reopen: (orderId: string, reason: string, approvalId?: string) =>
    post(`/orders/${orderId}/reopen`, { reason, ...(approvalId ? { approval_id: approvalId } : {}) }),

  async markPrinted(orderId: string, copies = 1): Promise<PosOrder> {
    return post(`/orders/${orderId}/print`, { copies });
  },

  /** Guests, note or customer of an open order. */
  async patch(orderId: string, body: { covers?: number | null; note?: string | null; customer_id?: string | null }): Promise<PosOrder> {
    return normalizeOrder(await coreRequest<unknown>(`/orders/${orderId}`, { method: "PATCH", body, idempotencyKey: newUuid() }));
  },
};

export const approvalsApi = {
  ask: (body: { action: string; subject_id: string; reason: string; payload?: Record<string, unknown> }) =>
    coreRequest<PosApproval>("/approvals", {
      method: "POST",
      body: { subject_type: "order", ...body },
      idempotencyKey: newUuid(),
    }),
  get: (id: string) => coreRequest<PosApproval>(`/approvals/${id}`),
  withdraw: (id: string) => coreRequest<unknown>(`/approvals/${id}/cancel`, { method: "POST", idempotencyKey: newUuid() }),
};

export interface CustomerInput {
  name?: string;
  phone?: string | null;
  email?: string | null;
  address?: string;
  tax_number?: string;
  notes?: string;
  date_of_birth?: string | null;
  tags?: string[];
}

export interface CustomerFull extends PosCustomer {
  email?: string | null;
  address?: string | null;
  tax_number?: string | null;
  notes?: string | null;
  loyalty_points?: number;
  created_at?: string;
  date_of_birth?: string | null;
  tags?: string[];
  deleted_at?: string | null;
}

export const customersApi = {
  async list(query: { search?: string; page?: number; limit?: number }) {
    const res = await coreRequest<{ data?: CustomerFull[]; meta?: { total: number; page: number; limit: number; pages: number } } | CustomerFull[]>(
      "/customers",
      { query }
    );
    if (Array.isArray(res)) return { data: res, meta: { total: res.length, page: 1, limit: res.length, pages: 1 } };
    return { data: res.data ?? [], meta: res.meta ?? { total: (res.data ?? []).length, page: 1, limit: 20, pages: 1 } };
  },
  get: (id: string) => coreRequest<CustomerFull>(`/customers/${id}`),
  create: (body: CustomerInput) =>
    coreRequest<CustomerFull>("/customers", { method: "POST", body, idempotencyKey: newUuid() }),
  update: (id: string, body: CustomerInput) => coreRequest<CustomerFull>(`/customers/${id}`, { method: "PATCH", body }),
};
