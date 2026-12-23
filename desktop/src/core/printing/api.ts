import { z } from 'zod';
import { ApiError, NetworkError } from '../errors.ts';
import { printJobSchema, printerViewSchema, type PrintJob, type PrinterView, type Discovered, type PrinterStatus } from './types.ts';

/** What the app asks of the print server (core-api, `/printing/*`). One narrow interface so tests can stand in for the server. */
export interface PrintApiPort {
  /** Waits up to `waitSeconds` for work. Returns the jobs this computer should print now. */
  claim(i: { printerIds?: string[]; limit: number; waitSeconds: number; deviceId: string }): Promise<PrintJob[]>;
  result(jobId: string, i: { status: 'printed' | 'failed'; error?: string; errorCode?: string; retry: boolean; printedAt?: string }): Promise<void>;
  heartbeat(i: { printers: { id: string; status: PrinterStatus; detail?: string }[]; appVersion: string }): Promise<{ pollEverySeconds: number; queued: number }>;
  discovered(items: Discovered[]): Promise<void>;
  printers(): Promise<PrinterView[]>;
  localReport(jobs: LocalJob[]): Promise<void>;
}
export interface LocalJob { client_id: string; printer_id: string; kind: string; title: string; status: 'printed' | 'failed'; printed_at: string; error?: string }

const claimRes = z.object({ data: z.array(printJobSchema) });
const hbRes = z.object({ poll_every_seconds: z.number().default(5), queued_for_this_terminal: z.number().default(0) }).passthrough();
const listRes = z.object({ data: z.array(printerViewSchema) });
const anyRes = z.unknown();

export interface PrintHttpOptions {
  coreBaseUrl: string;            // e.g. https://api.funova.in/api/core
  outletId: string;
  /** The signed-in person's token, renewed when needed. null = nobody is signed in, so nothing can be asked. */
  token: () => Promise<string | null>;
  fetch?: typeof fetch;
  timeoutMs?: number;
  userAgent?: string;
}

export class NoSessionError extends Error { constructor() { super('Nobody is signed in on this counter.'); this.name = 'NoSessionError'; } }

export class HttpPrintApi implements PrintApiPort {
  private readonly base: string;
  private readonly doFetch: typeof fetch;
  constructor(private readonly o: PrintHttpOptions) { this.base = o.coreBaseUrl.replace(/\/+$/, ''); this.doFetch = o.fetch ?? fetch; }

  private async call<T>(schema: z.ZodType<T>, method: 'GET' | 'POST', path: string, body?: unknown, timeoutMs?: number): Promise<T> {
    const token = await this.o.token();
    if (!token) throw new NoSessionError();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs ?? this.o.timeoutMs ?? 15000);
    let res: Response;
    try {
      res = await this.doFetch(`${this.base}${path}`, {
        method, signal: ctrl.signal, redirect: 'error',
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, 'X-Outlet-Id': this.o.outletId, ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(this.o.userAgent && { 'User-Agent': this.o.userAgent }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch { throw new NetworkError(); } finally { clearTimeout(timer); }
    const text = await res.text().catch(() => '');
    let json: unknown = null;
    if (text) { try { json = JSON.parse(text); } catch { json = null; } }
    if (!res.ok) {
      const j = (json ?? {}) as { error?: unknown; code?: unknown };
      if ([502, 503, 504].includes(res.status)) throw new NetworkError('The server is not answering right now.');
      throw new ApiError(res.status, typeof j.code === 'string' ? j.code : `HTTP_${res.status}`, typeof j.error === 'string' ? j.error : 'The server refused the request.');
    }
    const p = schema.safeParse(json);
    if (!p.success) throw new ApiError(502, 'BAD_SERVER_ANSWER', 'The server sent an answer this app does not understand. Update the app.');
    return p.data;
  }

  async claim(i: { printerIds?: string[]; limit: number; waitSeconds: number; deviceId: string }) {
    const r = await this.call(claimRes, 'POST', '/printing/hub/claim', { device_id: i.deviceId, ...(i.printerIds?.length && { printer_ids: i.printerIds }), limit: i.limit, wait_seconds: i.waitSeconds }, (i.waitSeconds + 15) * 1000);
    return r.data;
  }
  async result(jobId: string, i: { status: 'printed' | 'failed'; error?: string; errorCode?: string; retry: boolean; printedAt?: string }) {
    await this.call(anyRes, 'POST', `/printing/hub/jobs/${encodeURIComponent(jobId)}/result`, { status: i.status, ...(i.error && { error: i.error.slice(0, 300) }), ...(i.errorCode && { error_code: i.errorCode }), retry: i.retry, ...(i.printedAt && { printed_at: i.printedAt }) });
  }
  async heartbeat(i: { printers: { id: string; status: PrinterStatus; detail?: string }[]; appVersion: string }) {
    const r = await this.call(hbRes, 'POST', '/printing/hub/heartbeat', { printers: i.printers.map((p) => ({ id: p.id, status: p.status, ...(p.detail && { detail: p.detail.slice(0, 200) }) })), peripherals: [], app_version: i.appVersion.slice(0, 40) });
    return { pollEverySeconds: r.poll_every_seconds, queued: r.queued_for_this_terminal };
  }
  async discovered(items: Discovered[]) { await this.call(anyRes, 'POST', '/printing/hub/discovered', { items: items.slice(0, 50).map((d) => ({ name: d.name.slice(0, 120), connection: d.connection, address: d.address?.slice(0, 200) ?? null, vendor_id: d.vendor_id ?? null, product_id: d.product_id ?? null, model_guess: d.model_guess ?? null, is_default: !!d.is_default })) }); }
  async printers() { return (await this.call(listRes, 'GET', '/printing/printers')).data; }
  async localReport(jobs: LocalJob[]) { await this.call(anyRes, 'POST', '/printing/hub/local-report', { jobs: jobs.slice(0, 100) }); }
}
