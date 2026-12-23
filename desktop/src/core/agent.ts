import { challengeMessage, signMessage } from './crypto.ts';
import { ApiError, NetworkError, isApiError } from './errors.ts';
import type { DescribedDevice, DeviceApiPort, KeyInfo } from './api.ts';
import type { IdentityStore } from './identity.ts';
import type { PlatformAdapter } from './ports.ts';
import { initialState, type AppState, type Banner, type StaffEntry } from './shared.ts';
import type { VerifyResult } from './offline/pass.ts';
import { readPairingCode, versionIsOlder, weakPinReason } from './util.ts';
import type { SyncView } from './sync/view.ts';

/** What the agent needs from the offline layer. Everything is optional in tests: without it the app simply needs the internet. */
export interface OfflineHooks {
  /** The people who may sign in while the server cannot be reached (from the signed offline pass). */
  roster(): StaffEntry[];
  canWork(): boolean;
  /** Resolves when the saved pass has been read from disk (at start-up the first answer must wait for it). */
  whenReady(): Promise<void>;
  verify(userId: string | undefined, pin: string): Promise<VerifyResult>;
  deviceKnown(f: { deviceId: string; outletId: string; name: string }): void;
  /** The terminal token is fresh: time to refresh the offline pass if needed. */
  /** `force`: fetch a new one now (a PIN was just changed, so the old list is out of date). */
  onToken(deviceToken: string, force?: boolean): Promise<void>;
  network(online: boolean): void;
  sessionChanged(): void;
  wipe(): Promise<void>;
}

export interface AgentOptions {
  offline?: OfflineHooks;
  api: DeviceApiPort;
  platform: PlatformAdapter;
  identity: IdentityStore;
  now?: () => number;
  heartbeatMs?: number;     // how often a connected terminal tells the server it is alive
  idleCheckMs?: number;     // how often it checks for an idle lock
  minPollMs?: number;       // never poll the pairing status faster than this
  retryMs?: number[];       // waits between tries when the server cannot be reached
  pausedRetryMs?: number;
}

type Staff = { accessToken: string; refreshToken: string; expiresAt: number; userId: string; userName: string };
const PIN_RE = /^\d{4,8}$/;

/**
 * The brain of the counter app, with no screen and no Electron in it. It owns the secrets (private key, the terminal's token, the
 * signed-in person's token) and publishes only a safe description of itself (`AppState`).
 *
 *   pair (two ways) -> prove who it is (signed challenge) -> keep alive (heartbeat) -> staff sign in with a PIN -> lock when idle
 *   server says "paused" -> stop; "removed" or "reset" -> erase local data, confirm, forget (or stay paired after a reset)
 *
 * Everything it needs from outside comes through `api`, `platform` and `identity`, so it is tested in plain Node.
 */
export class DeviceAgent {
  private state: AppState;
  private listeners = new Set<(s: AppState) => void>();
  private readonly api: DeviceApiPort;
  private readonly platform: PlatformAdapter;
  private readonly identity: IdentityStore;
  private readonly now: () => number;
  private readonly heartbeatMs: number;
  private readonly idleCheckMs: number;
  private readonly minPollMs: number;
  private readonly retryMs: number[];
  private readonly pausedRetryMs: number;
  private readonly hooks: OfflineHooks | undefined;

  // Secrets: memory only, never written anywhere, never published.
  private deviceToken: string | null = null;
  private deviceTokenExpiresAt = 0;
  private staff: Staff | null = null;
  private outlet: string | null = null;
  private deviceIdValue: string | null = null;

  private lastActivity = 0;
  private lastContact: number | null = null;
  private lastPersistedContact = 0;
  private failures = 0;
  private retryIndex = 0;
  private connecting: Promise<void> | null = null;
  private wiping = false;
  private disposed = false;
  private authFailures = 0;
  private heartbeatTimer: ReturnType<typeof setTimeout> | null = null;
  private idleTimer: ReturnType<typeof setInterval> | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private pollGeneration = 0;

  constructor(o: AgentOptions) {
    this.api = o.api; this.platform = o.platform; this.identity = o.identity; this.hooks = o.offline;
    this.now = o.now ?? Date.now;
    this.heartbeatMs = o.heartbeatMs ?? 15_000;
    this.idleCheckMs = o.idleCheckMs ?? 5_000;
    this.minPollMs = o.minPollMs ?? 2_000;
    this.retryMs = o.retryMs ?? [3_000, 6_000, 12_000, 30_000, 60_000];
    this.pausedRetryMs = o.pausedRetryMs ?? 30_000;
    this.state = initialState(this.platform.host().appVersion);
  }

  /* ------------------------------------------------ state ------------------------------------------------ */

  getState(): AppState { return this.state; }
  subscribe(l: (s: AppState) => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  private set(patch: Partial<AppState>) {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) { try { l(this.state); } catch { /* a broken listener must not break the app */ } }
  }
  private banner(tone: 'info' | 'warning' | 'danger', text: string): Banner { return { tone, text }; }

