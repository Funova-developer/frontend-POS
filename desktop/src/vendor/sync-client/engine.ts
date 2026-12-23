import { TransportError, type Command, type CommandResult, type CommandType, type PullReply, type Series, type Status, type Storage, type Transport } from './types.ts';

type Stored = {
  v: 1; deviceId: string; nextSeq: number; queue: Command[]; dead: Array<Command & { error: string }>; series: Series | null; cursor: number; cursors: Record<string, number>; revisions: Record<string, string>;
  offlineSince: string | null; lastSyncAt: string | null; lastBackupAt: string | null; passExpiresAt: string | null; clockOffsetMs: number; clockOff: boolean; openAttention: number;
  blocked: string | null; results: Record<string, CommandResult>; resultOrder: string[];
};

export type EngineOptions = {
  storage: Storage; transport: Transport; deviceId: string;
  /** The terminal clock. Replaced in tests. */
  now?: () => number;
  random?: () => number;
  /** The outlet's time zone: the financial year (and so the bill numbers) changes at midnight on 1 April there. */
  timezone?: string;
  batchSize?: number; backoffBaseMs?: number; backoffMaxMs?: number;
  /** Where the app keeps the offline pass: sent with a batch when staff signed in offline. */
  getPass?: () => string | undefined;
  makeId?: () => string;
};

const emptyState = (deviceId: string): Stored => ({ v: 1, deviceId, nextSeq: 1, queue: [], dead: [], series: null, cursor: 0, cursors: {}, revisions: {}, offlineSince: null, lastSyncAt: null, lastBackupAt: null,
  passExpiresAt: null, clockOffsetMs: 0, clockOff: false, openAttention: 0, blocked: null, results: {}, resultOrder: [] });

/** "MAA/2627/00004": the same shape the server checks. */
export const formatBillNumber = (code: string, fy: string, n: number) => `${code}/${fy}/${String(n).padStart(5, '0')}`;

/** The financial year label ("2627") of a moment in the outlet's time zone: April to March. */
export function financialYearOf(ms: number, timezone = 'Asia/Kolkata') {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const start = Number(p.month) >= 4 ? Number(p.year) : Number(p.year) - 1;
  const yy = (n: number) => String(n % 100).padStart(2, '0');
  return `${yy(start)}${yy(start + 1)}`;
}

/**
 * The offline engine of one terminal.
 *
 *  - `enqueue` writes the command to the Storage BEFORE it returns: after that, a crash or a power cut loses nothing.
 *  - `tick` sends the queue in order, in batches. A command is removed only after the server's answer says it has it (applied, or held for a manager). A lost answer
 *    just means the same commands are sent again: the server knows them by `id` and does nothing twice.
 *  - Bill numbers are reserved here, one after the other, from the terminal's own series. They survive restarts.
 *  - The app drives it: call `tick()` on a timer and after each enqueue; `start()` does that for you.
 */
export class SyncEngine {
  private o: Required<Pick<EngineOptions, 'batchSize' | 'backoffBaseMs' | 'backoffMaxMs'>> & EngineOptions;
  private s: Stored;
  private failures = 0;
  private running: Promise<TickResult> | null = null;
  private listeners = new Set<(s: Status) => void>();
  private resultListeners = new Set<(r: CommandResult, c: Command) => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private syncing = false;
  private writing: Promise<void> = Promise.resolve();
  private batchNow = 0;

