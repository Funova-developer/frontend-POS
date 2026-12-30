import { coreBlob, coreRequest } from "../coreApiClient";
import type { Row } from "../autoView";

/** Day close and Z-reports, reports and alerts, payments, Tally export and the payment methods of an outlet. Every call is for one outlet. */
export type Blocker = "DAY_LATER_CLOSED" | "DAY_EARLIER_OPEN" | "SHIFTS_OPEN" | "ORDERS_OPEN" | "VARIANCE_REASON_REQUIRED" | "TERMINALS_PENDING";

export interface DayDoc {
  business_date: string;
  state: "open" | "pending_sync" | "final";
  day_close: { id: string; forced: boolean; closed_by_name: string | null; closed_at: string | null; reopen_reason: string | null } | null;
  blockers: Blocker[];
  unclosed_days: string[];
  open_shifts: Row[];
  open_orders: Row[];
  pending_terminals: Row[];
  carried_forward: Row[];
  adjustments: Row[];
  report: Row;
  extras: Row | null;
  z: { z_no: number; revision: number; hash_valid: boolean } | null;
}

export interface XReport { business_date: string; generated_at: string; report: Row & { shifts: Row[] }; extras: Row | null }
export interface Paged { data: Row[]; meta: { page: number; limit: number; total: number } }
export interface ReportInfo { key: string; label: string; allowed: boolean }
export interface AlertRule { kind: string; label?: string; unit?: string; threshold: number; is_active: boolean; snoozed_until?: string | null }

export function insightsApi(outletId: string) {
  const get = <T>(path: string, query?: Record<string, unknown>) => coreRequest<T>(path, { outletId, query });
  const send = <T>(path: string, body: unknown, method: "POST" | "PUT" = "POST") => coreRequest<T>(path, { outletId, method, body });
  const file = (path: string, query?: Record<string, unknown>) => coreBlob(path, { outletId, query });
  return {
    xReport: (shift_id?: string) => get<XReport>("/reports/x", { shift_id }),
    days: (page = 1) => get<Paged>("/day-close", { page, limit: 20 }),
    day: (date: string) => get<DayDoc>(`/day-close/${date}`),
    closeDay: (b: { business_date: string; open_orders: "block" | "carry_forward"; variance_reason?: string }) => send<unknown>("/day-close", b),
    forceClose: (id: string, b: { reason: string; open_orders: "block" | "carry_forward"; variance_reason?: string }) => send<unknown>(`/day-close/${id}/force`, b),
    reopenDay: (id: string, reason: string) => send<unknown>(`/day-close/${id}/reopen`, { reason }),
    printDay: (date: string) => send<unknown>(`/day-close/${date}/print`, {}),
    exportDay: (date: string, format: string) => file(`/day-close/${date}/export`, { format }),

    reportList: () => get<{ data: ReportInfo[] }>("/reports/list"),
    report: (name: string, query: Record<string, unknown>) => get<Row>(`/reports/${name}`, query),
    exportReport: (query: Record<string, unknown>) => file("/reports/export", query),
    live: () => get<Row>("/dashboard/live"),
    rollup: () => get<{ totals: Row; outlets: Row[] }>("/dashboard/rollup", { outlets: "all" }),
    alerts: (page = 1) => get<Paged>("/alerts", { page, limit: 20 }),
    seeAlert: (id: string) => send<unknown>(`/alerts/${id}/seen`, {}),
    alertRules: () => get<{ data: AlertRule[] }>("/alerts/rules"),
    saveRule: (kind: string, b: { threshold: number; is_active: boolean }) => send<unknown>(`/alerts/rules/${kind}`, b, "PUT"),
    snoozeRule: (kind: string, hours: number) => send<unknown>(`/alerts/rules/${kind}/snooze`, { hours }),

    payments: (q: Record<string, unknown>) => get<Paged>("/payments", q),
    duplicates: (q: Record<string, unknown>) => get<Row>("/payments/duplicates", q),
    unapplied: () => get<{ data: Row[] }>("/payments/unapplied"),
    refundUnapplied: (id: string, reason: string) => send<unknown>(`/payments/unapplied/${id}/refund`, { reason }),
    reconciliation: (date: string) => get<Row>("/payments/reconciliation", { date }),
    importSettlement: (b: { gateway: string; rows: Row[] }) => send<{ imported: number; amount_paise: number; fee_paise: number }>("/payments/settlements", b),

    exports: (page = 1) => get<Paged>("/exports", { page, limit: 20 }),
    previewTally: (b: { from: string; to: string; only_closed: boolean }) => send<Row & { ready: boolean }>("/exports/tally/preview", b),
    exportTally: (b: { from: string; to: string; only_closed: boolean }) => send<Row & { id: string; is_new: boolean }>("/exports/tally", b),
    exportVouchers: (id: string) => get<{ vouchers: Row[] }>(`/exports/${id}/vouchers`),
    exportFile: (id: string, format: string) => file(`/exports/${id}/file`, { format }),
    ledgers: () => get<{ ledgers: Record<string, string>; groups: Record<string, string> }>("/exports/mapping"),
    saveLedgers: (ledgers: Record<string, string>) => send<unknown>("/exports/mapping", { ledgers }, "PUT"),

    tillSettings: () => get<{ enabled_methods: string[] }>("/till/settings"),
    saveTillSettings: (enabled_methods: string[]) => send<{ enabled_methods: string[] }>("/till/settings", { enabled_methods }, "PUT"),
  };
}
export type InsightsApi = ReturnType<typeof insightsApi>;