  dispose() {
    this.disposed = true;
    this.stopTimers();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.listeners.clear();
  }
  private stopTimers() {
    if (this.heartbeatTimer) clearTimeout(this.heartbeatTimer);
    if (this.idleTimer) clearInterval(this.idleTimer);
    if (this.pollTimer) clearTimeout(this.pollTimer);
    this.heartbeatTimer = this.idleTimer = this.pollTimer = null;
    this.pollGeneration++;
  }

  /* ------------------------------------------------ start ------------------------------------------------ */

  private justPaired = false;

  async init(): Promise<void> {
    if (!this.identity.available()) {
      this.set({ phase: 'unsupported', message: 'This computer cannot keep secrets safely, so Funova will not run here. Sign in to Windows with your own account and try again.' });
      return;
    }
    const d = await this.identity.load();
    this.lastContact = d.last_contact_at;
    this.set({ lastUserId: d.last_user_id });
    if (d.device) {
      this.showDevice(d.device);
      await this.connect();
    } else if (d.pairing && new Date(d.pairing.expires_at).getTime() > this.now()) {
      this.showPairing(d.pairing);
      this.schedulePoll();
      this.set({ phase: 'awaiting_approval' });
    } else {
      if (d.pairing) await this.identity.update((x) => { x.pairing = null; });
      this.set({ phase: 'unpaired' });
    }
  }

  private async keyInfo(): Promise<KeyInfo> {
    const [key, d] = [await this.identity.ensureKey(), await this.identity.load()];
    const h = this.platform.host();
    return { public_key: key.publicKey, install_id: d.install_id, platform: h.platform.slice(0, 40), app_version: h.appVersion.slice(0, 40), os_version: h.osVersion.slice(0, 40) };
  }

  private showDevice(d: DescribedDevice) {
    this.outlet = d.outlet?.id ?? null;
    this.deviceIdValue = d.device_id;
    if (d.outlet?.id) this.hooks?.deviceKnown({ deviceId: d.device_id, outletId: d.outlet.id, name: d.name });
    this.set({
      device: { name: d.name, kind: d.kind, station: d.station ?? null, outlet: d.outlet?.name ?? '', business: d.tenant?.name ?? '', seriesNo: d.series_no },
      policy: { pin_length: d.policy.pin_length, pin_mode: d.policy.pin_mode, idle_lock_minutes: d.policy.idle_lock_minutes, offline_hours: d.policy.offline_hours },
    });
  }
  private showPairing(p: { code: string; match_number: string; expires_at: string }) {
    this.set({ pairing: { code: p.code, matchNumber: p.match_number, link: `funova://pair?code=${p.code.replace(/-/g, '')}`, expiresAt: p.expires_at } });
  }

  /* ------------------------------------------------ pairing ------------------------------------------------ */

  async showEnterCode() { if (this.canChoosePairing()) this.set({ phase: 'enter_code', message: null }); }
  async backToStart() {
    if (!this.canChoosePairing()) return;
    this.stopTimers();
    await this.identity.update((d) => { d.pairing = null; });
    this.set({ phase: 'unpaired', pairing: null, message: null });
  }
  private canChoosePairing() { return ['unpaired', 'enter_code', 'awaiting_approval', 'pairing_expired'].includes(this.state.phase); }

  /** Way B: this computer shows a code; a manager approves it in the back office with the 4-digit number. */
  async startPairing(): Promise<void> {
    if (!this.canChoosePairing() || this.state.busy) return;
    this.stopTimers();
    this.set({ busy: true, message: null });
    try {
      const res = await this.api.requestPairing(await this.keyInfo());
      await this.identity.update((d) => { d.pairing = { request_id: res.request_id, poll_secret: res.poll_secret, code: res.code, match_number: res.match_number, expires_at: res.expires_at, poll_every_seconds: res.poll_every_seconds }; });
      this.showPairing(res);
      this.set({ phase: 'awaiting_approval' });
      this.schedulePoll();
    } catch (e) {
      this.set({ message: this.explain(e, 'Could not start pairing.') });
    } finally { this.set({ busy: false }); }
  }
  async newPairingCode() { await this.startPairing(); }

