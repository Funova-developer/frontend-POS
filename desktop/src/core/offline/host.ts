import type { DeviceApiPort } from '../api.ts';
import { ApiError, isApiError } from '../errors.ts';
import type { HostInfo, SecretVault } from '../ports.ts';
import { HttpSyncTransport } from '../sync/transport.ts';
import { SyncService } from '../sync/service.ts';
import type { SyncView } from '../sync/view.ts';
import { emptySyncView } from '../sync/view.ts';
import type { CommandType } from '../../vendor/sync-client/index.ts';
import { ReferenceData, type Section } from './data.ts';
import type { FilePort } from './files.ts';
import { PassKeeper, TrustedClock, type VerifyResult } from './pass.ts';
import { SealedStore, StoreKey } from './store.ts';

/** What the host needs to know about the signed-in person, answered by the agent. */
export interface SessionPort {
  hasSession(): boolean;
  sessionUserId(): string | null;
  actor(): { id: string; name: string } | null;
  /** The token the server accepts for syncing (renewed when needed). */
  token(): Promise<string | null>;
}

export interface DeviceFacts { deviceId: string; outletId: string; name: string }

export interface HostOptions {
  files: FilePort; vault: SecretVault; api: DeviceApiPort; coreBaseUrl: string; host: () => HostInfo;
  now?: () => number; fetch?: typeof fetch; verifyHash?: (pin: string, hash: string) => Promise<boolean>;
  idleMs?: number; busyMs?: number; backupEveryMs?: number;
}

/**
 * Everything offline in one place, so the agent only talks to one small interface (`OfflineHooks`).
 *  - keeps the offline pass fresh (a new one when half of its life is gone) and remembers a "not allowed" answer for an hour,
 *  - builds the sync service once the counter knows who it is, and starts and stops it,
 *  - erases all of it when the server says "erase yourself".
 */
export class OfflineHost {
  readonly store: SealedStore;
  readonly clock: TrustedClock;
  readonly pass: PassKeeper;
  readonly data: ReferenceData;
  private readonly key: StoreKey;
  private session: SessionPort | null = null;
  private svc: SyncService | null = null;
  private facts: DeviceFacts | null = null;
  private building: Promise<void> | null = null;
  private fetching = false;
  private ready: Promise<void>;
  private listeners = new Set<(v: SyncView) => void>();
  private stopView: (() => void) | null = null;
  private lastNetwork: boolean | null = null;
  private readonly now: () => number;
  private disposed = false;

  constructor(private readonly o: HostOptions) {
    this.now = o.now ?? Date.now;
    this.key = new StoreKey(o.vault);
    this.store = new SealedStore(o.files, () => this.key.get(), this.now);
    this.clock = new TrustedClock(this.store, this.now);
    this.pass = new PassKeeper({ store: this.store, clock: this.clock, now: this.now, verifyHash: o.verifyHash });
    this.data = new ReferenceData(this.store, this.now);
    // Loading is cheap and never throws: a damaged file is reported through the store's problem list.
    const { clock, pass, data } = this;
    this.ready = (async () => { await clock.load().catch(() => undefined); await pass.load().catch(() => undefined); await data.load().catch(() => undefined); })();
  }

  bindSession(s: SessionPort) { this.session = s; }
  get sync(): SyncService | null { return this.svc; }
  async whenReady() { await this.ready; }

  /* ------------------------------------------------ for the agent ------------------------------------------------ */

  roster(): Array<{ id: string; name: string; role: string; requires_name: boolean }> {
    return this.pass.roster().map((p) => ({ ...p, requires_name: true }));
  }
  canWork() { return this.pass.canWork(); }
  async verify(userId: string | undefined, pin: string): Promise<VerifyResult> { await this.ready; return this.pass.verify(userId, pin); }

  /** The counter learned who it is (after pairing or at start). Builds the sync service once per device. */
  deviceKnown(f: DeviceFacts) {
    if (this.facts && this.facts.deviceId === f.deviceId && this.facts.outletId === f.outletId) { this.facts = f; return; }
    this.facts = f;
    this.building = (this.building ?? Promise.resolve()).then(() => this.build(f)).catch(() => undefined);
  }

