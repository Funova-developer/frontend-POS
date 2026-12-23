import { SyncEngine, TransportError, type Command, type CommandResult, type CommandType, type Storage, type Transport } from '../../vendor/sync-client/index.ts';
import type { ReferenceData, Section } from '../offline/data.ts';
import { SECTIONS } from '../offline/data.ts';
import type { PassKeeper, TrustedClock } from '../offline/pass.ts';
import type { SealedStore } from '../offline/store.ts';
import { emptySyncView, labelOf, type AttentionItem, type SyncView } from './view.ts';

/** A refusal with a sentence the cashier can read. `code` is for the screen's logic. */
export class SyncError extends Error {
  constructor(readonly code: 'NOT_READY' | 'BLOCKED' | 'OFFLINE_LIMIT' | 'DISK_FULL' | 'NO_SERIES' | 'TOO_BIG' | 'NOT_SAVED', message: string) { super(message); this.name = 'SyncError'; }
}

export interface SyncServiceOptions {
  store: SealedStore; data: ReferenceData; pass: PassKeeper; clock: TrustedClock; transport: Transport;
  deviceId: string;
  timezone?: string;
  /** Is somebody signed in who has a token the server accepts? */
  hasSession: () => boolean;
  /** The id of the person that token belongs to (the "token holder"). Work by anybody else is vouched for by the offline pass. */
  sessionUserId: () => string | null;
  /** Who is working at the counter right now. */
  actor: () => { id: string; name: string } | null;
  now?: () => number;
  idleMs?: number;     // between rounds when nothing is waiting
  busyMs?: number;     // between rounds when work is waiting
  backupEveryMs?: number;
}

/** The engine's saved state lives in the sealed store under one name. */
class SealedStorage implements Storage {
  constructor(private readonly store: SealedStore, private readonly name = 'engine') {}
  load() { return this.store.read(this.name); }
  save(state: string) { return this.store.write(this.name, state); }
}

const MAX_PAYLOAD = 256 * 1024;
const ATTENTION_DAYS = 7;

/**
 * Offline work for one counter. It wraps the backend's engine (durable queue, safe retries, own bill numbers) and adds what a real app needs
 * around it: the sealed storage, a first download of the menu, keeping that copy fresh, the offline pass, dated backups, and a plain
 * description of all of it for the screen.
 *
 *  - `record()` is the ONLY way the screens write work. It returns after the work is safely on the disk, never before.
 *  - Sending needs somebody signed in (a token). Work simply waits, in order, until there is one, and is never sent twice.
 */
export class SyncService {
  private engine!: SyncEngine;
  private readonly now: () => number;
  private listeners = new Set<(v: SyncView) => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> | null = null;
  private started = false;
  private again = false;
  private network: boolean | null = null;
  private lastError: string | null = null;
  private authReason: 'none' | 'signin' | 'not_allowed' = 'none';
  private problems: AttentionItem[] = [];
  private stale = new Set<Section>();
  private lastFreeMb: number | null = null;
  private lastFreeAt = 0;
  private lastPassExpiry: string | null | undefined;
  private lastBackupTry = 0;
  private storeBroken: string | null = null;
  private firstSyncError: string | null = null;
  private view_: SyncView = emptySyncView();
  private offStop = new Set<() => void>();

  constructor(private readonly o: SyncServiceOptions) { this.now = o.now ?? Date.now; }

  /* ------------------------------------------------ start and stop ------------------------------------------------ */