  private schedulePoll() {
    const gen = ++this.pollGeneration;
    const run = async () => {
      if (this.disposed || gen !== this.pollGeneration) return;
      const p = (await this.identity.load()).pairing;
      if (!p) return;
      let wait = Math.max(this.minPollMs, p.poll_every_seconds * 1000);
      try {
        const s = await this.api.pairStatus({ request_id: p.request_id, poll_secret: p.poll_secret });
        if (gen !== this.pollGeneration) return;
        if (s.status === 'approved') {
          await this.identity.setDevice(s.device);
          this.lastContact = this.now();
          this.justPaired = true;
          this.set({ pairing: null, message: null });
          this.showDevice(s.device);
          this.stopTimers();
          await this.connect();
          return;
        }
        if (s.status === 'expired' || s.status === 'cancelled') {
          await this.identity.update((d) => { d.pairing = null; });
          this.set({ phase: 'pairing_expired', pairing: null, message: s.status === 'cancelled' ? 'That request was cancelled.' : 'The code ran out of time.' });
          return;
        }
        this.set({ online: true });
      } catch (e) {
        if (gen !== this.pollGeneration) return;
        if (e instanceof NetworkError) this.set({ online: false });
        else if (isApiError(e) && e.status === 429) wait = Math.max(wait, (e.retryAfterSeconds ?? 5) * 1000);
        else if (isApiError(e, 'PAIRING_CODE_INVALID') || (e instanceof ApiError && e.status === 404)) {
          await this.identity.update((d) => { d.pairing = null; });
          this.set({ phase: 'pairing_expired', pairing: null, message: 'That request is no longer valid.' });
          return;
        }
      }
      if (!this.disposed && gen === this.pollGeneration) this.pollTimer = setTimeout(() => void run(), wait);
    };
    this.pollTimer = setTimeout(() => void run(), this.minPollMs);
  }

  /** Way A: a manager made a code (and a QR); it is typed here. */
  async enterCode(input: string): Promise<void> {
    if (!['enter_code', 'unpaired', 'pairing_expired'].includes(this.state.phase) || this.state.busy) return;
    const code = readPairingCode(input);
    if (!code) { this.set({ message: 'That does not look like a Funova pairing code. It has 8 letters and numbers, like K7QM-4TXD.' }); return; }
    this.set({ busy: true, message: null });
    try {
      const info = await this.api.claim({ ...(await this.keyInfo()), code });
      try {
        await this.identity.setDevice(info);
      } catch {
        this.set({ message: 'The code worked, but this computer could not save it. Ask a manager to remove this terminal and pair again.' });
        return;
      }
      this.lastContact = this.now();
      this.justPaired = true;
      this.showDevice(info);
      this.set({ busy: false });
      await this.connect();
    } catch (e) {
      this.set({ message: this.explain(e, 'Could not pair with that code.') });
    } finally { this.set({ busy: false }); }
  }

  /* ------------------------------------------------ proving who it is ------------------------------------------------ */

  /** Signs the server's one-time question with the private key. */
  private async answer(deviceId: string) {
    const key = (await this.identity.load()).key;
    if (!key) throw new ApiError(401, 'DEVICE_AUTH_FAILED', 'This terminal has no key.');
    const ch = await this.api.challenge(deviceId);
    return { challenge_id: ch.challenge_id, signature: signMessage(key.privateKey, challengeMessage(ch.message_prefix, deviceId, ch.challenge_id, ch.nonce)) };
  }

  /** (Re)connect: prove identity, get the terminal's token, learn the rules and the staff list. One at a time. */
  connect(): Promise<void> {
    if (this.connecting) return this.connecting;
    this.connecting = this.doConnect().finally(() => { this.connecting = null; });
    return this.connecting;
  }

  private async doConnect(): Promise<void> {
    if (this.disposed || this.wiping) return;
    const d = await this.identity.load();
    if (!d.device || !d.key) return;
    const wasWorking = ['signed_in', 'choose_pin', 'sign_in', 'locked', 'welcome'].includes(this.state.phase);
    if (!wasWorking) this.set({ phase: 'connecting', message: null });
    try {
      let a;
      try { a = await this.answer(d.device.device_id); } catch (e) {
        if (isApiError(e, 'DEVICE_AUTH_FAILED')) { await this.terminalUnknown(); return; }   // the server has never heard of this terminal
        throw e;
      }
      const grant = await this.api.token({ device_id: d.device.device_id, ...a, app_version: this.platform.host().appVersion, os_version: this.platform.host().osVersion });
      this.authFailures = 0;
      this.deviceToken = grant.access_token;
      this.deviceTokenExpiresAt = this.now() + grant.expires_in * 1000;
      await this.identity.update((x) => { x.device = grant.device; x.last_contact_at = this.now(); });
      this.contactOk();
      this.showDevice(grant.device);
      this.set({ minAppVersion: grant.min_app_version ?? null });
      if (grant.wipe_required) { await this.wipe('reset'); return; }
      if (versionIsOlder(this.platform.host().appVersion, grant.min_app_version)) { this.requireUpdate(); return; }
      void this.hooks?.onToken(grant.access_token);
      await this.refreshStaff(true);
      if (!['signed_in', 'choose_pin', 'locked', 'welcome'].includes(this.state.phase)) this.set({ phase: this.justPaired ? 'welcome' : 'sign_in', banner: null });
      else this.set({ banner: null });
      this.startLoops();
    } catch (e) {
      await this.connectFailed(e);
    }
  }