  constructor(o: EngineOptions) {
    const set = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));   // an option left undefined means "the default"
    this.o = { batchSize: 50, backoffBaseMs: 1000, backoffMaxMs: 60_000, ...set } as SyncEngine['o'];
    this.s = emptyState(o.deviceId);
    this.batchNow = this.o.batchSize;
  }

  private now() { return (this.o.now ?? Date.now)(); }
  private rnd() { return (this.o.random ?? Math.random)(); }
  private id() { return (this.o.makeId ?? (() => globalThis.crypto.randomUUID()))(); }

  /** Loads what was saved. Call once at start. */
  async init() {
    const raw = await this.o.storage.load();
    if (raw) { const parsed = JSON.parse(raw) as Stored; if (parsed.v === 1 && parsed.deviceId === this.o.deviceId) this.s = { ...emptyState(this.o.deviceId), ...parsed }; }
    this.emit();
    return this;
  }

  // FUNOVA PATCH 1: one failed save (disk full) must not make every later save fail too: the next write starts a fresh chain.
  private persist(): Promise<void> {
    const json = JSON.stringify(this.s);
    const run = this.writing.catch(() => undefined).then(() => this.o.storage.save(json));
    this.writing = run;
    return run;
  }

  // ------------------------------------------------------------------------------------------------------------ the queue
  /** Queues a command. Resolves when it is safely stored; sending happens later. */
  async enqueue(type: CommandType, payload: Record<string, unknown>, o: { orderId?: string; actorId?: string; actorName?: string } = {}): Promise<Command> {
    const cmd: Command = { id: this.id(), seq: this.s.nextSeq++, type, at: new Date(this.now()).toISOString(), offline: this.s.offlineSince !== null || (this.s.queue.length > 0 && this.failures > 0),
      payload, ...(o.orderId && { order_id: o.orderId }), ...(o.actorId && { actor_id: o.actorId }), ...(o.actorName && { actor_name: o.actorName }) };
    this.s.queue.push(cmd);
    try { await this.persist(); } catch (e) {
      // FUNOVA PATCH 2: not saved means not queued. Without this the screen says "could not save", the person tries again, and the first copy is sent later too (two sales).
      this.s.queue = this.s.queue.filter((c) => c.id !== cmd.id);
      if (this.s.nextSeq === cmd.seq + 1) this.s.nextSeq = cmd.seq;
      this.emit();
      throw e;
    }
    this.emit();
    return cmd;
  }

  /** The next bill number, taken from this terminal's own series. Never repeats, never skips on this terminal, survives a restart. */
  async reserveBillNumber(): Promise<string> {
    const se = this.s.series;
    if (!se) throw new Error('NO_SERIES: connect once to get this terminal\'s bill numbers (syncSeries)');
    const fy = financialYearOf(this.now(), this.o.timezone);
    if (fy !== se.fy) { se.fy = fy; se.next_number = 1; }                 // a new financial year starts again at 1
    const n = se.next_number++;
    // FUNOVA PATCH 3: a number that could not be saved is given back, so the bill numbers of this counter never have a gap.
    try { await this.persist(); } catch (e) { se.next_number = n; throw e; }
    return formatBillNumber(se.code, se.fy, n);
  }

  /** Learns the terminal's series from the server (needs the connection once). Never moves the counter backwards. */
  async syncSeries() {
    const b = await this.o.transport.bootstrap(['series']);
    const server = b.series as Series;
    const local = this.s.series;
    this.s.series = !local || local.fy !== server.fy || local.code !== server.code ? { ...server } : { ...server, next_number: Math.max(local.next_number, server.next_number) };
    await this.persist();
    return this.s.series;
  }

  // ------------------------------------------------------------------------------------------------------------ one round
  /** One round: send what waits, hear what changed, report health. Safe to call often: a round that is running is joined, not repeated. */
  tick(): Promise<TickResult> {
    if (this.running) return this.running;
    this.running = this.round().finally(() => { this.running = null; });
    return this.running;
  }

  private async round(): Promise<TickResult> {
    this.syncing = true; this.emit();
    try {
      let sent = 0;
      // Everything that has no final answer yet is offered, oldest first: the cloud (or a hub) knows each command by its id, so a command it already has is answered, not done again.
      // When a hub holds some commands, this also brings their final answers back.
      for (let from = 0; from < this.s.queue.length;) {
        const batch = this.s.queue.slice(from, from + Math.min(this.batchNow, this.s.queue.length - from));
        const before = this.s.queue.length;
        const reply = await this.pushBatch(batch);
        if (reply === 'split') continue;
        sent += batch.length;
        from += batch.length - (before - this.s.queue.length);      // the ones that were answered for good have left the queue; the ones held at a hub stay
      }
      const hb = await this.o.transport.heartbeat({ client_now: new Date(this.now()).toISOString(), offline_since: this.s.offlineSince, pending_count: this.s.queue.length,
        oldest_pending_at: this.s.queue[0]?.at ?? null, last_backup_at: this.s.lastBackupAt, pass_expires_at: this.s.passExpiresAt });
      this.s.clockOffsetMs = hb.clock_offset_ms; this.s.clockOff = hb.clock_off; this.via = (hb as { via?: string }).via === 'hub' ? 'hub' : this.via === 'hub' && this.holders > 0 ? 'hub' : 'cloud';
      this.s.blocked = hb.device_status === 'blocked' ? (hb.block_reason ?? 'blocked') : null;
      let pulled: PullReply | null = null;
      if (!this.s.blocked) {
        pulled = await this.o.transport.pull({ cursor: this.s.cursors.cloud ?? this.s.cursor, cursors: this.s.cursors, revisions: this.s.revisions });
        const source = pulled.source ?? 'cloud';
        this.s.cursors[source] = pulled.cursor; if (source === 'cloud') { this.s.cursor = pulled.cursor; this.s.revisions = pulled.revisions; }
        await this.finish(pulled.results ?? []);
      }
      this.cameBack();
      await this.persist();
      return { ok: true, sent, pulled, retryInMs: 0 };
    } catch (e) {
      return this.failed(e);
    } finally { this.syncing = false; this.emit(); }
  }

  private async pushBatch(batch: Command[]): Promise<PushOk | 'split'> {
    let reply;
    try {
      reply = await this.o.transport.push({ batch_id: this.id(), client_now: new Date(this.now()).toISOString(), offline_since: this.s.offlineSince, commands: batch, ...(this.o.getPass?.() && { pass: this.o.getPass!() }) });
    } catch (e) {
      // A request the server finds malformed: find the command that is wrong and park it, so it cannot hold up the others.
      if (e instanceof TransportError && e.kind === 'client') {
        if (batch.length > 1) { this.batchNow = Math.max(1, Math.ceil(batch.length / 2)); return 'split'; }
        this.s.queue = this.s.queue.filter((c) => c.id !== batch[0]!.id);
        this.s.dead.push({ ...batch[0]!, error: e.message });
        await this.persist();
        return 'split';
      }
      throw e;
    }
    const byId = new Map(batch.map((c) => [c.id, c]));
    this.holders = reply.via === 'hub' ? reply.results.filter((r) => r.status === 'queued').length : 0; this.via = reply.via === 'hub' ? 'hub' : 'cloud';
    await this.finish(reply.results, byId);
    this.s.openAttention = reply.open_attention; this.s.clockOffsetMs = reply.clock_offset_ms; this.s.clockOff = reply.clock_off;
    if (reply.device_blocked) this.s.blocked = 'blocked';
    this.s.lastSyncAt = new Date(this.now()).toISOString();
    this.batchNow = this.o.batchSize;
    await this.persist();
    return reply as unknown as PushOk;
  }

  /** A final answer ends a command; "queued" (a hub has it, the cloud has not answered yet) does not: the terminal keeps its own copy until then. */
  private async finish(results: CommandResult[], known?: Map<string, Command>) {
    const done = new Set<string>();
    for (const r of results) {
      if (r.status === 'queued') continue;
      const c = known?.get(r.id) ?? this.s.queue.find((x) => x.id === r.id); if (!c) continue;
      this.remember(r); done.add(r.id);
      for (const l of this.resultListeners) { try { l(r, c); } catch { /* the app's listener must not stop the sync */ } }
    }
    if (done.size) { this.s.queue = this.s.queue.filter((c) => !done.has(c.id)); await this.persist(); }
  }
  /** How many commands a hub holds for the cloud right now (from the last push). */
  holders = 0; via: 'cloud' | 'hub' = 'cloud';

  private remember(r: CommandResult) {
    this.s.results[r.id] = r; this.s.resultOrder.push(r.id);
    while (this.s.resultOrder.length > 500) delete this.s.results[this.s.resultOrder.shift()!];
  }

  private cameBack() { this.failures = 0; this.authNeeded = false; this.s.offlineSince = null; this.s.lastSyncAt = new Date(this.now()).toISOString(); }

  private async failed(e: unknown): Promise<TickResult> {
    if (!(e instanceof TransportError)) throw e;
    if (e.kind === 'auth') { this.authNeeded = true; return { ok: false, sent: 0, pulled: null, retryInMs: this.delay(e), error: e }; }
    this.failures++;
    if (this.s.offlineSince === null) this.s.offlineSince = new Date(this.now()).toISOString();
    await this.persist();
    return { ok: false, sent: 0, pulled: null, retryInMs: this.delay(e), error: e };
  }
  authNeeded = false;
  private delay(e: TransportError) {
    if (e.retryAfterMs) return e.retryAfterMs;
    const base = Math.min(this.o.backoffMaxMs, this.o.backoffBaseMs * 2 ** Math.min(this.failures, 10));
    return Math.round(base * (0.5 + this.rnd() / 2));                    // jitter, so a whole street of terminals does not call at the same second
  }

  // ------------------------------------------------------------------------------------------------------------ what the app can ask
  /** The answer of the server to a command (`result.order_no`, `bill_number`...), kept for the last 500. */
  resultOf(commandId: string) { return this.s.results[commandId]; }
  /** Called for every answer. The app updates its screen: "order 14" instead of "B1-0001". */
  onResult(fn: (r: CommandResult, c: Command) => void) { this.resultListeners.add(fn); return () => this.resultListeners.delete(fn); }
  onStatus(fn: (s: Status) => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  /** Commands the server could not even read (a bug). Kept for support. */
  deadCommands() { return [...this.s.dead]; }
  pending() { return [...this.s.queue]; }
  get series() { return this.s.series ? { ...this.s.series } : null; }
  get cursor() { return this.s.cursor; }
  get cursors() { return { ...this.s.cursors }; }

  /** The app tells when it last made a backup and until when the offline pass lets staff in, so the manager sees it. */
  async setHealth(h: { lastBackupAt?: string | null; passExpiresAt?: string | null }) {
    if (h.lastBackupAt !== undefined) this.s.lastBackupAt = h.lastBackupAt;
    if (h.passExpiresAt !== undefined) this.s.passExpiresAt = h.passExpiresAt;
    await this.persist(); this.emit();
  }

  status(): Status {
    const now = this.now();
    const state = this.authNeeded ? 'auth_required' : this.s.blocked ? 'blocked' : this.syncing ? 'syncing' : this.holders > 0 || (this.via === 'hub' && this.s.queue.length > 0) ? 'hub' : this.s.offlineSince ? 'offline' : 'online';
    return { state, pending: this.s.queue.length, dead: this.s.dead.length, offline_since: this.s.offlineSince, last_sync_at: this.s.lastSyncAt, open_attention: this.s.openAttention,
      clock_offset_ms: this.s.clockOffsetMs, clock_off: this.s.clockOff, block_reason: this.s.blocked, at_hub: this.holders, via: this.via,
      pass_hours_left: this.s.passExpiresAt ? Math.round(((new Date(this.s.passExpiresAt).getTime() - now) / 3_600_000) * 10) / 10 : null,
      backup_age_days: this.s.lastBackupAt ? Math.round(((now - new Date(this.s.lastBackupAt).getTime()) / 86_400_000) * 10) / 10 : null };
  }
  private emit() { const st = this.status(); for (const l of this.listeners) { try { l(st); } catch { /* ignore */ } } }

  /** Runs rounds forever: at once when something is queued, otherwise every `everyMs`; after a failure with the backoff. */
  start(everyMs = 15_000) {
    const loop = async () => {
      const r = await this.tick().catch(() => ({ ok: false, retryInMs: 5000 } as TickResult));
      this.timer = setTimeout(loop, r.ok ? everyMs : Math.max(500, r.retryInMs));
    };
    void loop();
  }
  stop() { if (this.timer) clearTimeout(this.timer); this.timer = null; }
  /** After a new sign-in. */
  clearAuthNeeded() { this.authNeeded = false; this.emit(); }
}

type PushOk = { ok: true };
export type TickResult = { ok: boolean; sent: number; pulled: PullReply | null; retryInMs: number; error?: TransportError };
