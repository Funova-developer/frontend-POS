import qrcode from "qrcode-generator";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/** The QR as an SVG string (error correction M, so a printed and slightly worn code still scans). */
export function qrSvgString(value: string, cell = 5): string {
  const qr = qrcode(0, "M");
  qr.addData(value, "Byte");
  qr.make();
  return qr.createSvgTag({ cellSize: cell, margin: 4, scalable: true });
}

export interface PrintItem { title: string; subtitle?: string; url: string }

/** The page that goes to the printer: one card per table, QR big, name big, a short line for the guest. */
export function printHtml(items: PrintItem[], outletName: string): string {
  const cards = items.map((it) => `<section><h2>${esc(it.title)}</h2>${it.subtitle ? `<p class="sub">${esc(it.subtitle)}</p>` : ""}<div class="qr">${qrSvgString(it.url)}</div><p class="tip">Scan to see the menu and order from your phone</p></section>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(outletName)} QR codes</title><style>
    @page { margin: 12mm; }
    body { font-family: system-ui, sans-serif; margin: 0; color: #111; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10mm; }
    section { border: 1.5px solid #111; border-radius: 10px; padding: 8mm 6mm; text-align: center; break-inside: avoid; }
    h2 { margin: 0; font-size: 28px; }
    .sub { margin: 2px 0 0; color: #555; font-size: 13px; }
    .qr { width: 62mm; margin: 6mm auto 4mm; }
    .qr svg { width: 100%; height: auto; display: block; }
    .tip { margin: 0; font-size: 14px; }
    h1 { font-size: 14px; margin: 0 0 6mm; color: #555; font-weight: 600; }
  </style></head><body><h1>${esc(outletName)}</h1><div class="grid">${cards}</div></body></html>`;
}

/** Opens the print sheet in a new window. Returns false when the browser blocked the window. */
export function printSheet(items: PrintItem[], outletName: string): boolean {
  const w = window.open("", "_blank", "noopener,noreferrer");
  if (!w) return false;
  w.document.open();
  w.document.write(printHtml(items, outletName));
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
  return true;
}