  private async connectFailed(e: unknown) {
    if (isApiError(e, 'DEVICE_REVOKED')) { await this.wipe('removed', (e.details as { wipe_required?: boolean } | undefined)?.wipe_required !== false); return; }
    if (isApiError(e, 'DEVICE_SUSPENDED') || (e instanceof ApiError && e.status === 403)) { this.pause(e instanceof ApiError ? e.message : 'This terminal is paused.'); return; }
    if (isApiError(e, 'DEVICE_AUTH_FAILED')) {
      if (++this.authFailures >= 3) { this.pause('This terminal could not prove who it is. Ask a manager to remove it in the back office and pair it again.', false); return; }
      this.scheduleRetry(); return;
    }
    if (e instanceof NetworkError) {
      this.markOffline();
      if (this.state.phase === 'starting' || this.state.phase === 'connecting') {
        // No internet at start-up: people who are on the offline pass can still sign in.
        if (!(await this.offerOfflineSignIn())) this.set({ message: 'No connection to the server. Trying again...' });
      }
      this.scheduleRetry(); return;
    }
    if (isApiError(e) && e.status === 429) { this.set({ message: 'The server asked this counter to wait a moment. Trying again...' }); this.scheduleRetry((e.retryAfterSeconds ?? 5) * 1000); return; }
    this.set({ message: this.explain(e, 'Could not connect.') });
    this.scheduleRetry();
  }

  /** Shows the name list from the offline pass. False when there is no usable pass (the screen then just waits for the connection). */
  private async offerOfflineSignIn(): Promise<boolean> {
    const h = this.hooks;
    if (h) await h.whenReady().catch(() => undefined);
    if (!h || this.state.phase === 'must_reconnect' || !h.canWork()) return false;
    const staff = h.roster();
    if (staff.length === 0) return false;
    this.set({ phase: 'sign_in', staff, message: null, policy: this.state.policy ? { ...this.state.policy, pin_mode: 'name_pin' } : this.state.policy,
      banner: this.banner('warning', 'No internet. You can still sign in and take orders. Everything is sent when the connection is back.') });
    return true;
  }

  private scheduleRetry(ms?: number) {
    if (this.disposed || this.wiping) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    const wait = ms ?? this.retryMs[Math.min(this.retryIndex++, this.retryMs.length - 1)]!;
    this.retryTimer = setTimeout(() => { this.retryTimer = null; void this.connect(); }, wait);
  }

  private contactOk() {
    this.failures = 0; this.retryIndex = 0;
    this.hooks?.network(true);
    this.lastContact = this.now();
    if (!this.state.online) this.set({ online: true, banner: null });
    else if (this.state.online !== true) this.set({ online: true });
    // The saved copy is refreshed at most every 5 minutes (it is only used to enforce the offline limit after a restart).
    if (this.now() - this.lastPersistedContact > 300_000) {
      this.lastPersistedContact = this.now();
      void this.identity.touchContact(this.lastContact).catch(() => undefined);
    }
  }

  private markOffline() {
    this.hooks?.network(false);
    if (this.state.online) this.set({ online: false, banner: this.banner('warning', 'No connection to the server.') });
    this.enforceOfflineLimit();
  }

  /** The rules say how long a terminal may work without the server. Past that, staff are signed out and nobody can sign in until it reconnects. */
  private enforceOfflineLimit() {
    const p = this.state.policy;
    if (!p || this.state.online) return;
    const since = this.lastContact ?? 0;
    if (this.now() - since <= p.offline_hours * 3_600_000) return;
    this.dropStaff(false);
    this.set({ phase: 'must_reconnect', user: null, message: p.offline_hours === 0 ? 'This terminal needs the internet to work. Reconnect to continue.' : `This terminal has been offline for more than ${p.offline_hours} hours. Reconnect to continue.` });
  }

  private requireUpdate() {
    this.dropStaff(true);
    this.stopLoops();
    this.set({ phase: 'update_required', message: 'This app is too old for your business. Install the latest version to continue.' });
  }

  private pause(message: string, retry = true) {
    this.dropStaff(false);
    this.stopLoops();
    this.set({ phase: 'paused', user: null, message, online: true });
    if (retry) this.scheduleRetry(this.pausedRetryMs);
  }

  /** The server does not know this terminal at all (its record is gone). Nothing to confirm: erase and start over. */
  private async terminalUnknown() {
    await this.wipe('removed', false);
  }

  /* ------------------------------------------------ keeping alive ------------------------------------------------ */

  private startLoops() {
    if (this.disposed) return;
    this.stopLoops();
    this.lastActivity = this.now();
    const beat = async () => {
      if (this.disposed || this.wiping) return;
      await this.heartbeat();
      if (!this.disposed && !this.wiping && this.heartbeatTimer !== null) this.heartbeatTimer = setTimeout(() => void beat(), this.heartbeatMs);
    };
    this.heartbeatTimer = setTimeout(() => void beat(), this.heartbeatMs);
    this.idleTimer = setInterval(() => this.checkIdle(), this.idleCheckMs);
  }
  private stopLoops() {
    if (this.heartbeatTimer) clearTimeout(this.heartbeatTimer);
    if (this.idleTimer) clearInterval(this.idleTimer);
    this.heartbeatTimer = this.idleTimer = null;
  }

