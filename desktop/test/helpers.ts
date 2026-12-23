import { verify, createPublicKey } from 'node:crypto';
import { DeviceAgent } from '../src/core/agent.ts';
import type { DescribedDevice, DeviceApiPort, PairStatus } from '../src/core/api.ts';
import { ApiError, NetworkError } from '../src/core/errors.ts';
import { IdentityStore } from '../src/core/identity.ts';
import { MemoryVault, type PlatformAdapter } from '../src/core/ports.ts';
import { MemoryFiles } from '../src/core/offline/files.ts';
import { OfflineHost } from '../src/core/offline/host.ts';
import { fakeVerify, makePass } from './offline-helpers.ts';

export const DEVICE: DescribedDevice = {
  device_id: '11111111-1111-4111-8111-111111111111', name: 'Counter 1', kind: 'pos', station: null,
  outlet: { id: 'o1', name: 'Main Restaurant', currency: 'INR' }, tenant: { id: 't1', name: 'Ganga View' }, series_no: 7,
  policy: { offline_hours: 72, pin_length: 6, pin_mode: 'pin_only', idle_lock_minutes: 5, max_devices_per_outlet: 10 },
};

/** A stand-in for the server that really checks the signature, like the real one does. */
export class FakeApi implements DeviceApiPort {
  calls: string[] = [];
  down = false;
  claimError: ApiError | null = null;
  pairingStatus: PairStatus = { status: 'pending' };
  tokenError: ApiError | null = null;
  challengeError: ApiError | null = null;
  wipeRequired = false;
  minVersion: string | null = null;
  heartbeatError: ApiError | null = null;
  heartbeatWipe = false;
  pinError: ApiError | null = null;
  pinMustChange = false;
  staffList = [{ id: 'u1', name: 'Ravi', role: 'Cashier', requires_name: false }, { id: 'u2', name: 'Sunita', role: 'Captain', requires_name: true }];
  publicKey = '';
  rule = { ...DEVICE.policy };
  wipeConfirmed = 0;
  loggedOut: string[] = [];
  changedPin: { current_pin: string; new_pin: string } | null = null;
  private nonce = 'nonce-abc';

