import { z } from 'zod';
import { ApiError, NetworkError } from './errors.ts';
import type { DeviceKind } from './shared.ts';

/** The server's answers, checked before the app trusts them. A surprise from the server must fail loudly here, not deep inside the app. */

const policy = z.object({
  offline_hours: z.number(), pin_length: z.number(), pin_mode: z.enum(['pin_only', 'name_pin']),
  idle_lock_minutes: z.number(), max_devices_per_outlet: z.number().optional(),
});
const kind = z.enum(['pos', 'waiter', 'kds', 'kiosk', 'manager', 'hub']);
export const describedDevice = z.object({
  device_id: z.string(), name: z.string(), kind, station: z.string().nullable().optional(),
  outlet: z.object({ id: z.string(), name: z.string(), currency: z.string().nullable().optional() }).nullable().optional(),
  tenant: z.object({ id: z.string(), name: z.string() }).nullable().optional(),
  series_no: z.number(), policy,
});
export type DescribedDevice = z.infer<typeof describedDevice>;

const requestResponse = z.object({
  request_id: z.string(), code: z.string(), match_number: z.string(), poll_secret: z.string(), expires_at: z.string(), poll_every_seconds: z.number(),
});
const statusResponse = z.discriminatedUnion('status', [
  z.object({ status: z.literal('pending') }), z.object({ status: z.literal('expired') }), z.object({ status: z.literal('cancelled') }),
  z.object({ status: z.literal('approved'), device: describedDevice }),
]);
const challengeResponse = z.object({ challenge_id: z.string(), nonce: z.string(), expires_in: z.number(), message_prefix: z.string() });
const tokenResponse = z.object({
  access_token: z.string(), expires_in: z.number(), device: describedDevice, min_app_version: z.string().nullable().optional(), wipe_required: z.boolean(),
});
const heartbeatResponse = z.object({ ok: z.literal(true), wipe_required: z.boolean(), min_app_version: z.string().nullable().optional(), server_time: z.string() });
const staffResponse = z.object({
  pin_mode: z.enum(['pin_only', 'name_pin']), pin_length: z.number(),
  staff: z.array(z.object({ id: z.string(), name: z.string(), role: z.string().default(''), requires_name: z.boolean() })),
});
const pinLoginResponse = z.object({
  access_token: z.string(), refresh_token: z.string(), expires_in: z.number(),
  user: z.object({ id: z.string(), name: z.string() }), pin_must_change: z.boolean().optional(),
});
const refreshResponse = z.object({ access_token: z.string(), refresh_token: z.string(), expires_in: z.number() }).passthrough();
const okResponse = z.object({ ok: z.literal(true) });
const passResponse = z.object({ pass: z.string().min(20), expires_at: z.string(), series_no: z.number().optional(), offline_hours: z.number().optional() });
export type PassGrant = z.infer<typeof passResponse>;

export type PairRequest = z.infer<typeof requestResponse>;
export type PairStatus = z.infer<typeof statusResponse>;
export type StaffList = z.infer<typeof staffResponse>;
export type PinLogin = z.infer<typeof pinLoginResponse>;
export type TokenGrant = z.infer<typeof tokenResponse>;

export interface KeyInfo { public_key: string; install_id: string; platform: string; app_version: string; os_version: string }

/** Everything the app asks of the server, as one narrow interface (so tests can stand in for the server). */
export interface DeviceApiPort {
  claim(input: KeyInfo & { code: string }): Promise<DescribedDevice>;
  requestPairing(input: KeyInfo): Promise<PairRequest>;
  pairStatus(input: { request_id: string; poll_secret: string }): Promise<PairStatus>;
  challenge(deviceId: string): Promise<z.infer<typeof challengeResponse>>;
  token(input: { device_id: string; challenge_id: string; signature: string; app_version: string; os_version: string }): Promise<TokenGrant>;
  confirmWipe(input: { device_id: string; challenge_id: string; signature: string }): Promise<void>;
  heartbeat(token: string, appVersion: string): Promise<z.infer<typeof heartbeatResponse>>;
  staff(token: string): Promise<StaffList>;
  pinLogin(token: string, input: { pin: string; user_id?: string }): Promise<PinLogin>;
  passwordLogin(token: string, input: { email: string; password: string; code?: string; recovery_code?: string }): Promise<PinLogin>;
  logout(staffToken: string): Promise<void>;
  /** The signed list of people who may sign in here while the internet is down (409 `OFFLINE_NOT_ALLOWED` when the rules forbid working offline). */
  pass(token: string): Promise<PassGrant>;
  /** The app is closing: the back office shows this counter as offline at once. */
  bye(token: string): Promise<void>;
  /** Trades the signed-in person's refresh token for fresh tokens (the old refresh token stops working). */
  refresh(refreshToken: string): Promise<{ access_token: string; refresh_token: string; expires_in: number }>;
  changeOwnPin(staffToken: string, input: { current_pin: string; new_pin: string }): Promise<void>;
}

