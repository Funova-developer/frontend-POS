import net from 'node:net';
import dns from 'node:dns/promises';
import { PrintError } from '../errors.ts';
import { STATUS_QUERY, parseStatus } from '../escpos-local.ts';
import type { Format, JobPrinter, PrinterTransport, Probe } from '../types.ts';
import { isPrivateIp, parseHostPort } from './address.ts';

export interface Socketish {
  on(ev: 'error' | 'close' | 'timeout', fn: (e?: Error) => void): this;
  once(ev: 'connect' | 'data' | 'error' | 'close' | 'timeout', fn: (...a: any[]) => void): this;
  write(b: Buffer, cb?: (e?: Error | null) => void): boolean;
  end(): void; destroy(): void; setTimeout(ms: number): this;
}
export interface LanDeps {
  connect(host: string, port: number): Socketish;
  resolve(host: string): Promise<string>;
  connectTimeoutMs: number; writeTimeoutMs: number; probeTimeoutMs: number; settleMs: number;
}
export const realLanDeps: LanDeps = {
  connect: (host, port) => net.connect({ host, port }) as unknown as Socketish,
  resolve: async (host) => (net.isIP(host) ? host : (await dns.lookup(host)).address),
  connectTimeoutMs: 4000, writeTimeoutMs: 15000, probeTimeoutMs: 900, settleMs: 250,
};

/** A network printer: raw bytes to port 9100 (JetDirect / "RAW"). Works for ESC/POS thermal, TSPL and ZPL label printers alike. */
export class LanTransport implements PrinterTransport {
  constructor(private readonly d: LanDeps = realLanDeps) {}

  private async target(p: JobPrinter) {
    const { host, port } = parseHostPort(p.address);
    let ip: string;
    try { ip = await this.d.resolve(host); } catch { throw new PrintError('OFFLINE', `Cannot find "${host}" on the network. Check the printer's IP address.`); }
    if (!isPrivateIp(ip)) throw new PrintError('NOT_ALLOWED', 'Printers must be on your own network. This address is on the internet, so it was not used.', false);
    return { ip, port, host };
  }

  private open(ip: string, port: number): Promise<Socketish> {
    return new Promise((resolve, reject) => {
      const s = this.d.connect(ip, port);
      s.setTimeout(this.d.connectTimeoutMs);
      s.once('connect', () => { s.setTimeout(0); resolve(s); });
      s.once('timeout', () => { s.destroy(); reject(new PrintError('OFFLINE', `The printer at ${ip}:${port} did not answer. Is it switched on and on the same network?`)); });
      s.once('error', (e: Error) => { s.destroy(); reject(new PrintError('OFFLINE', `Cannot reach the printer at ${ip}:${port}${(e as NodeJS.ErrnoException).code ? ` (${(e as NodeJS.ErrnoException).code})` : ''}.`)); });
    });
  }

  async send(p: JobPrinter, data: Buffer, format: Format): Promise<void> {
    if (format === 'pdf' || format === 'png') throw new PrintError('UNSUPPORTED', 'A network printer in raw mode cannot print a PDF or a picture file. Use a thermal language (ESC/POS, TSPL, ZPL) or connect it as a Windows printer.', false);
    const { ip, port } = await this.target(p);
    const s = await this.open(ip, port);
    await new Promise<void>((resolve, reject) => {
      let done = false;
      const finish = (e?: PrintError) => { if (done) return; done = true; clearTimeout(timer); e ? (s.destroy(), reject(e)) : (setTimeout(() => { s.end(); resolve(); }, this.d.settleMs)); };
      const timer = setTimeout(() => finish(new PrintError('TIMEOUT', 'The printer took too long to accept the slip.')), this.d.writeTimeoutMs);
      s.on('error', () => finish(new PrintError('OFFLINE', 'The connection to the printer broke while printing.')));
      s.write(data, (e) => finish(e ? new PrintError('OFFLINE', 'The connection to the printer broke while printing.') : undefined));
    });
  }

  async probe(p: JobPrinter): Promise<Probe> {
    if (p.command_set !== 'escpos') return this.reach(p);
    try {
      const { ip, port } = await this.target(p);
      const s = await this.open(ip, port);
      const reply = await new Promise<Buffer>((resolve) => {
        const chunks: Buffer[] = []; let n = 0;
        const t = setTimeout(() => resolve(Buffer.concat(chunks)), this.d.probeTimeoutMs);
        s.once('error', () => { clearTimeout(t); resolve(Buffer.concat(chunks)); });
        const onData = (b: Buffer) => { chunks.push(b); n += b.length; if (n >= 3) { clearTimeout(t); resolve(Buffer.concat(chunks)); } else s.once('data', onData); };
        s.once('data', onData);
        s.write(STATUS_QUERY);
      });
      s.destroy();
      return toProbe(parseStatus(reply));
    } catch (e) { return failedProbe(e); }
  }

  /** Label printers and others that do not answer status questions: "reachable" is all we can know. */
  private async reach(p: JobPrinter): Promise<Probe> {
    try { const { ip, port } = await this.target(p); (await this.open(ip, port)).destroy(); return { status: 'online' }; } catch (e) { return failedProbe(e); }
  }
}

export function toProbe(s: ReturnType<typeof parseStatus>): Probe {
  if (!s) return { status: 'online' };                                  // answered the connection but not the questions: fine
  if (s.coverOpen) return { status: 'cover_open', detail: 'The cover is open.' };
  if (s.paperOut) return { status: 'paper_out', detail: 'The paper roll is empty.' };
  if (s.error) return { status: 'error', detail: 'The printer reports an error (cutter or head).' };
  if (s.offline) return { status: 'offline', detail: 'The printer is offline (paper feed button or a fault).' };
  if (s.paperLow) return { status: 'paper_low', detail: 'The paper roll is nearly finished.' };
  return { status: 'online' };
}
export function failedProbe(e: unknown): Probe {
  return e instanceof PrintError ? { status: e.code === 'NOT_ALLOWED' || e.code === 'BAD_ADDRESS' ? 'error' : 'offline', detail: e.message.slice(0, 190) } : { status: 'offline' };
}