  async heartbeat(): Promise<void> {
    if (!this.deviceToken || this.wiping || this.connecting) return;
    if (this.deviceTokenExpiresAt - this.now() < 300_000) { await this.connect(); return; }
    try {
      const r = await this.api.heartbeat(this.deviceToken, this.platform.host().appVersion);
      this.contactOk();
      void this.hooks?.onToken(this.deviceToken);
      this.set({ minAppVersion: r.min_app_version ?? null });
      if (r.wipe_required) { await this.wipe('reset'); return; }
      if (versionIsOlder(this.platform.host().appVersion, r.min_app_version)) { this.requireUpdate(); return; }
      if (this.state.phase === 'must_reconnect') await this.connect();
    } catch (e) {
      if (isApiError(e, 'DEVICE_TOKEN_INVALID')) { this.deviceToken = null; await this.connect(); return; }
      if (isApiError(e, 'DEVICE_REVOKED', 'DEVICE_SUSPENDED') || (e instanceof ApiError && e.status === 403)) { await this.connectFailed(e); return; }
      if (e instanceof NetworkError || (e instanceof ApiError && e.status >= 500)) {
        if (++this.failures >= 2) this.markOffline();
        return;
      }
    }
  }

  /** The screen tells us a key was pressed or a touch happened. Anything else (mouse moves of nobody) never resets the idle timer. */
  activity() { this.lastActivity = this.now(); }

  checkIdle() {
    const p = this.state.policy;
    if ((this.state.phase !== 'signed_in' && this.state.phase !== 'choose_pin') || !p || p.idle_lock_minutes <= 0) return;
    if (this.now() - this.lastActivity >= p.idle_lock_minutes * 60_000) void this.lock();
  }

  /* ------------------------------------------------ staff ------------------------------------------------ */

  private async refreshStaff(quiet = false) {
    if (!this.deviceToken) return;
    try {
      const s = await this.api.staff(this.deviceToken);
      this.set({ staff: s.staff.map((x) => ({ id: x.id, name: x.name, role: x.role, requires_name: x.requires_name })),
        policy: this.state.policy ? { ...this.state.policy, pin_mode: s.pin_mode, pin_length: s.pin_length } : this.state.policy });
    } catch (e) { if (!quiet) throw e; if (isApiError(e, 'DEVICE_REVOKED', 'DEVICE_SUSPENDED')) throw e; }
  }

  async signIn(input: { pin: string; userId?: string }): Promise<void> {
    if (!['sign_in', 'locked'].includes(this.state.phase) || this.state.busy) return;
    if (this.state.pinLockedUntil && new Date(this.state.pinLockedUntil).getTime() > this.now()) return;
    if (!PIN_RE.test(input.pin)) { this.set({ message: 'A PIN is 4 to 8 digits.' }); return; }
    const needsName = this.state.policy?.pin_mode === 'name_pin' || this.state.staff.find((s) => s.id === input.userId)?.requires_name;
    if (needsName && !input.userId) { this.set({ message: 'Pick your name first, then type your PIN.' }); return; }
    // No connection (or no terminal token yet): the signed offline pass decides. Otherwise the server does.
    if (this.hooks && (this.state.online === false || !this.deviceToken)) { await this.offlineSignIn(input); return; }
    if (!this.deviceToken) { this.set({ message: 'Not connected yet. Please wait a moment.' }); await this.connect(); return; }
    this.set({ busy: true, message: null });
    try {
      let r;
      try { r = await this.api.pinLogin(this.deviceToken, { pin: input.pin, ...(input.userId && { user_id: input.userId }) }); }
      catch (e) {
        if (!isApiError(e, 'DEVICE_TOKEN_INVALID')) throw e;
        this.deviceToken = null; await this.connect();                       // the terminal token ran out: renew once, then try again
        if (!this.deviceToken) throw e;
        r = await this.api.pinLogin(this.deviceToken, { pin: input.pin, ...(input.userId && { user_id: input.userId }) });
      }
      await this.finishSignIn(r);
    } catch (e) {
      if (isApiError(e, 'PIN_LOCKED') || (e instanceof ApiError && e.status === 429)) {
        const secs = e.retryAfterSeconds ?? Number((e.details as { retry_after_seconds?: number } | undefined)?.retry_after_seconds ?? 30);
        this.set({ pinLockedUntil: new Date(this.now() + secs * 1000).toISOString(), message: e.message });
      } else if (isApiError(e, 'DEVICE_REVOKED', 'DEVICE_SUSPENDED')) await this.connectFailed(e);
      else if (e instanceof NetworkError) {
        this.markOffline();
        if (this.hooks) await this.offlineSignIn(input);                    // the connection dropped just now: try the offline pass
        else this.set({ message: 'No connection. Signing in needs the internet right now.' });
      }
      else this.set({ message: this.explain(e, 'That PIN was not accepted.') });
    } finally { this.set({ busy: false }); }
  }