export interface HttpOptions { baseUrl: string; fetch?: typeof fetch; timeoutMs?: number; userAgent?: string }

/** Plain http is allowed only for a server on this same computer (development). Anything else must be https. */
export function assertSafeBaseUrl(url: string, allowInsecureLocal: boolean): string {
  const u = new URL(url);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (u.protocol !== 'https:' && !(allowInsecureLocal && local && u.protocol === 'http:')) {
    throw new Error('The server address must start with https://');
  }
  return url.replace(/\/+$/, '');
}

export class HttpDeviceApi implements DeviceApiPort {
  private readonly base: string;
  private readonly doFetch: typeof fetch;
  private readonly timeout: number;
  constructor(private readonly o: HttpOptions) {
    this.base = o.baseUrl.replace(/\/+$/, '');
    this.doFetch = o.fetch ?? fetch;
    this.timeout = o.timeoutMs ?? 15000;
  }

  private async call<T>(schema: z.ZodType<T>, method: 'GET' | 'POST', path: string, opts: { body?: unknown; token?: string } = {}): Promise<T> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeout);
    let res: Response;
    try {
      res = await this.doFetch(`${this.base}${path}`, {
        method, signal: ctrl.signal, redirect: 'error',
        headers: {
          Accept: 'application/json', ...(opts.body !== undefined && { 'Content-Type': 'application/json' }),
          ...(opts.token && { Authorization: `Bearer ${opts.token}` }), ...(this.o.userAgent && { 'User-Agent': this.o.userAgent }),
        },
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      });
    } catch {
      throw new NetworkError();
    } finally {
      clearTimeout(timer);
    }
    let json: unknown = null;
    const text = await res.text().catch(() => '');
    if (text) { try { json = JSON.parse(text); } catch { json = null; } }
    if (!res.ok) {
      const j = (json ?? {}) as { error?: unknown; code?: unknown; details?: unknown };
      const retry = Number(res.headers.get('retry-after'));
      // Bad gateway / unavailable / gateway timeout mean "the server is not there right now": same as no internet.
      if ([502, 503, 504].includes(res.status)) throw new NetworkError('The server is not answering right now.');
      throw new ApiError(res.status, typeof j.code === 'string' ? j.code : `HTTP_${res.status}`,
        typeof j.error === 'string' ? j.error : 'The server refused the request.', j.details, Number.isFinite(retry) && retry > 0 ? retry : undefined);
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new ApiError(502, 'BAD_SERVER_ANSWER', 'The server sent an answer this app does not understand. Update the app.');
    return parsed.data;
  }

  claim(i: KeyInfo & { code: string }) { return this.call(describedDevice, 'POST', '/device/pair/claim', { body: i }); }
  requestPairing(i: KeyInfo) { return this.call(requestResponse, 'POST', '/device/pair/request', { body: i }); }
  pairStatus(i: { request_id: string; poll_secret: string }) { return this.call(statusResponse, 'POST', '/device/pair/status', { body: i }); }
  challenge(device_id: string) { return this.call(challengeResponse, 'POST', '/device/auth/challenge', { body: { device_id } }); }
  token(i: Parameters<DeviceApiPort['token']>[0]) { return this.call(tokenResponse, 'POST', '/device/auth/token', { body: i }); }
  async confirmWipe(i: Parameters<DeviceApiPort['confirmWipe']>[0]) { await this.call(okResponse, 'POST', '/device/wipe-confirmed', { body: i }); }
  heartbeat(token: string, app_version: string) { return this.call(heartbeatResponse, 'POST', '/device/heartbeat', { token, body: { app_version } }); }
  staff(token: string) { return this.call(staffResponse, 'GET', '/device/staff', { token }); }
  pass(token: string) { return this.call(passResponse, 'GET', '/device/pass', { token }); }
  async bye(token: string) { await this.call(okResponse, 'POST', '/device/bye', { token, body: {} }); }
  passwordLogin(token: string, i: { email: string; password: string; code?: string; recovery_code?: string }) { return this.call(pinLoginResponse, 'POST', '/device/auth/password', { token, body: i }); }
  pinLogin(token: string, i: { pin: string; user_id?: string }) { return this.call(pinLoginResponse, 'POST', '/device/auth/pin', { token, body: i }); }
  async refresh(refreshToken: string) { const r = await this.call(refreshResponse, 'POST', '/auth/refresh', { body: { refresh_token: refreshToken } }); return { access_token: r.access_token, refresh_token: r.refresh_token, expires_in: r.expires_in }; }
  async logout(staffToken: string) { await this.call(z.unknown(), 'POST', '/auth/logout', { token: staffToken, body: {} }); }
  async changeOwnPin(staffToken: string, i: { current_pin: string; new_pin: string }) {
    await this.call(z.unknown(), 'POST', '/auth/pin', { token: staffToken, body: i });
  }
}

export type { DeviceKind };
