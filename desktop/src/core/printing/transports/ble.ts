import { PrintError } from '../errors.ts';
import type { Format, JobPrinter, PrinterTransport, Probe } from '../types.ts';

/** Bluetooth Low Energy (the cheap pocket printers). Web Bluetooth does not give the hardware address, so a BLE printer is named by its Bluetooth NAME. */
export interface BleLink {
  write(name: string, data: Buffer): Promise<void>;
  reachable(name: string): Promise<boolean>;
}

export class BleTransport implements PrinterTransport {
  constructor(private readonly link: BleLink) {}
  async send(p: JobPrinter, data: Buffer, format: Format): Promise<void> {
    if (format === 'pdf' || format === 'png') throw new PrintError('UNSUPPORTED', 'Bluetooth LE printers print thermal slips only.', false);
    const name = (p.address ?? '').trim();
    if (!name || name.length > 60) throw new PrintError('BAD_ADDRESS', 'Type the Bluetooth name of the printer (as it appears when you pair it).', false);
    try { await this.link.write(name, data); } catch (e) {
      if (e instanceof PrintError) throw e;
      throw new PrintError('OFFLINE', `Could not reach the Bluetooth printer "${name}". Switch it on, keep it close and try again.`);
    }
  }
  async probe(p: JobPrinter): Promise<Probe> {
    const name = (p.address ?? '').trim();
    if (!name) return { status: 'error', detail: 'The Bluetooth name is missing.' };
    try { return (await this.link.reachable(name)) ? { status: 'online' } : { status: 'offline', detail: 'Not found nearby.' }; } catch { return { status: 'unknown' }; }
  }
}
