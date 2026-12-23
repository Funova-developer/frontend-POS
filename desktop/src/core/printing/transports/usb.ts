import { PrintError } from '../errors.ts';
import type { Format, JobPrinter, PrinterTransport, Probe } from '../types.ts';
import { USB_ID_RE } from './address.ts';

/** The part of the `usb` (libusb) library this app needs. */
export interface UsbDevice { vendorId: number; productId: number; open(): Promise<void>; claimPrinter(): Promise<{ write(b: Buffer): Promise<void> }>; close(): Promise<void> }
export interface UsbDeps { find(vendor: number, product: number): Promise<UsbDevice | null>; chunk: number }

/** Direct USB (libusb): the program talks to the printer without a Windows driver. Needs the printer to use the WinUSB driver on Windows. */
export class UsbTransport implements PrinterTransport {
  constructor(private readonly d: UsbDeps) {}
  async send(p: JobPrinter, data: Buffer, format: Format): Promise<void> {
    if (format === 'pdf' || format === 'png') throw new PrintError('UNSUPPORTED', 'This connection can only print thermal slips, not PDF or picture files.', false);
    const m = USB_ID_RE.exec((p.address ?? '').trim());
    if (!m) throw new PrintError('BAD_ADDRESS', 'A direct USB printer needs its ids, like 04b8:0e15.', false);
    const dev = await this.d.find(parseInt(m[1]!, 16), parseInt(m[2]!, 16));
    if (!dev) throw new PrintError('OFFLINE', 'The USB printer was not found. Is it plugged in and switched on?');
    try {
      await dev.open();
      const out = await dev.claimPrinter();
      for (let i = 0; i < data.length; i += this.d.chunk) await out.write(data.subarray(i, i + this.d.chunk));
    } catch (e) {
      if (e instanceof PrintError) throw e;
      const msg = String((e as Error)?.message ?? e);
      if (/LIBUSB_ERROR_ACCESS|LIBUSB_ERROR_NOT_SUPPORTED|NOT_FOUND/i.test(msg)) throw new PrintError('DRIVER', 'Windows has its own driver on this USB printer, so the app cannot talk to it directly. Choose "Installed on Windows" for this printer and use its Windows name.', false);
      throw new PrintError('OFFLINE', `The USB printer did not accept the slip (${msg.slice(0, 100)}).`);
    } finally { await dev.close().catch(() => undefined); }
  }
  async probe(p: JobPrinter): Promise<Probe> {
    const m = USB_ID_RE.exec((p.address ?? '').trim());
    if (!m) return { status: 'error', detail: 'The USB ids are missing or not valid.' };
    try { const dev = await this.d.find(parseInt(m[1]!, 16), parseInt(m[2]!, 16)); if (!dev) return { status: 'offline', detail: 'Not plugged in.' }; await dev.close().catch(() => undefined); return { status: 'online' }; }
    catch { return { status: 'unknown' }; }
  }
}
