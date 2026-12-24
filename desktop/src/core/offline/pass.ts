import { z } from 'zod';
import { argon2Verify } from 'hash-wasm';
import type { SealedStore } from './store.ts';

/**
 * The offline pass: a list the server signs, saying who may sign in on this counter while the internet is down and what each person may do.
 * It holds the argon2 hash of each PIN (never the PIN), is valid for the "offline hours" of the counter's rules, and is kept only in the sealed
 * store. Signing in offline is always "name, then PIN".
 *
 * This file also holds the three things that make offline sign-in safe:
 *  - the clock cannot be turned back to stretch a pass (we remember the latest time we ever saw),
 *  - wrong PINs lock a person for a while, and that survives a restart of the app,
 *  - a person who must still choose their own PIN cannot sign in offline.
 */
const entry = z.object({
  id: z.string(), name: z.string(), pin_hash: z.string(), role: z.string().default(''), requires_name: z.boolean().optional(), pin_must_change: z.boolean().default(false),
  perms: z.array(z.string()).default([]), limits: z.record(z.string(), z.unknown()).default({}),
});
const claims = z.object({
  sub: z.string(), tid: z.string(), oid: z.string(), kind: z.string(), series_no: z.number(), policy: z.record(z.string(), z.unknown()).default({}),
  roster: z.array(entry), iat: z.number(), exp: z.number(),
});
export type PassClaims = z.infer<typeof claims>;
export type RosterEntry = z.infer<typeof entry>;

/** Reads what the pass says. It does NOT check the signature: the pass came from our server over https and sits in the sealed store; the server checks the signature when the work is sent. */
export function decodePass(token: string): PassClaims {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[1]!.length > 200_000) throw new Error('This is not an offline pass.');
  const json = JSON.parse(Buffer.from(parts[1]!, 'base64url').toString('utf8'));
  return claims.parse(json);
}

/** The time that counts for expiry: never earlier than the latest time this computer ever showed (so turning the clock back gains nothing). */
export class TrustedClock {
  private high = 0;
  private persistedHigh = 0;
  constructor(private readonly store: SealedStore, private readonly wall: () => number = Date.now) {}
  async load() {
    try { const raw = await this.store.read('clock'); if (raw) this.high = this.persistedHigh = Number(JSON.parse(raw).high) || 0; } catch { /* start from now */ }
    await this.tick();
  }
  /** Call often (every sync round, every sign-in). Saves the latest time at most once a minute. */
  async tick() {
    const n = this.wall();
    if (n > this.high) this.high = n;
    if (this.high - this.persistedHigh >= 60_000) { this.persistedHigh = this.high; await this.store.write('clock', JSON.stringify({ high: this.high })).catch(() => undefined); }
  }
  /** Time moved back by more than 10 minutes since we last looked: the clock was changed (or the battery died). */
  rolledBack() { return this.wall() < this.high - 600_000; }
  effective() { return Math.max(this.wall(), this.high); }
}

export type VerifyResult =
  | { ok: true; user: { id: string; name: string; role: string }; perms: string[]; limits: Record<string, unknown> }
  | { ok: false; code: 'NO_PASS' | 'EXPIRED' | 'CLOCK' | 'UNKNOWN_USER' | 'WRONG_PIN' | 'LOCKED' | 'MUST_CHANGE' | 'NOT_ALLOWED'; message: string; lockedUntil?: string; triesLeft?: number };

type Locks = Record<string, { fails: number; until: number; rounds: number }>;
const MAX_FAILS = 5;

export interface PassOptions {
  store: SealedStore; clock: TrustedClock; now?: () => number;
  /** Checks a PIN against an argon2 hash. Replaced in tests. */
  verifyHash?: (pin: string, hash: string) => Promise<boolean>;
}

export class PassKeeper {
  private token: string | null = null;
  private parsed: PassClaims | null = null;
  private fetchedAt = 0;
  private notAllowed = false;
  private locks: Locks = {};
  private recent: number[] = [];
  private readonly now: () => number;
  private readonly verifyHash: (pin: string, hash: string) => Promise<boolean>;
  constructor(private readonly o: PassOptions) {
    this.now = o.now ?? Date.now;
    this.verifyHash = o.verifyHash ?? (async (pin, hash) => { try { return await argon2Verify({ password: pin, hash }); } catch { return false; } });
  }

  async load() {
    try {
      const raw = await this.o.store.read('pass');
      if (raw) { const d = JSON.parse(raw) as { token: string; fetchedAt: number; notAllowed?: boolean }; this.fetchedAt = d.fetchedAt; this.notAllowed = Boolean(d.notAllowed); if (d.token) { this.parsed = decodePass(d.token); this.token = d.token; } }
    } catch { this.token = null; this.parsed = null; }
    try { const raw = await this.o.store.read('pin-locks'); if (raw) this.locks = JSON.parse(raw) as Locks; } catch { this.locks = {}; }
  }
  private save() { return this.o.store.write('pass', JSON.stringify({ token: this.token, fetchedAt: this.fetchedAt, notAllowed: this.notAllowed })); }

