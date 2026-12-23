import { PrintError } from '../errors.ts';
import type { Connection, Format, JobPrinter, PrinterTransport, Probe } from '../types.ts';
import { USB_ID_RE, MAC_RE, COM_RE } from './address.ts';

export interface TransportSet {
  lan: PrinterTransport; spooler: PrinterTransport; document: PrinterTransport; serial: PrinterTransport; usb: PrinterTransport | null; ble: PrinterTransport | null;
}

/** Chooses the way to reach a printer from how the manager connected it and what the job is. */
export class TransportRouter implements PrinterTransport {
  constructor(private readonly t: TransportSet) {}

  pick(p: JobPrinter, format: Format): PrinterTransport {
    const addr = (p.address ?? '').trim();
    if (format === 'pdf' || format === 'png') return this.t.document;
    switch (p.connection as Connection) {
      case 'lan': return this.t.lan;
      case 'serial': return this.t.serial;
      case 'bluetooth':
        if (COM_RE.test(addr) || MAC_RE.test(addr)) return this.t.serial;
        if (!this.t.ble) throw new PrintError('UNSUPPORTED', 'Bluetooth LE printers are not available on this computer.', false);
        return this.t.ble;
      case 'usb':
        if (USB_ID_RE.test(addr)) { if (!this.t.usb) throw new PrintError('UNSUPPORTED', 'Direct USB is not available on this computer. Choose "Installed on Windows" instead.', false); return this.t.usb; }
        return this.t.spooler;
      case 'system':
        return p.command_set === 'system' ? this.t.document : this.t.spooler;     // a thermal printer behind a Windows driver gets its bytes raw
    }
  }
  send(p: JobPrinter, data: Buffer, format: Format, o: { copies: number; title: string }) { return this.pick(p, format).send(p, data, format, o); }
  async probe(p: JobPrinter): Promise<Probe> {
    try { return await this.pick(p, p.command_set === 'system' ? 'pdf' : 'escpos').probe(p); } catch (e) { return { status: 'error', detail: e instanceof Error ? e.message.slice(0, 190) : 'Not available' }; }
  }
}
