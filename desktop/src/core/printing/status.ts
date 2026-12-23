export const PRINTER_STATUSES = ['unknown', 'online', 'offline', 'paper_out', 'paper_low', 'cover_open', 'error'] as const;
export type PrinterStatus = (typeof PRINTER_STATUSES)[number];
