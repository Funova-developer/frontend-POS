import { coreBlob, coreRequest } from "../coreApiClient";

/** GST tax invoices: the business's registrations (GSTINs), its clients, and the invoices and credit notes. */

export type InvoiceStatus = "draft" | "issued" | "paid" | "cancelled";
export type DocType = "invoice" | "credit_note";
export type Rounding = "none" | "nearest_rupee" | "up" | "down";
export type PayMethod = "cash" | "card" | "upi" | "bank_transfer" | "cheque" | "other";
export interface Bank { account_name: string; account_number: string; ifsc: string; bank_name: string; account_type?: "current" | "savings"; upi_id?: string }

export interface Registration {
  id: string; label: string; legal_name: string; trade_name: string | null; gstin: string; pan: string; state_code: string; state: string | null;
  address_line1: string; address_line2: string | null; city: string | null; pincode: string | null; phone: string | null; email: string | null;
  bank: Bank | null; terms: string | null; is_default: boolean; is_active: boolean; has_logo: boolean; created_at: string; updated_at: string;
}
export type RegistrationBody = {
  label: string; legal_name: string; trade_name?: string | null; gstin: string; pan?: string; address_line1: string; address_line2?: string | null;
  city?: string | null; pincode?: string | null; phone?: string | null; email?: string | null; bank?: Bank | null; terms?: string | null; is_default?: boolean;
};
export interface Client {
  id: string; name: string; gstin: string | null; pan: string | null; state_code: string | null; state: string | null; address_line1: string | null;
  address_line2: string | null; city: string | null; pincode: string | null; email: string | null; phone: string | null; is_active: boolean; created_at: string; updated_at: string;
}
export type ClientBody = Partial<Omit<Client, "id" | "state" | "is_active" | "created_at" | "updated_at">> & { name: string };

export interface LineBody { description: string; hsn_sac: string; unit?: string | null; quantity: number; rate_paise: number; discount_paise?: number; gst_bp: number }
export interface InvoiceLine extends LineBody { id: string; line_no: number; discount_paise: number; taxable_paise: number; cgst_paise: number; sgst_paise: number; igst_paise: number; total_paise: number }
export interface Party { name?: string; legal_name?: string; trade_name?: string | null; gstin?: string | null; pan?: string | null; state_code?: string | null; address_line1?: string | null; address_line2?: string | null; city?: string | null; pincode?: string | null; email?: string | null; phone?: string | null }
export interface InvoicePayment { id: string; method: PayMethod; amount_paise: number; reference: string | null; paid_on: string; note: string | null; created_at: string }
export interface Totals { taxable_paise: number; cgst_paise: number; sgst_paise: number; igst_paise: number; tax_paise: number; round_off_paise: number; grand_total_paise: number }
export interface InvoiceRef { id: string; invoice_no: string | null }
export interface Invoice {
  id: string; outlet_id: string; doc_type: DocType; status: InvoiceStatus; invoice_no: string | null; invoice_date: string | null; due_date: string | null;
  reference: string | null; notes: string | null; terms: string | null; registration_id: string; client_id: string | null; seller: Party | null; buyer: Party | null;
  bank: Bank | null; place_of_supply: string | null; place_of_supply_name: string | null; is_intra_state: boolean; reverse_charge: boolean;
  rates_include_gst: boolean; rounding: Rounding; lines: InvoiceLine[]; hsn_summary: Array<{ hsn_sac: string; gst_bp: number; taxable_paise: number; cgst_paise: number; sgst_paise: number; igst_paise: number; tax_paise: number }>;
  totals: Totals; amount_in_words: string; amount_paid_paise: number; credited_paise: number; due_paise: number; is_overdue: boolean; payments: InvoicePayment[];
  original_invoice: InvoiceRef | null; replaced_by: InvoiceRef | null; corrected_from: InvoiceRef | null;
  credit_notes: Array<{ id: string; invoice_no: string | null; status: InvoiceStatus; grand_total_paise: number }>;
  cancel_reason: string | null; reason: string | null; sent_at: string | null; issued_at: string | null; version: number; created_by_name: string | null;
  created_at: string; updated_at: string;
  actions: { can_edit: boolean; can_issue: boolean; can_delete: boolean; can_pay: boolean; can_cancel: boolean; can_credit_note: boolean; can_correct: boolean };
}
export interface InvoiceRow {
  id: string; doc_type: DocType; status: InvoiceStatus; invoice_no: string | null; invoice_date: string | null; due_date: string | null; client_id: string | null;
  client_name: string | null; grand_total_paise: number; amount_paid_paise: number; due_paise: number; is_overdue: boolean; original_invoice_id: string | null;
}
export interface InvoiceList {
  data: InvoiceRow[]; meta: { page: number; limit: number; total: number; pages: number };
  totals: { billed_paise: number; paid_paise: number; credited_paise: number; outstanding_paise: number; counts: Record<InvoiceStatus, number> };
}
export interface Finding { level: "error" | "warning"; field: string; message: string }
export interface InvoiceQuery { page?: number; limit?: number; search?: string; status?: InvoiceStatus; doc_type?: DocType; client_id?: string; from?: string; to?: string; overdue?: "true" }
export interface DraftBody {
  registration_id?: string; client_id?: string; invoice_date?: string | null; due_date?: string | null; place_of_supply?: string; reverse_charge?: boolean;
  rates_include_gst?: boolean; rounding?: Rounding; reference?: string | null; notes?: string | null; terms?: string | null; lines?: LineBody[];
}