  /** Name + PIN checked against the signed offline pass (no network). The previous session, if any, stays as the one that sends the work. */
  private async offlineSignIn(input: { pin: string; userId?: string }): Promise<void> {
    const h = this.hooks;
    if (!h) return;
    const wasBusy = this.state.busy;
    if (!wasBusy) this.set({ busy: true, message: null });
    try {
      const r = await h.verify(input.userId, input.pin);
      if (!r.ok) {
        if (r.code === 'LOCKED' && r.lockedUntil) this.set({ pinLockedUntil: r.lockedUntil, message: r.message });
        else this.set({ message: r.code === 'WRONG_PIN' && r.triesLeft !== undefined ? `${r.message} ${r.triesLeft} ${r.triesLeft === 1 ? 'try' : 'tries'} left.` : r.message });
        return;
      }
      this.lastActivity = this.now();
      await this.identity.update((d) => { d.last_user_id = r.user.id; }).catch(() => undefined);
      this.set({ user: { id: r.user.id, name: r.user.name }, lastUserId: r.user.id, pinLockedUntil: null, lockedAt: null, message: null, needsCode: false,
        phase: 'signed_in', offlineSession: this.staff?.userId !== r.user.id });
      h.sessionChanged();
    } finally { if (!wasBusy) this.set({ busy: false }); }
  }

  /** The connection is back and somebody signed in offline: one online PIN check gives the session that can send their work. The PIN is never kept. */
  async upgradeSession(input: { pin: string }): Promise<void> {
    const u = this.state.user;
    if (!u || !this.state.offlineSession || this.state.busy) return;
    if (!PIN_RE.test(input.pin)) { this.set({ message: 'A PIN is 4 to 8 digits.' }); return; }
    if (!this.deviceToken || !this.state.online) { this.set({ message: 'No connection yet. Try again when the internet is back.' }); return; }
    this.set({ busy: true, message: null });
    try {
      const r = await this.api.pinLogin(this.deviceToken, { pin: input.pin, user_id: u.id });
      if (r.user.id !== u.id) { this.set({ message: 'That PIN belongs to someone else.' }); return; }
      const old = this.staff;
      this.staff = { accessToken: r.access_token, refreshToken: r.refresh_token ?? '', expiresAt: this.now() + (r.expires_in ?? 900) * 1000, userId: r.user.id, userName: r.user.name };
      if (old) void this.api.logout(old.accessToken).catch(() => undefined);
      this.set({ offlineSession: false, message: null });
      this.hooks?.sessionChanged();
    } catch (e) {
      if (isApiError(e, 'PIN_LOCKED') || (e instanceof ApiError && e.status === 429)) this.set({ message: e.message });
      else if (e instanceof NetworkError) { this.markOffline(); this.set({ message: 'No connection. Try again when the internet is back.' }); }
      else this.set({ message: this.explain(e, 'That PIN was not accepted.') });
    } finally { this.set({ busy: false }); }
  }

  private async finishSignIn(r: { access_token: string; refresh_token?: string; expires_in?: number; user: { id: string; name: string }; pin_must_change?: boolean }) {
    this.contactOk();
    // A screen lock keeps the last person's session alive so the printers keep working. Whoever signs in next replaces it.
    if (this.staff) void this.api.logout(this.staff.accessToken).catch(() => undefined);
    this.staff = { accessToken: r.access_token, refreshToken: r.refresh_token ?? '', expiresAt: this.now() + (r.expires_in ?? 900) * 1000, userId: r.user.id, userName: r.user.name };
    this.lastActivity = this.now();
    await this.identity.update((d) => { d.last_user_id = r.user.id; }).catch(() => undefined);
    this.set({ user: { id: r.user.id, name: r.user.name }, lastUserId: r.user.id, pinLockedUntil: null, lockedAt: null, message: null, needsCode: false,
      phase: r.pin_must_change ? 'choose_pin' : 'signed_in', offlineSession: false });
    this.hooks?.sessionChanged();
  }

