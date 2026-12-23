import { z } from 'zod';

export const CONNECTIONS = ['lan', 'usb', 'system', 'bluetooth', 'serial'] as const;
export type Connection = (typeof CONNECTIONS)[number];
export const FORMATS = ['escpos', 'tspl', 'zpl', 'pdf', 'png'] as const;
export type Format = (typeof FORMATS)[number];
import type { PrinterStatus } from './status.ts';
export { PRINTER_STATUSES, type PrinterStatus } from './status.ts';

/** A printer as the server describes it inside a job (what is needed to print the job). */
export const jobPrinterSchema = z.object({
  id: z.string(), name: z.string(), role: z.string(), command_set: z.string(), connection: z.enum(CONNECTIONS), address: z.string().nullable(),
  paper: z.string(), dpi: z.number(), has_drawer: z.boolean().optional(),
});
export type JobPrinter = z.infer<typeof jobPrinterSchema>;

export const printJobSchema = z.object({
  id: z.string(), kind: z.string(), title: z.string(), station_code: z.string().nullable(), order_id: z.string().nullable(), copies: z.number().int().min(1).max(10),
  attempt: z.number(), max_attempts: z.number(), format: z.enum(FORMATS), render_mode: z.string(), size_bytes: z.number(), sha256: z.string(), data_base64: z.string(),
  lease_seconds: z.number(), printer: jobPrinterSchema,
});
export type PrintJob = z.infer<typeof printJobSchema>;

/** A printer of this outlet (the list the hub keeps an eye on). */
export const printerViewSchema = z.object({
  id: z.string(), name: z.string(), role: z.string(), model_id: z.string().nullable().optional(), command_set: z.string(), paper: z.string(), dpi: z.number(),
  connection: z.enum(CONNECTIONS), address: z.string().nullable(), host_device_id: z.string().nullable(), has_drawer: z.boolean(), drawer_pin: z.number(),
  cut: z.enum(['full', 'partial', 'none']).optional(), is_active: z.boolean(), status: z.string(), status_detail: z.string().nullable().optional(), characters_per_line: z.number().optional(),
});
export type PrinterView = z.infer<typeof printerViewSchema>;

export type Probe = { status: PrinterStatus; detail?: string };

/** One thing a transport can send a job to. */
export interface PrinterTransport {
  /** Sends the bytes (or the file) and returns when the printer has taken them. Throws PrintError. */
  send(printer: JobPrinter, data: Buffer, format: Format, opts: { copies: number; title: string }): Promise<void>;
  /** How the printer is right now, without printing anything. Never throws. */
  probe(printer: JobPrinter): Promise<Probe>;
}

/** Something found on this computer that could be a printer (shown to the manager, and sent to the server). */
export interface Discovered {
  name: string; connection: Connection; address: string | null; vendor_id?: string | null; product_id?: string | null; model_guess?: string | null; is_default?: boolean;
}
