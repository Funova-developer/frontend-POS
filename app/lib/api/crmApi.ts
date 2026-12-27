import { coreRequest } from "../coreApiClient";
import { newUuid } from "./posTypes";

/**
 * Customers CRM: a guest's profile and history, loyalty points and coupons.
 * Loyalty and coupons are switched on per business plan; when one is off the server answers
 * FEATURE_OFF and the screens hide that part (see useFeatures).
 */

export interface Tier { name: string; min_spend_paise: number; earn_multiplier_bp: number }
export interface LoyaltySettings {
  version: number;
  points_per_100_rupees: number;
  point_value_paise: number;
  min_redeem_points: number;
  max_redeem_percent: number;
  tiers: Tier[];
  /** generic: the business-wide rules | outlet: this outlet has rules of its own. */
  scope: "generic" | "outlet";
  /** The outlet these rules belong to; null for the business-wide rules. For an outlet that follows the business rules it is the outlet asked for. */
  outlet_id: string | null;
  /** The caller may change these (for an outlet that follows the business rules: may give it rules of its own). */
  can_edit: boolean;
}
export type LoyaltyRules = Omit<LoyaltySettings, "version" | "scope" | "outlet_id" | "can_edit">;
export interface CustomerOrderRow {
  id: string; order_no: number; bill_number: string | null; order_type: string; status: string; outlet_id: string;
  item_count: number; grand_total_paise: number; refunded_paise: number; discount_total_paise: number;
  ordered_at: string; completed_at: string | null;
}
export interface CustomerProfile {
  customer: {
    id: string; name: string; phone: string | null; email: string | null; address: string | null; tax_number: string | null; notes: string | null; loyalty_points: number;
    tags: string[]; date_of_birth: string | null; deleted_at: string | null; erased_at: string | null; created_at: string;
  };
  stats: { visits: number; spend_paise: number; average_bill_paise: number; first_visit_at: string | null; last_visit_at: string | null };
  top_items: Array<{ name: string; quantity: number; orders: number }>;
  loyalty: null | {
    points: number; point_value_paise: number; worth_paise: number;
    tier: null | { name: string; earn_multiplier_bp: number };
    next_tier: null | { name: string; to_go_paise: number };
  };
  recent_orders: CustomerOrderRow[];
  monthly_spend: Array<{ month: string; visits: number; spend_paise: number }>;
  order_mix: Array<{ order_type: string; orders: number }>;
  features: { loyalty: boolean; coupons: boolean; credit: boolean };
  credit: null | { limit_paise: number; balance_paise: number; available_paise: number; is_active: boolean };
  coupons_used: Array<{ code: string; name: string; discount_paise: number; bill_number: string | null; used_at: string }>;
  consents: ConsentRow[];
}
export interface ConsentRow { purpose: "transactional" | "marketing"; channel: "sms" | "whatsapp" | "email"; given: boolean; source: string; notice_language: string | null; at: string }
export interface Paged<T> { data: T[]; meta: { page: number; limit: number; total: number; pages: number } }
export interface LedgerRow {
  id: string; kind: "earn" | "redeem" | "adjust" | "reverse_earn" | "reverse_redeem"; points: number; balance_after: number;
  note: string | null; order_id: string | null; bill_number: string | null; created_at: string;
}
export interface Coupon {
  id: string; code: string; name: string; description: string | null; kind: "percent" | "amount"; value: number;
  max_discount_paise: number | null; min_bill_paise: number; starts_at: string | null; ends_at: string | null;
  max_uses: number | null; max_uses_per_customer: number | null; customer_id: string | null; customer_name: string | null;
  active: boolean; used_count: number; discount_given_paise: number; created_at: string;
  /** The outlets where it works. null = every outlet. */
  outlet_ids: string[] | null;
  /** The caller may change it. A coupon for every outlet is changed only by someone with coupon access for the whole business. */
  can_edit: boolean;
}
export type CouponInput = Partial<Omit<Coupon, "id" | "customer_name" | "used_count" | "discount_given_paise" | "created_at" | "can_edit">>;
export type CouponState = "all" | "active" | "off" | "ended";

export const crmApi = {
  profile: (id: string) => coreRequest<CustomerProfile>(`/customers/${id}/profile`),
  orders: (id: string, page: number, limit = 10) => coreRequest<Paged<CustomerOrderRow>>(`/customers/${id}/orders`, { query: { page, limit } }),
  ledger: (id: string, page: number, limit = 10) => coreRequest<Paged<LedgerRow> & { balance: number }>(`/customers/${id}/loyalty`, { query: { page, limit } }),
  adjustPoints: (id: string, points: number, note: string) =>
    coreRequest<{ balance: number }>(`/customers/${id}/loyalty/adjust`, { method: "POST", body: { points, note }, idempotencyKey: newUuid() }),

  /** The business-wide rules, or the rules that count at an outlet (its own if it has set them). */
  loyaltySettings: (outletId?: string) => coreRequest<LoyaltySettings>("/loyalty/settings", { query: outletId ? { outlet_id: outletId } : {} }),
  saveLoyaltySettings: (body: LoyaltyRules & { expected_version: number }) =>
    coreRequest<LoyaltySettings>("/loyalty/settings", { method: "PUT", body }),
  /** Which outlets have rules of their own. */
  loyaltyOverrides: () => coreRequest<{ data: Array<{ outlet_id: string; version: number; updated_at: string }> }>("/loyalty/overrides"),
  /** Make or change the rules of one outlet. `expected_version` is 0 the first time. */
  saveOutletLoyalty: (outletId: string, body: LoyaltyRules & { expected_version: number }) =>
    coreRequest<LoyaltySettings>(`/loyalty/outlets/${outletId}/settings`, { method: "PUT", body }),
  /** The outlet goes back to the business-wide rules. */
  dropOutletLoyalty: (outletId: string) => coreRequest<LoyaltySettings>(`/loyalty/outlets/${outletId}/settings`, { method: "DELETE" }),

  coupons: (state: CouponState = "all") => coreRequest<{ data: Coupon[] }>("/coupons", { query: state === "all" ? {} : { state } }),
  createCoupon: (body: CouponInput) => coreRequest<Coupon>("/coupons", { method: "POST", body, idempotencyKey: newUuid() }),
  changeCoupon: (id: string, body: CouponInput) => coreRequest<Coupon>(`/coupons/${id}`, { method: "PATCH", body }),
};

export interface FeatureRow { key: string; label: string; enabled: boolean }
export const featuresApi = {
  list: () => coreRequest<{ outlet_id: string | null; features: FeatureRow[] }>("/features"),
};
