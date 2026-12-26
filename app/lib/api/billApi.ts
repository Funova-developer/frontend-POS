import { coreBlob, coreRequest, coreUpload } from "../coreApiClient";
import type { QrEntry } from "../billText";

/**
 * The bill of one outlet: how it looks, its logo and its QR codes. See the Swagger section "Documents".
 * Every call is for the outlet given (the branch chosen at the top of the page).
 */

export interface BillShow { [key: string]: boolean }

export interface BillStyle {
  name_size: "medium" | "large" | "huge";
  name_banner: boolean;
  header_align: "center" | "left";
  details_size: "small" | "normal";
  ids_layout: "together" | "separate";
  ids_bold: boolean;
  total_size: "normal" | "large" | "huge";
}

export interface PaperInfo { id: string; label: string; roll_mm: number | null; printable_mm: number; kind: "thermal" | "sheet" }
export interface PrinterModelInfo { id: string; make: string; model: string; paper: string; dpi: number; interface: string[]; note?: string }
export interface PrinterCatalog { papers: PaperInfo[]; printers: PrinterModelInfo[]; note?: string }

export interface BillConfig {
  paper: string;
  printer_model: string | null;
  printable_width_mm: number | null;
  font_size: "small" | "normal" | "large";
  show_logo: boolean;
  logo_size: "small" | "medium" | "large";
  logo_style: "crisp" | "shaded";
  darkness: number;
  line_spacing: "tight" | "normal" | "relaxed";
  divider: "dashed" | "solid" | "dotted" | "double";
  style: BillStyle;
  header_lines: string[];
  footer_lines: string[];
  show: BillShow;
  qr: QrEntry[];
  upi_amount: boolean;
  copies: number;
}

export interface BillDesign {
  kind: "bill";
  outlet_id: string;
  /** 0 until the outlet saves for the first time. */
  version: number;
  is_default: boolean;
  config: BillConfig;
  updated_at: string | null;
}

export interface LogoItem {
  scope: "business" | "outlet";
  width_px: number;
  height_px: number;
  size_bytes: number;
  content_type: "image/png" | "image/jpeg" | "image/webp";
  sha256: string;
  updated_at: string;
}

export interface LogoStatus {
  effective: "outlet" | "business" | "none";
  business: LogoItem | null;
  outlet: LogoItem | null;
  can_edit_business: boolean;
  can_edit_outlet: boolean;
  max_bytes: number;
  accepted_types: string[];
}

export type LogoScope = "business" | "outlet";
export type PreviewLanguage = "en" | "hi" | "bilingual";

/** What a bill looks like when the server has no style saved (or is an older version). */
export const DEFAULT_BILL_STYLE: BillStyle = {
  name_size: "large",
  name_banner: false,
  header_align: "center",
  details_size: "small",
  ids_layout: "together",
  ids_bold: false,
  total_size: "large",
};

/** Older servers send no `style`. Fill it in so the screen never breaks. */
function withStyle(d: BillDesign): BillDesign {
  return { ...d, config: { ...d.config, style: { ...DEFAULT_BILL_STYLE, ...(d.config?.style ?? {}) } } };
}

export const billApi = {
  catalog(outletId: string) {
    return coreRequest<PrinterCatalog>("/documents/catalog/printers", { outletId });
  },
  getDesign(outletId: string) {
    return coreRequest<BillDesign>("/documents/designs/bill", { outletId }).then(withStyle);
  },
  saveDesign(outletId: string, config: BillConfig, expectedVersion: number) {
    return coreRequest<BillDesign>("/documents/designs/bill", { method: "PUT", outletId, body: { config, expected_version: expectedVersion } }).then(withStyle);
  },
  /** For an outlet manager: only switch codes on or off. */
  switchQr(outletId: string, expectedVersion: number, switches: { index: number; enabled: boolean }[]) {
    return coreRequest<BillDesign>("/documents/designs/bill/qr", { method: "PATCH", outletId, body: { expected_version: expectedVersion, switches } }).then(withStyle);
  },
  /** The bill drawn by the server, for a design that is not saved yet. Returns the page as HTML. */
  async preview(outletId: string, o: { config?: BillConfig; paper?: string; language?: PreviewLanguage; tax_display: "inclusive" | "exclusive" }) {
    const res = await coreRequest<{ html: string | null }>("/documents/preview", {
      method: "POST",
      outletId,
      body: { kind: "bill", config: o.config, paper: o.paper, language: o.language, tax_display: o.tax_display, format: "html" },
    });
    return res.html ?? "";
  },
  logoStatus(outletId: string) {
    return coreRequest<LogoStatus>("/documents/logo", { outletId });
  },
  setLogo(outletId: string, scope: LogoScope, file: Blob) {
    return coreUpload<LogoStatus>(`/documents/logo?scope=${scope}`, file, { name: "logo", outletId, method: "PUT" });
  },
  removeLogo(outletId: string, scope: LogoScope) {
    return coreRequest<LogoStatus>("/documents/logo", { method: "DELETE", outletId, query: { scope } });
  },
  /** The logo as a picture. `clean` is as kept; `crisp` and `shaded` are how it prints. */
  async logoPicture(outletId: string, o: { scope: "effective" | LogoScope; style: "clean" | "crisp" | "shaded"; width: number }) {
    const { blob } = await coreBlob("/documents/logo/image", { outletId, query: o });
    return blob;
  },
};
