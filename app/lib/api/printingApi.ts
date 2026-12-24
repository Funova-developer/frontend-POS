import { coreRequest } from "../coreApiClient";

/** The printing routes of the core API (`/printing/*`). Every call is for one outlet. */
export interface PrinterModel { id: string; make: string; model: string; paper: string; dpi: number; interface: string[]; note?: string }
export interface PaperPreset { id: string; label: string; roll_mm: number | null; printable_mm: number; kind: "thermal" | "sheet" }
export interface PrintCatalog {
  roles: { id: string; label: string; typical: string }[];
  connections: { id: string; label: string; address_hint: string }[];
  command_sets: { id: string; label: string; for: string }[];
  label_sizes: { id: string; width_mm: number; height_mm: number; for: string }[];
  printers: PrinterModel[];
  papers: PaperPreset[];
}
export interface Printer {
  id: string; version: number; name: string; role: string; model_id: string | null; command_set: string; paper: string; dpi: number;
  width_dots: number | null; chars_per_line: number | null; label_width_mm: number | null; label_height_mm: number | null;
  connection: string; address: string | null; host_device_id: string | null; mode: string; cut: string; codepage: string; supports_qr: boolean;
  has_drawer: boolean; drawer_pin: number; beep_on_kot: boolean; invert_image: boolean; is_active: boolean;
  status: string; status_detail: string | null; last_seen_at: string | null; characters_per_line: number; picture_width_dots: number | null;
}
export type PrinterInput = Partial<Pick<Printer, "name" | "role" | "model_id" | "command_set" | "paper" | "dpi" | "width_dots" | "chars_per_line" | "label_width_mm" | "label_height_mm" | "connection" | "address" | "host_device_id" | "mode" | "cut" | "codepage" | "supports_qr" | "has_drawer" | "drawer_pin" | "beep_on_kot" | "invert_image" | "is_active">>;
export interface PrintJob {
  id: string; kind: string; status: string; title: string; printer_id: string | null; printer_name: string | null; copies: number; attempts: number; max_attempts: number;
  error: string | null; error_code: string | null; created_at: string; printed_at: string | null;
}

export const printingApi = {
  catalog: (outletId: string) => coreRequest<PrintCatalog>("/printing/catalog", { outletId }),
  listPrinters: async (outletId: string) => (await coreRequest<{ data: Printer[] }>("/printing/printers", { outletId, query: { include_inactive: "true" } })).data,
  createPrinter: (outletId: string, body: PrinterInput) => coreRequest<Printer>("/printing/printers", { method: "POST", outletId, body }),
  updatePrinter: (outletId: string, id: string, body: PrinterInput & { expected_version?: number }) => coreRequest<Printer>(`/printing/printers/${id}`, { method: "PATCH", outletId, body }),
  deletePrinter: (outletId: string, id: string) => coreRequest<void>(`/printing/printers/${id}`, { method: "DELETE", outletId }),
  testPrint: (outletId: string, id: string, variant: "text" | "image" | "drawer") => coreRequest<unknown>(`/printing/printers/${id}/test`, { method: "POST", outletId, body: { variant } }),
  listJobs: async (outletId: string, status?: string) => (await coreRequest<{ data: PrintJob[] }>("/printing/jobs", { outletId, query: { page_size: 30, ...(status ? { status } : {}) } })).data,
  retryJob: (outletId: string, id: string) => coreRequest<unknown>(`/printing/jobs/${id}/retry`, { method: "POST", outletId, body: {} }),
  cancelJob: (outletId: string, id: string) => coreRequest<unknown>(`/printing/jobs/${id}/cancel`, { method: "POST", outletId, body: {} }),
};