  /** Stores a new pass from the server. A pass for another terminal or outlet is refused. */
  async accept(token: string, expect: { deviceId: string; outletId?: string | null }) {
    const c = decodePass(token);
    if (c.sub !== expect.deviceId) throw new Error('This pass is for another counter.');
    if (expect.outletId && c.oid !== expect.outletId) throw new Error('This pass is for another outlet.');
    this.token = token; this.parsed = c; this.fetchedAt = this.now(); this.notAllowed = false;
    await this.save();
  }
  /** The server says this counter may not work offline (rules: 0 offline hours). The old pass is dropped at once. */
  async markNotAllowed() { this.token = null; this.parsed = null; this.notAllowed = true; this.fetchedAt = this.now(); await this.save(); }
  async clear() { this.token = null; this.parsed = null; this.notAllowed = false; this.locks = {}; await this.o.store.remove('pass'); await this.o.store.remove('pin-locks'); }

  /** The raw pass, sent along with work done by someone other than the signed-in token holder. */
  rawToken() { return this.token ?? undefined; }
  expiresAtMs() { return this.parsed ? this.parsed.exp * 1000 : null; }
  /** A new pass is worth fetching when there is none, half of its life is gone, or it is an hour old (so a person removed or a PIN changed shows up within the hour). */
  needsRefresh() {
    if (this.notAllowed && this.now() - this.fetchedAt < 3_600_000) return false;
    if (!this.parsed) return true;
    const life = (this.parsed.exp - this.parsed.iat) * 1000;
    const left = this.parsed.exp * 1000 - this.o.clock.effective();
    return left < life / 2 || this.now() - this.fetchedAt > 3_600_000;
  }
  isNotAllowed() { return this.notAllowed; }

  state(): { present: boolean; valid: boolean; expiresAt: string | null; hoursLeft: number | null; people: number; notAllowed: boolean } {
    if (!this.parsed) return { present: false, valid: false, expiresAt: null, hoursLeft: null, people: 0, notAllowed: this.notAllowed };
    const left = this.parsed.exp * 1000 - this.o.clock.effective();
    return { present: true, valid: left > 0 && !this.o.clock.rolledBack(), expiresAt: new Date(this.parsed.exp * 1000).toISOString(), hoursLeft: Math.round((left / 3_600_000) * 10) / 10,
      people: this.parsed.roster.length, notAllowed: this.notAllowed };
  }
  /** Who can pick their name while the server cannot be reached. Empty when there is no usable pass. */
  roster(): Array<{ id: string; name: string; role: string }> {
    const s = this.state();
    if (!this.parsed || !s.valid) return [];
    return this.parsed.roster.map((r) => ({ id: r.id, name: r.name, role: r.role }));
  }
  /** Can this counter let people in offline right now? */
  canWork() { return this.state().valid; }

  async verify(userId: string | undefined, pin: string): Promise<VerifyResult> {
    await this.o.clock.tick();
    if (this.notAllowed) return { ok: false, code: 'NOT_ALLOWED', message: 'Working offline is turned off for this counter. Connect to the internet to sign in.' };
    if (!this.parsed) return { ok: false, code: 'NO_PASS', message: 'This counter has not been connected to the internet since it was set up, so nobody can sign in offline yet.' };
    if (this.o.clock.rolledBack()) return { ok: false, code: 'CLOCK', message: 'The clock of this computer was set back. Fix the date and time, or connect to the internet.' };
    if (this.parsed.exp * 1000 <= this.o.clock.effective()) return { ok: false, code: 'EXPIRED', message: 'The offline time of this counter is over. Connect to the internet to sign in.' };
    if (!userId) return { ok: false, code: 'UNKNOWN_USER', message: 'Pick your name first, then type your PIN.' };
    const person = this.parsed.roster.find((r) => r.id === userId);
    if (!person) return { ok: false, code: 'UNKNOWN_USER', message: 'This person cannot sign in offline on this counter.' };
    const t = this.now();
    // Overall brake: at most 20 tries a minute over everybody, like the server.
    this.recent = this.recent.filter((x) => t - x < 60_000);
    if (this.recent.length >= 20) return { ok: false, code: 'LOCKED', message: 'Too many tries. Wait a minute.', lockedUntil: new Date(t + 30_000).toISOString() };
    const lock = this.locks[userId];
    if (lock && lock.until > t) return { ok: false, code: 'LOCKED', message: `Too many wrong PINs. Try again at ${new Date(lock.until).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}.`, lockedUntil: new Date(lock.until).toISOString() };
    this.recent.push(t);
    const good = await this.verifyHash(pin, person.pin_hash);
    if (!good) {
      const l = this.locks[userId] ?? { fails: 0, until: 0, rounds: 0 };
      l.fails++;
      if (l.fails >= MAX_FAILS) { l.rounds++; l.fails = 0; l.until = t + Math.min(30, 5 * 2 ** (l.rounds - 1)) * 60_000; }
      this.locks[userId] = l;
      await this.o.store.write('pin-locks', JSON.stringify(this.locks)).catch(() => undefined);
      if (l.until > t) return { ok: false, code: 'LOCKED', message: 'Too many wrong PINs. This person is locked for a few minutes.', lockedUntil: new Date(l.until).toISOString() };
      return { ok: false, code: 'WRONG_PIN', message: 'That PIN was not accepted.', triesLeft: MAX_FAILS - l.fails };
    }
    if (this.locks[userId]) { delete this.locks[userId]; await this.o.store.write('pin-locks', JSON.stringify(this.locks)).catch(() => undefined); }
    if (person.pin_must_change) return { ok: false, code: 'MUST_CHANGE', message: 'You must choose your own PIN first. Connect to the internet and sign in once to do that.' };
    return { ok: true, user: { id: person.id, name: person.name, role: person.role }, perms: person.perms, limits: person.limits };
  }
}