  /** Owners and managers: email and password (and the authenticator code when they use one). The session is the same till-only session a PIN makes. */
  async signInWithPassword(input: { email: string; password: string; code?: string; recoveryCode?: string }): Promise<void> {
    if (!['sign_in', 'locked'].includes(this.state.phase) || this.state.busy) return;
    if (!/^\S+@\S+$/.test(input.email.trim())) { this.set({ message: 'Type your email address.' }); return; }
    if (!input.password) { this.set({ message: 'Type your password.' }); return; }
    if (!this.deviceToken) { this.set({ message: 'Not connected yet. Please wait a moment.' }); await this.connect(); return; }
    const body = { email: input.email.trim(), password: input.password,
      ...(input.code?.trim() && { code: input.code.trim() }), ...(input.recoveryCode?.trim() && { recovery_code: input.recoveryCode.trim() }) };
    this.set({ busy: true, message: null });
    try {
      let r;
      try { r = await this.api.passwordLogin(this.deviceToken, body); }
      catch (e) {
        if (!isApiError(e, 'DEVICE_TOKEN_INVALID')) throw e;
        this.deviceToken = null; await this.connect();
        if (!this.deviceToken) throw e;
        r = await this.api.passwordLogin(this.deviceToken, body);
      }
      await this.finishSignIn(r);
    } catch (e) {
      if (isApiError(e, 'MFA_CODE_REQUIRED')) this.set({ needsCode: true, message: null });
      else if (isApiError(e, 'MFA_CODE_INVALID')) this.set({ needsCode: true, message: 'That code is not correct. Check the code in your authenticator app.' });
      else if (isApiError(e, 'DEVICE_REVOKED', 'DEVICE_SUSPENDED')) await this.connectFailed(e);
      else if (e instanceof ApiError && e.status === 429) this.set({ message: e.message });
      else if (e instanceof NetworkError) { this.markOffline(); this.set({ message: 'No connection. Signing in needs the internet right now.' }); }
      else if (isApiError(e, 'NOT_WORKING_HERE')) this.set({ message: e.message });
      else this.set({ message: this.explain(e, 'Could not sign in.') });
    } finally { this.set({ busy: false }); }
  }

  /** From the "this counter is ready" screen to the people list. */
  async continueFromWelcome(): Promise<void> {
    if (this.state.phase !== 'welcome') return;
    this.justPaired = false;
    this.set({ phase: 'sign_in', message: null });
  }

  async changeOwnPin(input: { currentPin: string; newPin: string }): Promise<void> {
    if (this.state.phase !== 'choose_pin' && this.state.phase !== 'signed_in') return;
    if (!this.staff || this.state.busy) return;
    const min = this.state.policy?.pin_length ?? 4;
    if (!PIN_RE.test(input.currentPin)) { this.set({ message: 'Type the PIN you just used.' }); return; }
    if (!/^\d+$/.test(input.newPin) || input.newPin.length < min || input.newPin.length > 8) { this.set({ message: `Your new PIN needs ${min} to 8 digits.` }); return; }
    if (input.newPin === input.currentPin) { this.set({ message: 'Choose a different PIN from the one you were given.' }); return; }
    const weak = weakPinReason(input.newPin);
    if (weak) { this.set({ message: weak }); return; }
    this.set({ busy: true, message: null });
    try {
      await this.api.changeOwnPin(this.staff.accessToken, { current_pin: input.currentPin, new_pin: input.newPin });
      this.contactOk();
      if (this.deviceToken) void this.hooks?.onToken(this.deviceToken, true);     // the offline list still has "must choose a PIN" for this person
      this.lastActivity = this.now();
      this.set({ phase: 'signed_in', message: null });
    } catch (e) {
      if (e instanceof NetworkError) this.set({ message: 'No connection. Try again in a moment.' });
      else this.set({ message: this.explain(e, 'Could not change the PIN.') });
    } finally { this.set({ busy: false }); }
  }

  /** Forget the signed-in person. `tellServer` also ends their session there (best effort: a lost call must never keep a screen open). */
  private dropStaff(tellServer: boolean) {
    const s = this.staff;
    this.staff = null;
    if (s && tellServer) void this.api.logout(s.accessToken).catch(() => undefined);
    this.set({ user: null, offlineSession: false });
    this.hooks?.sessionChanged();
  }

  /**
   * "Lock" hides the screen and nothing more: the session stays in this program's memory (never on screen, never on disk) so slips
   * keep printing while the counter is locked. "Switch user" (signOut) ends the session on the server.
   */
  async lock(): Promise<void> {
    if (this.state.phase !== 'signed_in' && this.state.phase !== 'choose_pin') return;
    this.set({ user: null });
    this.set({ phase: 'locked', lockedAt: new Date(this.now()).toISOString(), message: null });
    await this.refreshStaff(true).catch(() => undefined);
  }

  async signOut(): Promise<void> {
    if (this.state.phase !== 'signed_in' && this.state.phase !== 'choose_pin') return;
    // Somebody who signed in offline does not own the session that sends the work, so leaving does not end it.
    if (this.state.offlineSession) { this.set({ user: null, offlineSession: false }); this.hooks?.sessionChanged(); }
    else this.dropStaff(true);
    this.set({ phase: 'sign_in', message: null, needsCode: false });
    await this.refreshStaff(true).catch(() => undefined);
  }