  private guard(name: string) { this.calls.push(name); if (this.down) throw new NetworkError(); }
  async claim(i: { public_key: string; code: string }) {
    this.guard('claim'); if (this.claimError) throw this.claimError; this.publicKey = i.public_key; return { ...DEVICE, policy: this.rule };
  }
  async requestPairing(i: { public_key: string }) {
    this.guard('request'); this.publicKey = i.public_key;
    return { request_id: 'r1', code: 'K7QM4TXD', match_number: '0417', poll_secret: 'p'.repeat(30), expires_at: new Date(Date.now() + 600_000).toISOString(), poll_every_seconds: 1 };
  }
  async pairStatus() { this.guard('status'); return this.pairingStatus; }
  async challenge(deviceId: string) {
    this.guard('challenge'); if (this.challengeError) throw this.challengeError;
    return { challenge_id: 'c-' + this.calls.length, nonce: this.nonce, expires_in: 60, message_prefix: 'funova-device-auth:v1', deviceId } as never;
  }
  private check(deviceId: string, challengeId: string, signature: string) {
    const msg = `funova-device-auth:v1:${deviceId}:${challengeId}:${this.nonce}`;
    const key = createPublicKey({ key: Buffer.from(this.publicKey, 'base64'), format: 'der', type: 'spki' });
    if (!verify('sha256', Buffer.from(msg), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64'))) throw new ApiError(401, 'DEVICE_AUTH_FAILED', 'bad signature');
  }
  async token(i: { device_id: string; challenge_id: string; signature: string }) {
    this.guard('token'); this.check(i.device_id, i.challenge_id, i.signature);
    if (this.tokenError) throw this.tokenError;
    return { access_token: 'device-token-SECRET', expires_in: 3600, device: { ...DEVICE, policy: this.rule }, min_app_version: this.minVersion, wipe_required: this.wipeRequired };
  }
  async confirmWipe(i: { device_id: string; challenge_id: string; signature: string }) {
    this.guard('wipe'); this.check(i.device_id, i.challenge_id, i.signature); this.wipeConfirmed++;
  }
  async heartbeat() {
    this.guard('heartbeat'); if (this.heartbeatError) throw this.heartbeatError;
    return { ok: true as const, wipe_required: this.heartbeatWipe, min_app_version: this.minVersion, server_time: new Date().toISOString() };
  }
  async staff() { this.guard('staff'); return { pin_mode: this.rule.pin_mode, pin_length: this.rule.pin_length, staff: this.staffList }; }
  async pinLogin(_t: string, i: { pin: string; user_id?: string }) {
    this.guard('pin'); if (this.pinError) throw this.pinError; this.pinUsers.push(i.user_id ?? '');
    if (i.pin !== '123459') throw new ApiError(401, 'PIN_NOT_ACCEPTED', 'That PIN was not accepted.');
    return { access_token: 'staff-token-SECRET', refresh_token: 'refresh-SECRET', expires_in: 900, user: { id: i.user_id ?? 'u1', name: 'Ravi' }, pin_must_change: this.pinMustChange };
  }
  mfaCode: string | null = null;
  async passwordLogin(_t: string, i: { email: string; password: string; code?: string; recovery_code?: string }) {
    this.guard('password');
    if (i.email !== 'owner@shop.test' || i.password !== 'Correct-Horse-1') throw new ApiError(401, undefined, 'Invalid email or password');
    if (this.mfaCode) {
      if (!i.code && !i.recovery_code) throw new ApiError(401, 'MFA_CODE_REQUIRED', 'Type the code from your authenticator app.');
      if (i.code !== this.mfaCode) throw new ApiError(401, 'MFA_CODE_INVALID', 'That code is not correct');
    }
    return { access_token: 'staff-token-SECRET', refresh_token: 'refresh-SECRET', expires_in: 900, user: { id: 'owner1', name: 'Olivia Owner' }, pin_must_change: false };
  }
  refreshCalls = 0; refreshError: Error | null = null;
  async refresh(rt: string) { this.refreshCalls++; if (this.refreshError) throw this.refreshError; return { access_token: `staff-token-R${this.refreshCalls}`, refresh_token: `refresh-R${this.refreshCalls}`, expires_in: 900 }; }
  async logout(t: string) { this.calls.push('logout'); this.loggedOut.push(t); }
  async changeOwnPin(_t: string, i: { current_pin: string; new_pin: string }) { this.guard('changePin'); this.changedPin = i; }
  passError: ApiError | null = null; passPeople: Array<{ id: string; name: string; pin: string; role?: string; must?: boolean }> | undefined; passHours = 72; byeCalls = 0; byeHangs = false; pinUsers: string[] = [];
  async pass() {
    this.guard('pass'); if (this.passError) throw this.passError;
    const iat = Date.now();
    return { pass: makePass({ deviceId: DEVICE.device_id, outletId: 'o1', hours: this.passHours, at: iat, people: this.passPeople }), expires_at: new Date(iat + this.passHours * 3_600_000).toISOString() };
  }
  async bye() { this.byeCalls++; if (this.byeHangs) await new Promise(() => undefined); }
}

export function setup(opts: { vaultOk?: boolean; offline?: boolean } = {}) {
  const vault = new MemoryVault(opts.vaultOk ?? true);
  const api = new FakeApi();
  const clock = { t: 1_700_000_000_000 };
  let wiped = 0;
  const platform: PlatformAdapter = {
    vault, host: () => ({ platform: 'windows', osVersion: '11', appVersion: '1.0.0', hostname: 'PC' }),
    async wipeLocalData() { wiped++; },
  };
  const identity = new IdentityStore(vault);
  const files = new MemoryFiles();
  const host = opts.offline ? new OfflineHost({ files, vault, api, coreBaseUrl: 'http://core.test/api/core', host: platform.host, now: () => clock.t, verifyHash: fakeVerify,
    fetch: (async () => { throw new TypeError('fetch failed'); }) as typeof fetch, idleMs: 3_600_000, busyMs: 3_600_000 }) : undefined;
  const agent = new DeviceAgent({ api, platform, identity, now: () => clock.t, heartbeatMs: 3_600_000, idleCheckMs: 3_600_000, minPollMs: 5, retryMs: [3_600_000], pausedRetryMs: 3_600_000, offline: host });
  host?.bindSession(agent);
  host?.subscribe((v) => agent.setSync(v));
  const done = () => { agent.dispose(); void host?.dispose(); };
  return { vault, api, clock, agent, identity, wiped: () => wiped, platform, host, files, done };
}
export const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