  async init() {
    const { store, data, pass, clock } = this.o;
    store.onProblem(() => this.publish());
    await clock.load();
    await pass.load();
    await data.load();
    try { const raw = await store.read('attention'); if (raw) this.problems = (JSON.parse(raw) as AttentionItem[]).filter((p) => this.now() - new Date(p.at).getTime() < ATTENTION_DAYS * 86_400_000); } catch { this.problems = []; }
    try { const raw = await store.read('ref-stale'); if (raw) this.stale = new Set((JSON.parse(raw) as Section[]).filter((s) => (SECTIONS as readonly string[]).includes(s))); } catch { this.stale = new Set(); }
    const tz = (data.get('menu') as { timezone?: string } | null)?.timezone;
    this.engine = new SyncEngine({
      storage: new SealedStorage(store), transport: this.o.transport, deviceId: this.o.deviceId, timezone: tz ?? this.o.timezone ?? 'Asia/Kolkata',
      now: this.now, batchSize: 50,
      getPass: () => {
        // The pass goes along only when somebody other than the token holder did some of the work.
        const holder = this.o.sessionUserId();
        return this.engine.pending().some((c) => c.actor_id && c.actor_id !== holder) ? this.o.pass.rawToken() : undefined;
      },
    });
    this.offStop.add(this.engine.onResult((r, c) => this.onResult(r, c)));
    this.offStop.add(this.engine.onStatus(() => this.publish()));
    try { await this.engine.init(); } catch (e) { this.storeBroken = 'The saved work on this computer could not be read.'; this.lastError = String((e as Error).message ?? e); }
    this.publish();
    return this;
  }

  start() {
    if (this.started) return;
    this.started = true;
    this.schedule(200);
    this.publish();
  }
  stop() {
    this.started = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.publish();
  }
  dispose() { this.stop(); for (const f of this.offStop) f(); this.offStop.clear(); this.listeners.clear(); }

