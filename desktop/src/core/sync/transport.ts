import { TransportError, type HeartbeatReply, type PullReply, type PushReply, type Transport } from '../../vendor/sync-client/index.ts';

export interface SyncHttpOptions {
  /** e.g. https://api.funova.in/api/core */
  coreBaseUrl: string;
  outletId: string;
  terminalId: string;
  /** The signed-in person's token, renewed when needed. null = nobody is signed in (the work waits). */
  token: () => Promise<string | null>;
  fetch?: typeof fetch;
  timeoutMs?: number;
  userAgent?: string;
  /** Facts added to every heartbeat (name, platform, app version, free disk). */
  heartbeatExtras?: () => Promise<Record<string, unknown>> | Record<string, unknown>;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * The engine's `Transport`, over https to core-api `/sync/*`. It only translates: what the answer means for the engine
 *  - no answer, a proxy error page, a captive-portal page, 502/503/504  -> `network` (try again later, keep everything)
 *  - 401, or 403 (this person may not send work)                         -> `auth`    (wait for another sign-in)
 *  - 429 and 5xx                                                          -> `server`  (back off, honour Retry-After)
 *  - any other 4xx                                                        -> `client`  (the engine sets that one command aside)
 */
export class HttpSyncTransport implements Transport {
  private readonly base: string;
  private readonly doFetch: typeof fetch;
  constructor(private readonly o: SyncHttpOptions) { this.base = o.coreBaseUrl.replace(/\/+$/, ''); this.doFetch = o.fetch ?? fetch; }

  private async call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Record<string, unknown>> {
    const token = await this.o.token();
    if (!token) throw new TransportError('auth', 'Nobody is signed in on this counter.', 401);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.o.timeoutMs ?? 20_000);
    let res: Response;
    try {
      res = await this.doFetch(`${this.base}${path}`, {
        method, signal: ctrl.signal, redirect: 'error',
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, 'X-Outlet-Id': this.o.outletId, 'X-Terminal-Id': this.o.terminalId,
          ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(this.o.userAgent && { 'User-Agent': this.o.userAgent }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch { throw new TransportError('network', 'Could not reach the server.'); } finally { clearTimeout(timer); }
    const text = await res.text().catch(() => '');
    let json: unknown = null;
    if (text) { try { json = JSON.parse(text); } catch { json = null; } }
    const retry = Number(res.headers.get('retry-after'));
    const retryAfterMs = Number.isFinite(retry) && retry > 0 ? retry * 1000 : undefined;
    const message = isObj(json) && typeof json.error === 'string' ? json.error : 'The server refused the request.';
    if (!res.ok) {
      if ([502, 503, 504].includes(res.status)) throw new TransportError('network', 'The server is not answering right now.', res.status, retryAfterMs);
      if (res.status === 401 || res.status === 403) throw new TransportError('auth', message, res.status);
      if (res.status === 429 || res.status >= 500) throw new TransportError('server', message, res.status, retryAfterMs);
      throw new TransportError('client', JSON.stringify({ error: message, code: isObj(json) ? json.code : undefined }), res.status);
    }
    // A 200 that is not our JSON (a hotel Wi-Fi login page, a proxy) must not be mistaken for an answer.
    if (!isObj(json)) throw new TransportError('network', 'The answer was not from the Funova server.');
    return json;
  }

  async heartbeat(body: Record<string, unknown>) {
    const extra = (await this.o.heartbeatExtras?.()) ?? {};
    const r = await this.call('POST', '/sync/heartbeat', { ...extra, ...body });
    if (typeof r.server_time !== 'string' || typeof r.device_status !== 'string') throw new TransportError('network', 'The answer was not from the Funova server.');
    return r as unknown as HeartbeatReply;
  }
  async push(body: Parameters<Transport['push']>[0]) {
    const r = await this.call('POST', '/sync/push', body);
    if (!Array.isArray(r.results)) throw new TransportError('network', 'The answer was not from the Funova server.');
    return r as unknown as PushReply;
  }
  async pull(q: Parameters<Transport['pull']>[0]) {
    const p = new URLSearchParams({ cursor: String(q.cursors?.cloud ?? q.cursor) });
    if (q.revisions && Object.keys(q.revisions).length) p.set('revisions', JSON.stringify(q.revisions));
    if (q.limit) p.set('limit', String(q.limit));
    const r = await this.call('GET', `/sync/pull?${p}`);
    if (!Array.isArray(r.orders) || typeof r.cursor !== 'number') throw new TransportError('network', 'The answer was not from the Funova server.');
    return r as unknown as PullReply;
  }
  async bootstrap(sections?: string[]) {
    const r = await this.call('GET', `/sync/bootstrap${sections?.length ? `?sections=${encodeURIComponent(sections.join(','))}` : ''}`);
    if (typeof r.server_time !== 'string') throw new TransportError('network', 'The answer was not from the Funova server.');
    return r;
  }
}
