import { createHash } from 'node:crypto';
import { ApiError, NetworkError } from '../errors.ts';
import { NoSessionError, type PrintApiPort, type LocalJob } from './api.ts';
import { PrintError, asPrintError } from './errors.ts';
import { EscposBuilder, calibrationStrip, testPage } from './escpos-local.ts';
import type { HubStatus, HubJobView, HubView } from './view.ts';
import type { PrintJob, PrinterStatus, PrinterTransport, PrinterView, Probe, JobPrinter } from './types.ts';

export interface HubDeps {
  api: PrintApiPort;
  transport: PrinterTransport;
  deviceId: string;
  appVersion: string;
  /** Stores a small queue of reports that could not be sent (survives a restart). */
  outbox: { load(): Promise<LocalJob[]>; save(j: LocalJob[]): Promise<void> };
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  claimWaitSeconds?: number;      // long-poll length
  probeEveryMs?: number;          // how often printers are asked how they are
  maxHistory?: number;
}

export type { HubStatus, HubJobView, HubPrinterView, HubView } from './view.ts';

/**
 * The part of this counter that prints for the whole outlet: it asks the server "any slips for the printers on this computer?",
 * sends each to its printer and reports back. The SERVER draws the slip (text, Hindi, logo, QR); this program only delivers the bytes.
 * Failed slips go back to the server with a reason, so the server (not this program) decides about retries and rerouting.
 */
export class PrintHub {
  private running = false;
  private status: HubStatus = 'stopped';
  private reason: string | null = null;
  private printers: PrinterView[] = [];
  private health = new Map<string, Probe>();
  private jobs: HubJobView[] = [];
  private queued = 0;
  private pollEvery = 5;
  private listeners = new Set<(v: HubView) => void>();
  private loop: Promise<void> | null = null;
  private lastProbe = 0;
  private lastPrinterList = 0;
  private outbox: LocalJob[] = [];
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private wake: (() => void) | null = null;
  private generation = 0;

  constructor(private readonly d: HubDeps) {
    this.now = d.now ?? Date.now;
    this.sleep = d.sleep ?? ((ms) => new Promise<void>((r) => { const t = setTimeout(() => { this.wake = null; r(); }, ms); this.wake = () => { clearTimeout(t); this.wake = null; r(); }; }));
  }