  private async build(f: DeviceFacts) {
    await this.ready;
    if (this.svc) { this.stopView?.(); this.svc.dispose(); this.svc = null; }
    if (!this.session) return;
    const s = this.session;
    const transport = new HttpSyncTransport({
      coreBaseUrl: this.o.coreBaseUrl, outletId: f.outletId, terminalId: f.deviceId, token: () => s.token(), fetch: this.o.fetch,
      heartbeatExtras: async () => {
        const h = this.o.host();
        return { name: this.facts?.name ?? f.name, platform: h.platform, app_version: h.appVersion, os_version: h.osVersion, storage_free_mb: await this.store.freeMb().catch(() => null) };
      },
    });
    const svc = new SyncService({
      store: this.store, data: this.data, pass: this.pass, clock: this.clock, transport, deviceId: f.deviceId, now: this.now,
      hasSession: () => s.hasSession(), sessionUserId: () => s.sessionUserId(), actor: () => s.actor(),
      idleMs: this.o.idleMs, busyMs: this.o.busyMs, backupEveryMs: this.o.backupEveryMs,
    });
    await svc.init();
    if (this.disposed || this.facts?.deviceId !== f.deviceId) { svc.dispose(); return; }       // the app closed (or the counter was erased) while this was being built
    if (this.lastNetwork !== null) svc.setNetwork(this.lastNetwork);
    this.stopView = svc.subscribe((v) => { for (const l of this.listeners) { try { l(v); } catch { /* ignore */ } } });
    this.svc = svc;
    svc.start();
  }
  /** The app is closing: stop every timer. Saved work is already on the disk (each record is saved before it is acknowledged). */
  async dispose() {
    this.disposed = true;
    await this.building?.catch(() => undefined);
    this.stopView?.(); this.stopView = null;
    this.svc?.dispose(); this.svc = null;
    this.listeners.clear();
  }
  /** Resolves when the sync service (if any) is built. */
  async whenBuilt() { await this.building; }

  /** The terminal token is fresh: refresh the offline pass if it is time. Never throws. */
  async onToken(deviceToken: string, force = false) {
    await this.ready;
    if (this.fetching || !this.facts || (!force && !this.pass.needsRefresh())) return;
    this.fetching = true;
    try {
      const g = await this.o.api.pass(deviceToken);
      await this.pass.accept(g.pass, { deviceId: this.facts.deviceId, outletId: this.facts.outletId });
      this.svc?.poke();
    } catch (e) {
      if (isApiError(e, 'OFFLINE_NOT_ALLOWED') || (e instanceof ApiError && e.status === 409)) await this.pass.markNotAllowed().catch(() => undefined);
      // anything else (no connection, busy server): the next heartbeat tries again
    } finally { this.fetching = false; }
    this.publishNow();
  }

  network(online: boolean) { this.lastNetwork = online; this.svc?.setNetwork(online); }
  sessionChanged() { this.svc?.sessionChanged(); }

  subscribe(fn: (v: SyncView) => void) {
    this.listeners.add(fn);
    fn(this.svc?.view() ?? emptySyncView());
    return () => { this.listeners.delete(fn); };
  }
  private publishNow() { const v = this.svc?.view(); if (v) for (const l of this.listeners) { try { l(v); } catch { /* ignore */ } } }

  /* ------------------------------------------------ what screens may do ------------------------------------------------ */

  record(type: CommandType, payload: Record<string, unknown>, opts: { orderId?: string } = {}) {
    if (!this.svc) throw new Error('This counter is not ready yet.');
    return this.svc.record(type, payload, opts);
  }
  billNumber() { if (!this.svc) throw new Error('This counter is not ready yet.'); return this.svc.billNumber(); }
  section(name: Section) { return this.svc?.section(name) ?? this.data.get(name); }
  syncNow() { this.svc?.poke(); }

  /** Erase every local copy: queue, menu, pass, PIN locks, the key. */
  async wipe() {
    this.stopView?.(); this.stopView = null;
    const svc = this.svc; this.svc = null; this.facts = null;
    if (svc) { await svc.wipe().catch(() => undefined); svc.dispose(); }
    await this.store.wipeAll().catch(() => undefined);
    await this.pass.clear().catch(() => undefined);
    await this.data.clear().catch(() => undefined);
    await this.key.destroy().catch(() => undefined);
    for (const l of this.listeners) { try { l(emptySyncView()); } catch { /* ignore */ } }
  }
}