  /** The token the print hub works with, kept fresh. Only the main process ever calls this; it is never published. */
  private refreshing: Promise<void> | null = null;
  async printToken(): Promise<string | null> {
    const s = this.staff;
    if (!s) return null;
    if (s.refreshToken && s.expiresAt - this.now() < 60_000) {
      this.refreshing ??= this.renewStaff(s).finally(() => { this.refreshing = null; });
      await this.refreshing;
    }
    return this.staff?.accessToken ?? null;
  }
  private async renewStaff(s: Staff): Promise<void> {
    try {
      const r = await this.api.refresh(s.refreshToken);
      if (this.staff === s) this.staff = { ...s, accessToken: r.access_token, refreshToken: r.refresh_token, expiresAt: this.now() + r.expires_in * 1000 };
    } catch (e) {
      if (e instanceof NetworkError) return;                                  // offline: try again at the next call
      if (this.staff !== s) return;
      this.staff = null;                                                       // the server ended this session (signed out elsewhere, disabled, expired)
      this.hooks?.sessionChanged();
      if (this.state.offlineSession) return;                                   // a person signed in offline keeps working; they type their PIN once to send the work
      if (this.state.phase === 'signed_in' || this.state.phase === 'choose_pin') this.set({ user: null, phase: 'sign_in', message: 'Your session ended. Please sign in again.' });
      else this.set({ user: null });
    }
  }
  /* what the offline layer asks the agent (see OfflineHost) */
  hasSession() { return this.staff !== null; }
  sessionUserId() { return this.staff?.userId ?? null; }
  actor() { return this.state.user; }
  token() { return this.printToken(); }
  setSync(v: SyncView | null) { if (!this.disposed) this.set({ sync: v }); }

  /** The app is closing: the back office shows this counter as offline at once instead of after a minute. Never waits long. */
  async bye(timeoutMs = 1500): Promise<void> {
    const t = this.deviceToken;
    if (!t) return;
    await Promise.race([this.api.bye(t).catch(() => undefined), new Promise<void>((r) => setTimeout(r, timeoutMs))]);
  }

  /** The print hub reports here; the screen shows it. */
  setPrinting(v: AppState['printing']) { if (!this.disposed) this.set({ printing: v }); }
  /** Which outlet this counter works for (the print server needs it). */
  outletId(): string | null { return this.outlet; }
  deviceId(): string | null { return this.deviceIdValue; }

  /** The "Try again" button on any waiting screen. */
  async retry() {
    if (['connecting', 'paused', 'must_reconnect', 'update_required'].includes(this.state.phase) || this.deviceToken === null) {
      this.retryIndex = 0; this.authFailures = 0;
      await this.connect();
    }
  }

  /* ------------------------------------------------ removed or reset ------------------------------------------------ */

  /**
   * "removed": the terminal is gone from the business. Erase local data, tell the server it is erased, then forget who we were.
   * "reset": a manager asked for a clean slate but kept the pairing: erase, confirm, and carry on as the same terminal.
   */
  private async wipe(kind: 'removed' | 'reset', confirmWithServer = true): Promise<void> {
    if (this.wiping) return;
    this.wiping = true;
    this.stopLoops();
    if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = null; }
    this.dropStaff(false);
    this.deviceToken = null;
    this.set({ phase: 'wiping', user: null, staff: [], message: kind === 'removed' ? 'This terminal was removed. Erasing its data...' : 'A manager reset this terminal. Erasing its data...' });
    try {
      await this.hooks?.wipe().catch(() => undefined);
      await this.platform.wipeLocalData();
      const d = await this.identity.load();
      if (confirmWithServer && d.device && d.key) {
        try {
          const a = await this.answer(d.device.device_id);
          await this.api.confirmWipe({ device_id: d.device.device_id, ...a });
        } catch (e) {
          // Cannot tell the server right now: stay in "wiping" and try again, rather than forgetting before the server knows.
          if (e instanceof NetworkError || (isApiError(e) && (e.status >= 500 || e.status === 429))) {
            this.wiping = false;
            this.set({ online: false, message: 'Data erased. Waiting for the connection to tell the server...' });
            this.retryTimer = setTimeout(() => { this.retryTimer = null; void this.wipe(kind, confirmWithServer); }, this.retryMs[Math.min(this.retryIndex++, this.retryMs.length - 1)]!);
            return;
          }
          // Any other answer (already confirmed, not recognised): the server has nothing more to learn from us.
        }
      }
      if (kind === 'removed') {
        await this.identity.forgetDevice();
        this.set({ phase: 'unpaired', device: null, policy: null, pairing: null, lastUserId: null, online: true,
          message: null, banner: this.banner('danger', 'This terminal was removed from the business. Pair it again to use it.') });
      } else {
        this.wiping = false;
        this.set({ banner: this.banner('info', 'This terminal was reset by a manager.'), message: null });
        this.scheduleRetry(10);      // not awaited: we may be running inside connect() itself
      }
    } finally { this.wiping = false; }
  }

  /* ------------------------------------------------ words ------------------------------------------------ */

  private explain(e: unknown, fallback: string): string {
    if (e instanceof NetworkError) return 'Could not reach the server. Check the internet and try again.';
    if (e instanceof ApiError) {
      if (e.status === 429) return e.message || 'Too many tries. Wait a minute.';
      if (e.code === 'BAD_SERVER_ANSWER') return e.message;
      return e.message || fallback;
    }
    return fallback;
  }
}
