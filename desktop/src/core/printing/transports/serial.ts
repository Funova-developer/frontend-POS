import { PrintError } from '../errors.ts';
import { STATUS_QUERY, parseStatus } from '../escpos-local.ts';
import type { Format, JobPrinter, PrinterTransport, Probe } from '../types.ts';
import { parseSerial } from './address.ts';
import { failedProbe, toProbe } from './lan.ts';
import type { BluetoothResolver } from './bluetooth.ts';

/** A serial port, as far as the transport needs it. The real one is `serialport` (loaded only on a computer that has it). */
export interface SerialPortLike {
  write(b: Buffer, cb: (e?: Error | null) => void): void;
  drain(cb: (e?: Error | null) => void): void;
  close(cb?: (e?: Error | null) => void): void;
  on(ev: 'data' | 'error', fn: (x: any) => void): void;
}
export interface SerialDeps { open(path: string, baud: number): Promise<SerialPortLike>; probeTimeoutMs: number; settleMs: number }

const explain = (e: unknown, path: string): PrintError => {
  const m = String((e as Error)?.message ?? e);
  if (/access denied|in use|busy|EBUSY|EACCES/i.test(m)) return new PrintError('BUSY', `${path} is being used by another program. Close it and try again.`);
  if (/file not found|no such file|ENOENT|cannot open/i.test(m)) return new PrintError('OFFLINE', `${path} was not found. Is the printer switched on and paired / plugged in?`);
  return new PrintError('OFFLINE', `Could not open ${path}. ${m.slice(0, 100)}`);
};

/** Serial (COM) printers and Bluetooth Classic printers: once paired, Windows shows a Bluetooth printer as a COM port. */
export class SerialTransport implements PrinterTransport {
  constructor(private readonly d: SerialDeps, private readonly bt?: BluetoothResolver) {}

  private async path(p: JobPrinter) {
    if (p.connection === 'bluetooth' && this.bt) {
      const com = await this.bt.comPortFor(p.address);
      return { path: com, baud: 9600 };
    }
    return parseSerial(p.address);
  }

  async send(p: JobPrinter, data: Buffer, format: Format): Promise<void> {
    if (format === 'pdf' || format === 'png') throw new PrintError('UNSUPPORTED', 'This connection can only print thermal slips, not PDF or picture files.', false);
    const { path, baud } = await this.path(p);
    let port: SerialPortLike;
    try { port = await this.d.open(path, baud); } catch (e) { throw explain(e, path); }
    try {
      await new Promise<void>((resolve, reject) => {
        port.on('error', (e) => reject(explain(e, path)));
        // Small pieces: the buffer of a Bluetooth printer is tiny and it drops what it cannot hold.
        const chunks: Buffer[] = []; for (let i = 0; i < data.length; i += 512) chunks.push(data.subarray(i, i + 512));
        const next = (i: number) => {
          if (i >= chunks.length) return port.drain((e) => (e ? reject(explain(e, path)) : setTimeout(resolve, this.d.settleMs)));
          port.write(chunks[i]!, (e) => (e ? reject(explain(e, path)) : next(i + 1)));
        };
        next(0);
      });
    } finally { await new Promise<void>((r) => port.close(() => r())); }
  }

  async probe(p: JobPrinter): Promise<Probe> {
    try {
      const { path, baud } = await this.path(p);
      const port = await this.d.open(path, baud);
      const reply = await new Promise<Buffer>((resolve) => {
        const got: Buffer[] = [];
        const t = setTimeout(() => resolve(Buffer.concat(got)), this.d.probeTimeoutMs);
        port.on('error', () => { clearTimeout(t); resolve(Buffer.concat(got)); });
        port.on('data', (b: Buffer) => { got.push(b); if (Buffer.concat(got).length >= 3) { clearTimeout(t); resolve(Buffer.concat(got)); } });
        if (p.command_set === 'escpos') port.write(STATUS_QUERY, () => undefined); else { clearTimeout(t); resolve(Buffer.alloc(0)); }
      });
      await new Promise<void>((r) => port.close(() => r()));
      return toProbe(parseStatus(reply));
    } catch (e) { return failedProbe(explain(e, p.address ?? 'the port')); }
  }
}