/** The draft as typed in the editor, however unfinished: the server draws it with the same template as the real invoice. */
export interface PreviewBody extends Omit<DraftBody, "lines" | "client_id"> {
  client_id?: string | null;
  lines: { description?: string; hsn_sac?: string; unit?: string | null; quantity?: number; rate_paise?: number; discount_paise?: number; gst_bp?: number }[];
}

export interface HsnEntry { code: string; kind: string; title: string; description: string; rate_bp: number | null; rate_note?: string; used_for: string[] }

export const makeInvoicingApi = (outletId: string | null) => ({
  registrations: () => coreRequest<{ data: Registration[] } | Registration[]>("/invoicing/registrations", { outletId, query: { limit: 100 } }),
  addRegistration: (b: RegistrationBody) => coreRequest<Registration>("/invoicing/registrations", { outletId, method: "POST", body: b }),
  setLogo: (id: string, dataBase64: string) => coreRequest<Registration>(`/invoicing/registrations/${id}/logo`, { outletId, method: "PUT", body: { data_base64: dataBase64 } }),
  removeLogo: (id: string) => coreRequest<Registration>(`/invoicing/registrations/${id}/logo`, { outletId, method: "DELETE" }),
  logo: (id: string) => coreBlob(`/invoicing/registrations/${id}/logo`, { outletId }),
  editRegistration: (id: string, b: Partial<RegistrationBody> & { is_active?: boolean }) => coreRequest<Registration>(`/invoicing/registrations/${id}`, { outletId, method: "PATCH", body: b }),
  clients: (q: { search?: string; limit?: number } = {}) => coreRequest<{ data: Client[] } | Client[]>("/invoicing/clients", { outletId, query: { limit: 100, ...q } }),
  addClient: (b: ClientBody) => coreRequest<Client>("/invoicing/clients", { outletId, method: "POST", body: b }),
  editClient: (id: string, b: Partial<ClientBody> & { is_active?: boolean }) => coreRequest<Client>(`/invoicing/clients/${id}`, { outletId, method: "PATCH", body: b }),
  list: (q: InvoiceQuery) => coreRequest<InvoiceList>("/invoicing/invoices", { outletId, query: q as Record<string, unknown> }),
  get: (id: string) => coreRequest<Invoice>(`/invoicing/invoices/${id}`, { outletId }),
  create: (b: DraftBody & { client_id: string; lines: LineBody[] }) => coreRequest<Invoice>("/invoicing/invoices", { outletId, method: "POST", body: b }),
  save: (id: string, b: DraftBody, expected_version: number) => coreRequest<Invoice>(`/invoicing/invoices/${id}`, { outletId, method: "PATCH", body: { ...b, expected_version } }),
  remove: (id: string) => coreRequest<unknown>(`/invoicing/invoices/${id}`, { outletId, method: "DELETE" }),
  review: (id: string) => coreRequest<{ can_issue: boolean; findings: Finding[] }>(`/invoicing/invoices/${id}/review`, { outletId }),
  issue: (id: string, expected_version: number, confirm_warnings: boolean) => coreRequest<Invoice>(`/invoicing/invoices/${id}/issue`, { outletId, method: "POST", body: { expected_version, confirm_warnings } }),
  pay: (id: string, b: { amount_paise: number; method: PayMethod; reference?: string; paid_on?: string; note?: string }) => coreRequest<Invoice>(`/invoicing/invoices/${id}/payments`, { outletId, method: "POST", body: b }),
  removePayment: (id: string, paymentId: string) => coreRequest<Invoice>(`/invoicing/invoices/${id}/payments/${paymentId}`, { outletId, method: "DELETE" }),
  cancel: (id: string, reason: string) => coreRequest<Invoice>(`/invoicing/invoices/${id}/cancel`, { outletId, method: "POST", body: { reason } }),
  creditNote: (id: string, b: { reason: string; invoice_date?: string; lines?: LineBody[] }) => coreRequest<Invoice>(`/invoicing/invoices/${id}/credit-note`, { outletId, method: "POST", body: b }),
  correct: (id: string) => coreRequest<Invoice>(`/invoicing/invoices/${id}/correct`, { outletId, method: "POST", body: {} }),
  send: (id: string, b: { channel: "email" | "whatsapp" | "link"; to?: string; message?: string }) => coreRequest<{ status: string; channel: string; to: string | null; document_url: string }>(`/invoicing/invoices/${id}/send`, { outletId, method: "POST", body: b }),
  preview: (b: PreviewBody) => coreBlob("/invoicing/invoices/preview", { outletId, method: "POST", body: b }),
  hsn: (search = "") => coreRequest<{ verified_on: string; disclaimer: string; data: HsnEntry[] }>("/documents/catalog/hsn", { outletId, query: search ? { search } : {} }),
  document: (id: string, format: "pdf" | "png" | "html", mark?: { text?: string; logo?: boolean }) => coreBlob(`/invoicing/invoices/${id}/document`, { outletId, query: { format, ...(mark?.text?.trim() ? { watermark: mark.text.trim() } : mark?.logo ? { watermark_logo: "true" } : {}) } }),
});
export type InvoicingApi = ReturnType<typeof makeInvoicingApi>;
export const listOf = <T,>(r: { data: T[] } | T[]): T[] => (Array.isArray(r) ? r : r.data);