  private schedule(ms: number) {
    if (!this.started) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; void this.runOnce(); }, ms);
  }
  /** Something happened (work was recorded, somebody signed in, the connection came back): do a round soon. */
  poke() { if (!this.started) return; if (this.running) { this.again = true; return; } this.schedule(50); }

  /** The app learned about the connection from another source (the terminal heartbeat). */
  setNetwork(online: boolean) {
    const was = this.network;
    this.network = online;
    if (was !== online) { this.publish(); if (online) this.poke(); }
  }
  /** Somebody signed in or out: sending may now be possible (or not). */
  sessionChanged() { this.authReason = 'none'; if (this.engine) this.engine.clearAuthNeeded(); this.publish(); this.poke(); }

  private runOnce(): Promise<void> {
    if (this.running) return this.running;
    this.running = (async () => {
      let next = this.o.idleMs ?? 15_000;
      try { next = await this.cycle(); } catch (e) { this.lastError = this.say(e); } finally { this.running = null; }
      if (this.again) { this.again = false; next = Math.min(next, 100); }
      this.publish();
      this.schedule(next);
    })();
    return this.running;
  }

  /* ------------------------------------------------ one round ------------------------------------------------ */

  /** One round of work. Returns how long to wait before the next. Public so tests can drive it step by step. */
  async cycle(): Promise<number> {
    try { return await this.cycleInner(); } finally { this.publish(); }
  }

  private async cycleInner(): Promise<number> {
    const idle = this.o.idleMs ?? 15_000, busy = this.o.busyMs ?? 1_000;
    await this.o.clock.tick();
    await this.maintenance();
    const pending = this.engine.pending().length;
    if (!this.o.hasSession()) {
      this.authReason = pending > 0 || !this.o.data.isComplete() ? 'signin' : 'none';
      return pending > 0 ? 2_000 : idle;
    }
    this.authReason = 'none';
    // The first download of the menu, taxes, floors and the counter's own bill numbers. Without them no order can be made offline.
    if (!this.o.data.isComplete() || !this.engine.series) {
      try { await this.firstSync(); this.firstSyncError = null; } catch (e) { return this.afterError(e, idle); }
    }
    const r = await this.engine.tick();
    if (!r.ok) return this.afterError(r.error ?? new Error('failed'), r.retryInMs || idle);
    this.lastError = null; this.network = true;
    try {
      if (r.pulled) {
        if (r.pulled.orders.length) await this.o.data.applyOrders(r.pulled.orders);
        for (const s of r.pulled.stale_sections ?? []) if ((SECTIONS as readonly string[]).includes(s)) this.stale.add(s as Section);
        await this.refreshStale();
        if (r.pulled.has_more) return 100;
      }
      this.storeBroken = null;
    } catch (e) {
      if (e instanceof TransportError) return this.afterError(e, idle);
      this.storeBroken = 'The data on this computer could not be saved. Free some space on the disk.'; this.lastError = this.say(e);
    }
    await this.healthUpdate();
    return this.engine.pending().length > 0 ? busy : idle;
  }

  private async firstSync() {
    const boot = await this.o.transport.bootstrap();
    await this.o.data.applyBootstrap(boot);
    await this.engine.syncSeries();
  }

  private async refreshStale() {
    if (!this.stale.size) return;
    const want = [...this.stale];
    const boot = await this.o.transport.bootstrap(want);
    await this.o.data.applyBootstrap(boot);
    this.stale.clear();
    await this.o.store.write('ref-stale', '[]');
  }

  private afterError(e: unknown, wait: number): number {
    if (e instanceof TransportError) {
      if (e.kind === 'auth') {
        this.authReason = e.status === 403 ? 'not_allowed' : 'signin';
        this.lastError = e.status === 403 ? 'The person signed in here may not send work from a counter. Sign in as a cashier or manager.' : null;
        return Math.max(wait, 3_000);
      }
      if (e.kind === 'network') { this.network = false; this.lastError = null; return Math.min(Math.max(wait, 2_000), 30_000); }
      this.lastError = 'The server is busy. Trying again shortly.';
      return Math.max(wait, 3_000);
    }
    this.lastError = this.say(e);
    return Math.max(wait, 5_000);
  }
  private say(e: unknown) { return e instanceof Error ? e.message : 'Something went wrong.'; }

  private async healthUpdate() {
    const exp = this.o.pass.expiresAtMs();
    const iso = exp ? new Date(exp).toISOString() : null;
    if (iso !== this.lastPassExpiry) { this.lastPassExpiry = iso; await this.engine.setHealth({ passExpiresAt: iso }); }
  }

  /** Dated backups of the queue, once a day. A failed backup never stops the work. */
  private async maintenance() {
    const t = this.now();
    if (t - this.lastFreeAt > 300_000) { this.lastFreeAt = t; this.lastFreeMb = await this.o.store.freeMb().catch(() => null); }
    const every = this.o.backupEveryMs ?? 86_400_000;
    const age = this.engine.status().backup_age_days;
    if ((age === null || age * 86_400_000 >= every) && t - this.lastBackupTry > 600_000) {
      this.lastBackupTry = t;
      try { const at = await this.o.store.backup(['engine', 'attention']); if (at) await this.engine.setHealth({ lastBackupAt: new Date(at).toISOString() }); } catch { /* try again in ten minutes */ }
    }
  }

  /* ------------------------------------------------ what the screens call ------------------------------------------------ */

  private guard(forWork: boolean) {
    if (!this.started || !this.engine) throw new SyncError('NOT_READY', 'This counter is not ready yet. Wait a moment.');
    const st = this.engine.status();
    if (st.state === 'blocked') throw new SyncError('BLOCKED', `A manager stopped this counter from working${st.block_reason ? `: ${st.block_reason}` : ''}. Ask them to allow it again.`);
    if (forWork && this.lastFreeMb !== null && this.lastFreeMb < 5) throw new SyncError('DISK_FULL', 'This computer is almost out of disk space. Free some space before taking more orders.');
    // The rules of this counter decide how long it may work without the server. No pass yet (never fetched) does not stop a signed-in cashier;
    // a pass that says "not allowed", has ended, or whose clock was turned back does.
    const ps = this.o.pass.state();
    if (forWork && (this.network === false || st.offline_since) && (ps.notAllowed || (ps.present && !ps.valid))) {
      throw new SyncError('OFFLINE_LIMIT', 'This counter has been offline for longer than its rules allow. Connect to the internet to continue.');
    }
  }

  /** Writes one piece of work (an order, a payment...). Resolves only when it is safely on the disk. */
  async record(type: CommandType, payload: Record<string, unknown>, opts: { orderId?: string } = {}): Promise<{ id: string; seq: number }> {
    this.guard(true);
    if (JSON.stringify(payload).length > MAX_PAYLOAD) throw new SyncError('TOO_BIG', 'That is too much to save at once.');
    const who = this.o.actor();
    let cmd: Command;
    try { cmd = await this.engine.enqueue(type, payload, { orderId: opts.orderId, actorId: who?.id, actorName: who?.name }); }
    catch (e) { throw new SyncError('NOT_SAVED', 'It could not be saved on this computer, so nothing was done. Check the free space on the disk and try again.'); void e; }
    this.poke();
    return { id: cmd.id, seq: cmd.seq };
  }

  /** The next bill number of this counter. Gap-free, and still the same after a restart. */
  async billNumber(): Promise<string> {
    this.guard(true);
    if (!this.engine.series) {
      if (this.network !== false && this.o.hasSession()) { try { await this.engine.syncSeries(); } catch { /* handled below */ } }
      if (!this.engine.series) throw new SyncError('NO_SERIES', 'Connect to the internet once so this counter gets its own bill numbers.');
    }
    try { return await this.engine.reserveBillNumber(); } catch { throw new SyncError('NOT_SAVED', 'It could not be saved on this computer, so no bill number was used. Check the free space on the disk.'); }
  }

  /** The answer the server gave for one piece of work (order number, bill number...), when it has one. */
  resultOf(commandId: string): CommandResult | undefined { return this.engine?.resultOf(commandId); }
  /** For screens that read the menu, floors and so on without the internet. */
  section(name: Section) { return this.o.data.get(name); }
  openOrders() { return this.o.data.openOrders(); }
  pendingCommands() { return this.engine ? this.engine.pending() : []; }
  dataSummary() { return this.o.data.summary(); }

  subscribe(fn: (v: SyncView) => void) { this.listeners.add(fn); fn(this.view_); return () => { this.listeners.delete(fn); }; }
  view(): SyncView { return this.view_; }

  /** Erases everything this counter holds (the server said "erase yourself"). */
  async wipe() {
    this.stop();
    await this.o.store.wipeAll();
    this.problems = []; this.stale.clear();
    this.view_ = emptySyncView();
    this.publish();
  }

  /* ------------------------------------------------ answers of the server ------------------------------------------------ */

  private onResult(r: CommandResult, c: Command) {
    if (r.status !== 'rejected' && r.status !== 'attention' && r.status !== 'blocked') return;
    this.problems.push({ id: r.id, label: labelOf(c.type), message: r.message ?? r.code ?? 'A manager must look at this.', at: c.at, status: r.status });
    if (this.problems.length > 100) this.problems.shift();
    void this.o.store.write('attention', JSON.stringify(this.problems)).catch(() => undefined);
  }

  /* ------------------------------------------------ the description for the screen ------------------------------------------------ */

  private publish() {
    if (!this.engine) return;
    const st = this.engine.status();
    const pass = this.o.pass.state();
    const data = this.o.data.summary();
    const notes = this.o.store.getProblems().map((p) => p.detail);
    const hasSession = this.o.hasSession();
    let state: SyncView['state'];
    if (!this.started) state = 'off';
    else if (this.storeBroken) state = 'store_problem';
    else if (st.state === 'blocked') state = 'blocked';
    else if (!data.complete && (this.network === false || !hasSession || st.state === 'offline' || st.state === 'auth_required')) state = 'first_sync';
    else if (this.network === false || st.state === 'offline') state = 'offline';
    else if (st.pending > 0 && (!hasSession || st.state === 'auth_required' || this.authReason !== 'none')) state = 'waiting_sign_in';
    else if (st.state === 'syncing') state = 'syncing';
    else state = 'online';
    this.view_ = {
      state, pending: st.pending, dead: st.dead, attention: this.problems.length || st.open_attention, offlineSince: st.offline_since, lastSyncAt: st.last_sync_at,
      passHoursLeft: pass.hoursLeft, passPeople: pass.people, offlineAllowed: !pass.notAllowed, backupAgeDays: st.backup_age_days,
      clockOff: st.clock_off, clockRolledBack: this.o.clock.rolledBack(), blockedReason: st.block_reason, canSend: hasSession && this.authReason === 'none',
      dataReady: data.complete, data: { menuItems: data.menuItems, categories: data.categories, tables: data.tables, openOrders: data.openOrders, printers: data.printers, updatedAt: data.updatedAt },
      lastError: this.storeBroken ?? this.lastError, problems: this.problems.slice(-20).reverse(), storeNotes: notes.slice(-3), storageFreeMb: this.lastFreeMb,
      queue: this.engine.pending().slice(0, 20).map((c) => ({ id: c.id, label: labelOf(c.type), at: c.at, offline: c.offline })),
    };
    for (const l of this.listeners) { try { l(this.view_); } catch { /* ignore */ } }
  }
}
