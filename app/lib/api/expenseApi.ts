import { coreBlob, coreRequest, coreUpload } from "../coreApiClient";
import type { Entry, Paged } from "./cashApi";

/**
 * What the business spends. Money is whole paise. A cash expense (safe, petty box, counter drawer) also moves the cash book, and the two stay linked.
 * Nothing is ever deleted: a mistake is corrected (same day) or cancelled, and every change is kept in the history.
 */

export type PaidFrom = "main" | "petty" | "drawer" | "upi" | "card" | "bank" | "other";
export type BillType = "gst" | "non_gst" | "none";
export type ExpenseStatus = "posted" | "voided";

export interface Category {
  id: string; name: string; group_name: string | null; scope: "outlet" | "business"; outlet_id: string | null; outlet_name: string | null;
  is_active: boolean; sort: number; used: number; can_edit: boolean;
}
export interface Suggestion { key: string; name: string; group_name: string; already_added: boolean }
export interface SeedResult { added: number; skipped: number; categories: Category[] }

export interface Expense {
  id: string; expense_no: number; label: string; expense_date: string; category_id: string; category_name: string | null; amount_paise: number; description: string; paid_to: string | null;
  paid_from: PaidFrom; paid_from_label: string; shift_id: string | null; reference: string | null; bill_type: BillType; bill_label: string; bill_number: string | null; bill_date: string | null;
  vendor_gstin: string | null; gst_rate_bp: number | null; taxable_paise: number | null; cgst_paise: number | null; sgst_paise: number | null; igst_paise: number | null; itc_claim: boolean | null;
  status: ExpenseStatus; revision: number; void_reason: string | null; voided_at: string | null; voided_by_name: string | null; created_by_name: string | null; created_at: string;
  updated_by_name: string | null; updated_at: string; files_count: number; counter_name: string | null; gst_incomplete: boolean;
}
export interface BillFile { id: string; content_type: string; size_bytes: number; created_at: string; url: string }
export interface HistoryRow { n: number; action: "created" | "edited" | "voided" | "file_added"; reason: string | null; changes: Record<string, [unknown, unknown]>; by_name: string | null; at: string }
export interface DrawerEntry { id: string; kind: string; amount_paise: number; reason: string; by_name: string | null; at: string }
export interface ExpenseDetail extends Expense {
  can: { edit: boolean; void: boolean; add_files: boolean; same_day: boolean };
  files: BillFile[]; history: HistoryRow[]; cash_entries: Entry[]; drawer_entries: DrawerEntry[];
}
export interface ExpensePage { data: Expense[]; meta: Paged<Expense>["meta"] & { total_amount_paise: number } }

export interface ListQuery {
  page?: number; limit?: number; from?: string; to?: string; category_id?: string; bill_type?: BillType; paid_from?: PaidFrom; status?: ExpenseStatus; q?: string;
}
export interface Tally { count: number; amount_paise: number }
export interface Summary {
  from: string | null; to: string | null; count: number; total_paise: number;
  by_category: Array<Tally & { category: string }>; by_paid_from: Array<Tally & { paid_from: PaidFrom; label: string }>; by_bill_type: Array<Tally & { bill_type: BillType; label: string }>;
  by_day: Array<Tally & { date: string }>; gst: { taxable_paise: number; cgst_paise: number; sgst_paise: number; igst_paise: number }; no_bill: Tally; voided: Tally;
}

/** What the form sends for a new expense. */
export interface ExpenseIn {
  category_id: string; amount_paise: number; description: string; paid_to?: string; paid_from: PaidFrom; shift_id?: string; reference?: string; bill_type: BillType;
  bill_number?: string; bill_date?: string; vendor_gstin?: string; gst_rate_bp?: number; interstate?: boolean; taxable_paise?: number; cgst_paise?: number; sgst_paise?: number; igst_paise?: number;
  expense_date?: string;
}
/** A correction sends only what changed, plus why, plus the revision that was on screen. */
export type ExpenseEdit = Partial<ExpenseIn> & { reason: string; expected_revision: number };

export const makeExpenseApi = (outletId: string | null) => {
  const o = { outletId };
  return {
    list: (q: ListQuery = {}) => coreRequest<ExpensePage>("/expenses", { ...o, query: { limit: 30, ...q } }),
    get: (id: string) => coreRequest<ExpenseDetail>(`/expenses/${id}`, o),
    create: (b: ExpenseIn, key: string) => coreRequest<ExpenseDetail>("/expenses", { ...o, method: "POST", body: { ...b, idempotency_key: key }, idempotencyKey: key }),
    edit: (id: string, b: ExpenseEdit) => coreRequest<ExpenseDetail>(`/expenses/${id}`, { ...o, method: "PATCH", body: b }),
    cancel: (id: string, reason: string, expectedRevision: number) => coreRequest<ExpenseDetail>(`/expenses/${id}/void`, { ...o, method: "POST", body: { reason, expected_revision: expectedRevision } }),
    addFile: (id: string, file: Blob, name: string) => coreUpload<ExpenseDetail>(`/expenses/${id}/files`, file, { ...o, name }),
    openFile: (url: string) => coreBlob(url, o),
    summary: (q: { from?: string; to?: string } = {}) => coreRequest<Summary>("/expenses/summary", { ...o, query: q }),
    exportCsv: (q: { from?: string; to?: string; register: "all" | "gst" }) => coreBlob("/expenses/export", { ...o, query: q }),
    categories: (q: { include_inactive?: boolean; all?: boolean } = {}) => coreRequest<Category[]>("/expenses/categories", { ...o, query: { include_inactive: q.include_inactive ? "true" : undefined, all: q.all ? "true" : undefined } }),
    addCategory: (b: { name: string; group_name?: string; scope: "outlet" | "business" }) => coreRequest<Category>("/expenses/categories", { ...o, method: "POST", body: b }),
    deleteCategory: (id: string) => coreRequest<{ id: string; deleted: true }>(`/expenses/categories/${id}`, { ...o, method: "DELETE" }),
    editCategory: (id: string, b: { name?: string; group_name?: string | null; is_active?: boolean; sort?: number }) => coreRequest<Category>(`/expenses/categories/${id}`, { ...o, method: "PATCH", body: b }),
    suggestions: (scope: "outlet" | "business") => coreRequest<Suggestion[]>("/expenses/category-suggestions", { ...o, query: { scope } }),
    seed: (scope: "outlet" | "business", keys?: string[]) => coreRequest<SeedResult>("/expenses/categories/seed", { ...o, method: "POST", body: { scope, ...(keys ? { keys } : {}) } }),
  };
};
export type ExpenseApi = ReturnType<typeof makeExpenseApi>;
