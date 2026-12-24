import type { ChipTone } from "../ui/StatusChip";

export const STATUS: Record<string, { label: string; tone: ChipTone }> = {
  online: { label: "Ready", tone: "success" }, unknown: { label: "Not checked yet", tone: "neutral" }, offline: { label: "Not reachable", tone: "danger" },
  paper_out: { label: "Out of paper", tone: "danger" }, paper_low: { label: "Paper almost finished", tone: "warning" }, cover_open: { label: "Cover open", tone: "danger" }, error: { label: "Needs attention", tone: "danger" },
};
export const JOB_STATUS: Record<string, { label: string; tone: ChipTone }> = {
  queued: { label: "Waiting", tone: "info" }, claimed: { label: "Printing", tone: "warning" }, printed: { label: "Printed", tone: "success" },
  failed: { label: "Failed", tone: "danger" }, cancelled: { label: "Cancelled", tone: "neutral" }, expired: { label: "Too late", tone: "neutral" },
};
export const KIND_TEXT: Record<string, string> = { kot: "Kitchen slip", kot_cancel: "Cancelled kitchen slip", kot_transfer: "Table change slip", bill: "Bill", invoice: "Invoice", label: "Sticker", test: "Test page", drawer: "Open drawer", html: "Document" };
export const ROLE_SHORT: Record<string, string> = { receipt: "Bill printer", kitchen: "Kitchen printer", label: "Label printer", document: "A4 / A5 printer" };
export const CONNECTION_SHORT: Record<string, string> = { lan: "Network", usb: "USB", system: "Windows driver", bluetooth: "Bluetooth", serial: "COM port" };

/** What to type in the address box, in plain words, for each way of connecting. */
export const ADDRESS_HELP: Record<string, { label: string; placeholder: string; help: string }> = {
  lan: { label: "Printer IP address", placeholder: "192.168.1.50", help: "Print the printer's self-test page (hold the feed button while switching it on): it shows its IP address. Port 9100 is added for you." },
  usb: { label: "USB printer (optional)", placeholder: "Leave empty", help: "Empty works when only one USB printer is plugged into the counter. Otherwise type the printer's name exactly as Windows shows it, or its USB ids like 04b8:0e15." },
  system: { label: "Printer name in Windows", placeholder: "EPSON TM-T82 Receipt", help: "Exactly as shown in Windows Settings > Printers. Use this for any printer that has a Windows driver, and for A4 / A5 printers." },
  bluetooth: { label: "Bluetooth address or COM port", placeholder: "00:11:22:33:44:55", help: "Pair the printer in Windows first. Then type its Bluetooth address, or the COM port Windows made for it (COM7)." },
  serial: { label: "COM port", placeholder: "COM3", help: "The serial port the printer is plugged into. Add the speed after a colon if it is not 9600, like COM3:19200." },
};
