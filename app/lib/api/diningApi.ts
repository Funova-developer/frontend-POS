import { coreRequest } from "../coreApiClient";

/** Floors and tables of one outlet (`/dining/*`) and the outlet's settings and bill-number series (`/outlet/*`). Every call is for one outlet. */

export type TableShape = "square" | "rectangle" | "round";
export type TableStatus = "free" | "occupied" | "billed" | "blocked" | "inactive";

export interface Floor { id: string; name: string; sort_order: number; canvas_width: number; canvas_height: number; is_active: boolean; table_count: number }
export interface TableSeating {
  order_id: string; order_no: number | null; covers: number | null; total_paise: number; item_count: number; unsent_count: number; minutes_open: number;
  captain_name: string | null; opened_at: string | null; seated_at: string | null; last_activity_at: string | null;
  /** The other tables of the same order (a party sitting at more than one table). */
  shared_with: { table_id: string; name: string }[];
}
export interface DiningTable {
  id: string; floor_id: string; floor_name: string; name: string; seats: number; shape: TableShape; sort_order: number;
  is_active: boolean; is_blocked: boolean; blocked_reason: string | null; status: TableStatus;
  seating: TableSeating | null;
}

export interface OutletSettings {
  legal_name: string | null; trade_name: string | null; address_line1: string | null; address_line2: string | null; city: string | null;
  state_code: string | null; pincode: string | null; phone: string | null; email: string | null;
  tax_mode: "regular" | "composition" | "unregistered"; gstin: string | null; composition_rate_bp: number;
  fssai_number: string | null; show_fssai_on_bill: boolean; prices_include_tax: boolean;
  tax_display: "per_item" | "inclusive" | "exclusive"; service_charge_enabled: boolean; service_charge_bp: number;
  rounding_mode: "none" | "nearest_rupee" | "up" | "down"; timezone: string; business_day_cutoff: string; offline_window_hours: number;
  bill_header: string | null; bill_footer: string | null; show_logo: boolean; logo_media_id: string | null;
  paper_width_mm: number; bill_language: "en" | "hi" | "bilingual";
}
export interface OutletSettingsResponse {
  outlet_id: string; version: number; updated_by: string | null; settings: OutletSettings;
  derived: { bill_title: string; charges_gst_to_guest: boolean; state_name: string | null; financial_year: string; business_date_now: string; warnings: { field: string; message: string }[] };
}
export interface InvoiceSeries { id: string; terminal_id: string | null; code: string; label: string | null; is_active: boolean; retired_at: string | null; scope: "terminal" | "outlet"; financial_year?: string; last_number?: number; next_example?: string }

export const diningApi = {
  listFloors: (outletId: string) => coreRequest<Floor[]>("/dining/floors", { outletId, query: { include_inactive: "true" } }),
  createFloor: (outletId: string, body: { name: string; sort_order?: number }) => coreRequest<Floor>("/dining/floors", { method: "POST", outletId, body }),
  updateFloor: (outletId: string, id: string, body: { name?: string; sort_order?: number; is_active?: boolean }) =>
    coreRequest<Floor>(`/dining/floors/${id}`, { method: "PATCH", outletId, body }),
  listTables: (outletId: string) => coreRequest<DiningTable[]>("/dining/tables", { outletId, query: { include_inactive: "true" } }),
  createTable: (outletId: string, body: { floor_id: string; name: string; seats?: number; shape?: TableShape }) =>
    coreRequest<DiningTable>("/dining/tables", { method: "POST", outletId, body }),
  createTablesBulk: (outletId: string, body: { floor_id: string; prefix?: string; from?: number; count: number; seats?: number; shape?: TableShape }) =>
    coreRequest<DiningTable[]>("/dining/tables/bulk", { method: "POST", outletId, body }),
  updateTable: (outletId: string, id: string, body: { name?: string; seats?: number; shape?: TableShape; floor_id?: string; is_active?: boolean }) =>
    coreRequest<DiningTable>(`/dining/tables/${id}`, { method: "PATCH", outletId, body }),
  /** Removes unused tables for good; a table with history is switched off instead. */
  deleteTables: (outletId: string, ids: string[]) =>
    coreRequest<{ deleted: { id: string; name: string }[]; switched_off: { id: string; name: string }[] }>("/dining/tables/delete", { method: "POST", outletId, body: { ids } }),
  blockTable: (outletId: string, id: string, reason: string) => coreRequest<DiningTable>(`/dining/tables/${id}/block`, { method: "POST", outletId, body: { reason } }),
  unblockTable: (outletId: string, id: string) => coreRequest<DiningTable>(`/dining/tables/${id}/unblock`, { method: "POST", outletId, body: {} }),

  getSettings: (outletId: string) => coreRequest<OutletSettingsResponse>("/outlet/settings", { outletId }),
  saveSettings: (outletId: string, body: Partial<OutletSettings> & { expected_version: number; note?: string }) =>
    coreRequest<OutletSettingsResponse>("/outlet/settings", { method: "PATCH", outletId, body }),
  listSeries: (outletId: string) => coreRequest<InvoiceSeries[]>("/outlet/invoice-series", { outletId }),
  createSeries: (outletId: string, body: { code: string; label?: string; terminal_id?: string }) =>
    coreRequest<InvoiceSeries>("/outlet/invoice-series", { method: "POST", outletId, body }),
  retireSeries: (outletId: string, id: string) => coreRequest<InvoiceSeries>(`/outlet/invoice-series/${id}`, { method: "PATCH", outletId, body: { is_active: false } }),
};
