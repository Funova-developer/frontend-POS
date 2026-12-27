import { coreRequest } from "../coreApiClient";
import { newUuid } from "./posTypes";
import type { ConsentRow, Paged } from "./crmApi";

/** The customer book: the list with numbers, labels, delete and restore, pay-later accounts, consent, data export and offers. */

export const SEGMENTS = ["new", "regular", "lapsed", "never", "due", "birthday", "points"] as const;
export type SegmentKey = (typeof SEGMENTS)[number];
export const SORTS = ["name", "recent", "spend", "visits", "points", "due", "newest"] as const;
export type SortKey = (typeof SORTS)[number];

export interface CustomerRow {
  id: string; name: string; phone: string | null; email: string | null; address: string | null; tax_number: string | null; notes: string | null;
  loyalty_points: number; tags: string[]; date_of_birth: string | null; created_at: string; deleted_at: string | null;
  visits: number; spend_paise: number; last_visit_at: string | null;
  /** What the customer owes on account. `null` when udhaar is switched off: then show no such column. */
  credit_due_paise: number | null;
}
export interface CustomerListQuery {
  page?: number; limit?: number; search?: string; segment?: SegmentKey; tag?: string; sort?: SortKey; dir?: "asc" | "desc"; state?: "active" | "deleted";
}
export interface CustomerSummary {
  total: number; new_30d: number; active_30d: number; lapsed: number; never_billed: number; vip: number; birthdays_7d: number;
  lifetime_spend_paise: number; deleted: number;
  /** `null` = the feature is off for this business. */
  points_outstanding: number | null; credit_due_count: number | null; credit_due_paise: number | null;
}
export interface TagCount { tag: string; customers: number }
export interface DeleteResult { removed: number; hidden: number }
export interface CreditAccount { customer_id: string; limit_paise: number; balance_paise: number; available_paise: number; is_active: boolean }
export interface CreditEntry {
  id: string; kind: "charge" | "payment" | "reversal" | "merge"; amount_paise: number; balance_after_paise: number; order_id: string | null;
  method: string | null; reference: string | null; note: string | null; created_by_name: string | null; created_at: string;
}
export interface ConsentBody { purpose: "transactional" | "marketing"; channel: "sms" | "whatsapp" | "email"; given: boolean; source: string; notice_language?: "en" | "hi" }
export interface CampaignBody {
  name: string; channel: "whatsapp" | "sms" | "email"; language: "en" | "hi"; text: string; dry_run: boolean;
  segment: { customer_ids?: string[]; tag?: string; not_seen_for_days?: number; birthday_month?: number; min_visits?: number };
}
export interface CampaignResult { campaign_id: string | null; matched: number; agreed: number; queued: number }

export const customerBookApi = {
  list: (q: CustomerListQuery) => coreRequest<Paged<CustomerRow>>("/customers", { query: { ...q } }),
  summary: () => coreRequest<CustomerSummary>("/customers/summary"),
  tags: () => coreRequest<{ data: TagCount[] }>("/customers/tags").then((r) => r.data),
  bulkTags: (ids: string[], add: string[], remove: string[]) =>
    coreRequest<{ changed: number }>("/customers/tags/bulk", { method: "POST", body: { ids, ...(add.length && { add }), ...(remove.length && { remove }) } }),
  remove: (ids: string[]) => coreRequest<DeleteResult>("/customers/delete", { method: "POST", body: { ids } }),
  restore: (id: string) => coreRequest<unknown>(`/customers/${id}/restore`, { method: "POST" }),

  credit: (id: string, page = 1, limit = 10) => coreRequest<{ account: CreditAccount } & Paged<CreditEntry>>(`/customers/${id}/credit`, { query: { page, limit } }),
  setCredit: (id: string, limit_paise: number, is_active: boolean) => coreRequest<CreditAccount>(`/customers/${id}/credit`, { method: "PUT", body: { limit_paise, is_active } }),
  payCredit: (id: string, body: { amount_paise: number; method: "cash" | "card" | "upi" | "other"; reference?: string; note?: string }) =>
    coreRequest<CreditEntry>(`/customers/${id}/credit/payments`, { method: "POST", body, idempotencyKey: newUuid() }),

  consents: (id: string) => coreRequest<{ consents: ConsentRow[] }>(`/customers/${id}/consents`),
  setConsent: (id: string, body: ConsentBody) => coreRequest<{ consents: ConsentRow[] }>(`/customers/${id}/consents`, { method: "POST", body }),
  exportData: (id: string) => coreRequest<unknown>(`/customers/${id}/export`),
  erase: (id: string, reason: string) => coreRequest<unknown>(`/customers/${id}/erase`, { method: "POST", body: { reason } }),
  merge: (intoId: string, fromId: string) => coreRequest<unknown>(`/customers/${intoId}/merge`, { method: "POST", body: { from_id: fromId } }),

  campaign: (body: CampaignBody) => coreRequest<CampaignResult>("/notify/campaigns", { method: "POST", body, idempotencyKey: body.dry_run ? undefined : newUuid() }),
};