  subscribe(l: (v: HubView) => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  view(): HubView {
    const day = new Date(this.now()).toDateString();
    const today = this.jobs.filter((j) => new Date(j.at).toDateString() === day);
    return {
      status: this.status, reason: this.reason, queued: this.queued,
      printedToday: today.filter((j) => j.status === 'printed').length, failedToday: today.filter((j) => j.status === 'failed').length,
      jobs: this.jobs.slice(0, 30),
      printers: this.mine().map((p) => ({ id: p.id, name: p.name, connection: p.connection, address: p.address, hasDrawer: p.has_drawer, paper: p.paper,
        status: this.health.get(p.id)?.status ?? (p.status as PrinterStatus), detail: this.health.get(p.id)?.detail ?? p.status_detail ?? null })),
    };
  }
  private emit() { const v = this.view(); for (const l of this.listeners) { try { l(v); } catch { /* ignore */ } } }
  private set(s: HubStatus, reason: string | null = null) { if (s !== this.status || reason !== this.reason) { this.status = s; this.reason = reason; this.emit(); } }

  /** Printers this computer is responsible for: the ones tied to it, and the network ones any counter may serve. */
  private mine(): PrinterView[] { return this.printers.filter((p) => p.is_active && (p.host_device_id === this.d.deviceId || p.host_device_id === null)); }

  start() {
    if (this.running) return;
    this.running = true;
    const gen = ++this.generation;
    this.loop = this.run(gen).catch(() => undefined);
  }
  async stop() {
    if (!this.running) return;
    this.running = false; this.generation++;
    this.wake?.();
    await this.loop?.catch(() => undefined);
    this.set('stopped');
  }
  /** Ask the loop to look again right now (e.g. the manager pressed "Rescan"). */
  poke() { this.lastPrinterList = 0; this.lastProbe = 0; this.wake?.(); }

  /** One full round, used by the loop and by tests. Returns how many jobs were handled. */
  async tick(): Promise<number> {
    await this.refreshPrinters();
    await this.probe();
    await this.flushOutbox();
    const mine = this.mine();
    if (mine.length === 0) { this.set('running'); return 0; }
    const jobs = await this.d.api.claim({ deviceId: this.d.deviceId, printerIds: mine.map((p) => p.id), limit: 5, waitSeconds: this.d.claimWaitSeconds ?? 20 });
    this.set('running');
    for (const j of jobs) await this.handle(j);
    return jobs.length;
  }

  private async run(gen: number) {
    this.outbox = await this.d.outbox.load().catch(() => []);
    let backoff = 2000;
    while (this.running && gen === this.generation) {
      try {
        const n = await this.tick();
        backoff = 2000;
        if (n === 0 && this.running && gen === this.generation) await this.sleep(Math.max(0, this.mine().length === 0 ? 5000 : 300));
      } catch (e) {
        if (!this.running || gen !== this.generation) break;
        if (e instanceof NoSessionError) { this.set('waiting_sign_in', 'Printing starts when someone signs in on this counter.'); await this.sleep(2000); continue; }
        if (e instanceof NetworkError) { this.set('offline', 'No internet. Slips already on this computer still print; new ones wait.'); }
        else if (e instanceof ApiError && (e.status === 401 || e.status === 403)) this.set('waiting_sign_in', e.status === 403 ? 'This person is not allowed to run the printers. Sign in as a cashier or manager.' : 'Sign in again to continue printing.');
        else this.set('offline', e instanceof ApiError ? e.message : 'Printing paused because of a problem. Trying again.');
        await this.sleep(backoff); backoff = Math.min(backoff * 2, 30000);
      }
    }
  }

  private async refreshPrinters() {
    if (this.now() - this.lastPrinterList < 30_000 && this.printers.length) return;
    this.printers = await this.d.api.printers();
    this.lastPrinterList = this.now();
  }

  /** Ask each printer how it is, tell the server. Done every so often, never while a slip is being sent. */
  private async probe() {
    if (this.now() - this.lastProbe < (this.d.probeEveryMs ?? 30_000)) return;
    this.lastProbe = this.now();
    const list = this.mine();
    const results = await Promise.all(list.map(async (p) => [p.id, await this.d.transport.probe(toJobPrinter(p)).catch((): Probe => ({ status: 'unknown' }))] as const));
    for (const [id, r] of results) this.health.set(id, r);
    const hb = await this.d.api.heartbeat({ printers: results.map(([id, r]) => ({ id, status: r.status, detail: r.detail })), appVersion: this.d.appVersion });
    this.pollEvery = hb.pollEverySeconds; this.queued = hb.queued;
    this.emit();
  }

  async handle(job: PrintJob): Promise<void> {
    const view: HubJobView = { id: job.id, title: job.title, kind: job.kind, printer: job.printer.name, status: 'printing', at: new Date(this.now()).toISOString() };
    this.jobs = [view, ...this.jobs].slice(0, this.d.maxHistory ?? 60); this.emit();
    let err: PrintError | null = null;
    try {
      const data = Buffer.from(job.data_base64, 'base64');
      if (createHash('sha256').update(data).digest('hex') !== job.sha256.toLowerCase()) throw new PrintError('BAD_DATA', 'The slip was damaged on its way to this computer.');
      if (data.length !== job.size_bytes) throw new PrintError('BAD_DATA', 'The slip arrived incomplete.');
      // Several copies of one slip are sent one after the other, so a paper-out in the middle is reported once and is clear.
      for (let c = 0; c < job.copies; c++) await this.d.transport.send(job.printer, data, job.format, { copies: 1, title: job.title });
    } catch (e) { err = asPrintError(e); }
    view.status = err ? 'failed' : 'printed'; view.at = new Date(this.now()).toISOString(); if (err) view.error = err.message;
    this.health.set(job.printer.id, err ? statusFor(err) : { status: 'online' });
    this.emit();
    const printedAt = new Date(this.now()).toISOString();
    try {
      await this.d.api.result(job.id, err ? { status: 'failed', error: err.message, errorCode: err.code, retry: err.retry, printedAt } : { status: 'printed', printedAt, retry: false });
    } catch (e) {
      // The server did not hear about this slip. Keep a note so it is told later, whatever happens to this program.
      await this.remember({ client_id: `job-${job.id}`, printer_id: job.printer.id, kind: job.kind, title: job.title.slice(0, 160), status: err ? 'failed' : 'printed', printed_at: printedAt, ...(err && { error: err.message }) });
      if (e instanceof NoSessionError) return;
    }
  }

  private async remember(j: LocalJob) {
    this.outbox = [...this.outbox.filter((x) => x.client_id !== j.client_id), j].slice(-200);
    await this.d.outbox.save(this.outbox).catch(() => undefined);
  }
  private async flushOutbox() {
    if (!this.outbox.length) return;
    await this.d.api.localReport(this.outbox.slice(0, 100));
    this.outbox = this.outbox.slice(100);
    await this.d.outbox.save(this.outbox).catch(() => undefined);
  }

  /** "Test print" from this computer's screen: goes straight to the printer, not through the server. */
  async directSend(printerId: string, data: Buffer, title: string): Promise<{ ok: true } | { ok: false; message: string }> {
    const p = this.mine().find((x) => x.id === printerId);
    if (!p) return { ok: false, message: 'This printer is not set up on this computer.' };
    try { await this.d.transport.send(toJobPrinter(p), data, p.command_set === 'system' ? 'pdf' : 'escpos', { copies: 1, title }); this.health.set(p.id, { status: 'online' }); this.emit(); return { ok: true }; }
    catch (e) { const pe = asPrintError(e); this.health.set(p.id, statusFor(pe)); this.emit(); return { ok: false, message: pe.message }; }
  }
  /** The quick tests of the "Printing" screen. They never go through the server, so they work with the internet down. */
  async localTest(printerId: string, kind: 'test' | 'ruler' | 'drawer'): Promise<{ ok: boolean; message: string }> {
    const p = this.mine().find((x) => x.id === printerId);
    if (!p) return { ok: false, message: 'This printer is not set up on this computer.' };
    if (p.command_set !== 'escpos') return { ok: false, message: 'This quick test is for receipt printers. Use "Test print" on the website for this one.' };
    const cols = p.characters_per_line ?? (p.paper.startsWith('58') ? 32 : 48);
    const cut = p.cut ?? 'partial';
    if (kind === 'drawer' && !p.has_drawer) return { ok: false, message: 'No cash drawer is set up on this printer.' };
    const data = kind === 'drawer' ? new EscposBuilder().init().drawer(p.drawer_pin === 1 ? 1 : 0).build()
      : kind === 'ruler' ? calibrationStrip({ cols, cut })
        : testPage({ name: p.name, where: describeWhere(p), cols, cut, drawer: null });
    const r = await this.directSend(printerId, data, `Test: ${p.name}`);
    return r.ok ? { ok: true, message: kind === 'drawer' ? 'The drawer was told to open.' : 'Sent. Check the paper.' } : r;
  }
  printerById(id: string) { return this.mine().find((x) => x.id === id) ?? null; }
}

const WHERE: Record<string, string> = { lan: 'Network', usb: 'USB', system: 'Windows printer', bluetooth: 'Bluetooth', serial: 'Serial port' };
export const describeWhere = (p: { connection: string; address: string | null }) => `${WHERE[p.connection] ?? p.connection}${p.address ? ` ${p.address}` : ''}`;

export function toJobPrinter(p: PrinterView): JobPrinter {
  return { id: p.id, name: p.name, role: p.role, command_set: p.command_set, connection: p.connection, address: p.address, paper: p.paper, dpi: p.dpi, has_drawer: p.has_drawer };
}
function statusFor(e: PrintError): Probe {
  const status: PrinterStatus = e.code === 'PAPER_OUT' ? 'paper_out' : e.code === 'COVER_OPEN' ? 'cover_open' : e.code === 'OFFLINE' || e.code === 'TIMEOUT' ? 'offline' : 'error';
  return { status, detail: e.message.slice(0, 190) };
}
