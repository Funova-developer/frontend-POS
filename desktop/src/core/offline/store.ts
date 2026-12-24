import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { FilePort } from './files.ts';
import type { SecretVault } from '../ports.ts';

/**
 * Everything the counter keeps on its disk for working offline: the queue of work not yet sent, the menu, the staff list. It is all written
 * through this one class, so the rules are in one place:
 *
 *  - Encrypted and tamper-proof: AES-256-GCM with a key that lives in the operating system's vault (never next to the data). A file that was
 *    changed, swapped or cut short fails its check and is never used.
 *  - Crash-safe: a write goes to a temporary file first, then the old file becomes `.prev` and the new one takes its place. At any moment
 *    (power cut, kill, full disk) at least one complete, valid version exists. Reading picks the newest valid one.
 *  - Copies: `backup()` keeps dated copies of what is precious (the queue); if every live copy is damaged, the newest backup is used and the
 *    app says so, so nobody works on a silently emptier counter.
 *  - Honest about failure: a write that did not reach the disk throws. Callers never say "saved" unless it is.
 */
export interface StoreProblem { name: string; kind: 'recovered_previous' | 'recovered_backup' | 'unreadable'; detail: string; at: string }

const MAGIC = Buffer.from('FVS1');
const EXT = '.fvs';
type Plain = { v: 1; n: string; seq: number; at: number; body: string };

export class SealedStore {
  private seqs = new Map<string, number>();
  private chain = new Map<string, Promise<void>>();
  private problems: StoreProblem[] = [];
  private listeners = new Set<(p: StoreProblem) => void>();
  constructor(private readonly files: FilePort, private readonly key: () => Promise<Buffer>, private readonly now: () => number = Date.now) {}

  /** What went wrong with a file since the app started (for the screen and for support). */
  getProblems() { return [...this.problems]; }
  onProblem(fn: (p: StoreProblem) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private problem(name: string, kind: StoreProblem['kind'], detail: string) {
    const p: StoreProblem = { name, kind, detail, at: new Date(this.now()).toISOString() };
    this.problems.push(p); if (this.problems.length > 50) this.problems.shift();
    for (const l of this.listeners) { try { l(p); } catch { /* ignore */ } }
  }

  /* ------------------------------------------------ sealing ------------------------------------------------ */

  private async seal(name: string, body: string, seq: number): Promise<Uint8Array> {
    const k = await this.key();
    const nonce = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', k, nonce);
    c.setAAD(Buffer.from(`funova:${name}`));
    const plain: Plain = { v: 1, n: name, seq, at: this.now(), body };
    const ct = Buffer.concat([c.update(JSON.stringify(plain), 'utf8'), c.final()]);
    return Buffer.concat([MAGIC, nonce, ct, c.getAuthTag()]);
  }
  private async open(name: string, bytes: Uint8Array | null): Promise<Plain | null> {
    if (!bytes || bytes.length < MAGIC.length + 12 + 16 + 2) return null;
    const b = Buffer.from(bytes);
    if (!b.subarray(0, 4).equals(MAGIC)) return null;
    try {
      const d = createDecipheriv('aes-256-gcm', await this.key(), b.subarray(4, 16));
      d.setAAD(Buffer.from(`funova:${name}`));
      d.setAuthTag(b.subarray(b.length - 16));
      const plain = JSON.parse(Buffer.concat([d.update(b.subarray(16, b.length - 16)), d.final()]).toString('utf8')) as Plain;
      return plain.v === 1 && plain.n === name && typeof plain.body === 'string' && Number.isInteger(plain.seq) ? plain : null;
    } catch { return null; }
  }

  private file(name: string) { return `${name}${EXT}`; }

  /* ------------------------------------------------ read / write ------------------------------------------------ */

  /** The newest valid copy of `name`, or null when it was never saved. Throws nothing for damage: it falls back, and records a problem. */
  async read(name: string): Promise<string | null> {
    const main = this.file(name);
    const candidates: Array<{ via: 'main' | 'previous'; p: Plain }> = [];
    let seen = false;
    for (const [via, f] of [['main', main], ['main', `${main}.tmp`], ['previous', `${main}.prev`]] as const) {
      const bytes = await this.files.read(f);
      if (bytes) seen = true;
      const p = await this.open(name, bytes);
      if (p) candidates.push({ via, p });
    }
    if (candidates.length) {
      candidates.sort((a, b) => b.p.seq - a.p.seq);
      const best = candidates[0]!;
      this.seqs.set(name, Math.max(this.seqs.get(name) ?? 0, best.p.seq));
      const mainOk = candidates.some((c) => c.via === 'main' && c.p.seq === best.p.seq);
      if (!mainOk && seen) this.problem(name, 'recovered_previous', 'The newest copy could not be read (power cut or damage). The one before it was used.');
      return best.p.body;
    }
    if (!seen) return null;
    // Every live copy is damaged. A backup is better than nothing, and the person must know.
    const backup = await this.newestBackup(name);
    if (backup) {
      this.problem(name, 'recovered_backup', `The saved data could not be read. A backup from ${new Date(backup.p.at).toLocaleString('en-IN')} was used: work after that time may be missing.`);
      this.seqs.set(name, Math.max(this.seqs.get(name) ?? 0, backup.p.seq));
      return backup.p.body;
    }
    this.problem(name, 'unreadable', 'The saved data is damaged and there is no backup. It was set aside; the counter starts clean.');
    return null;
  }

  /** Saves `body` for good, or throws. Writes to one name never overlap. */
  write(name: string, body: string): Promise<void> {
    const run = async () => {
      if (!this.seqs.has(name)) await this.read(name).catch(() => null);        // learn the current number first, so a new write is always the newest
      const seq = (this.seqs.get(name) ?? 0) + 1;
      const bytes = await this.seal(name, body, seq);
      const main = this.file(name);
      const tmp = `${main}.tmp`;
      await this.files.writeAtomic(tmp, bytes);                                   // complete and flushed, or this throws and nothing else changed
      if (await this.files.read(main)) await this.files.rename(main, `${main}.prev`);
      await this.files.rename(tmp, main);
      this.seqs.set(name, seq);
    };
    const prev = this.chain.get(name) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(run);
    this.chain.set(name, next.catch(() => undefined));
    return next;
  }

  async remove(name: string): Promise<void> {
    await this.chain.get(name)?.catch(() => undefined);
    for (const f of [this.file(name), `${this.file(name)}.tmp`, `${this.file(name)}.prev`]) await this.files.remove(f);
    this.seqs.delete(name);
  }

  /* ------------------------------------------------ backups ------------------------------------------------ */

  private backupDir = 'backups';
  private backupName(name: string, at: number) { return `${this.backupDir}/${name}-${new Date(at).toISOString().replace(/[-:]/g, '').slice(0, 13)}${EXT}`; }   // one per minute at most

  /** Copies the current `names` into dated backup files and keeps the newest `keep` of each. Returns when the copy was made. */
  async backup(names: string[], keep = 7): Promise<number | null> {
    const at = this.now();
    let any = false;
    for (const name of names) {
      const body = await this.read(name);
      if (body === null) continue;
      const bytes = await this.seal(name, body, (this.seqs.get(name) ?? 0));
      await this.files.writeAtomic(this.backupName(name, at), bytes);
      any = true;
      const mine = (await this.files.list(this.backupDir)).filter((f) => f.startsWith(`${name}-`)).sort();
      for (const old of mine.slice(0, Math.max(0, mine.length - keep))) await this.files.remove(`${this.backupDir}/${old}`);
    }
    return any ? at : null;
  }
  private async newestBackup(name: string): Promise<{ p: Plain } | null> {
    const mine = (await this.files.list(this.backupDir)).filter((f) => f.startsWith(`${name}-`)).sort().reverse();
    for (const f of mine) { const p = await this.open(name, await this.files.read(`${this.backupDir}/${f}`)); if (p) return { p }; }
    return null;
  }
  async backupCount(name: string) { return (await this.files.list(this.backupDir)).filter((f) => f.startsWith(`${name}-`)).length; }

  /** Everything gone: used when the server says "erase yourself". */
  async wipeAll() { this.seqs.clear(); this.chain.clear(); this.problems = []; await this.files.destroy(); }
  freeMb() { return this.files.freeMb(); }
}

/** The key that seals the files: 32 random bytes made on this computer, kept only inside the operating system's vault. */
export class StoreKey {
  private cache: Buffer | null = null;
  private pending: Promise<Buffer> | null = null;
  constructor(private readonly vault: SecretVault, private readonly name = 'store-key-v1') {}
  get(): Promise<Buffer> {
    if (this.cache) return Promise.resolve(this.cache);
    this.pending ??= (async () => {
      const have = await this.vault.read(this.name);
      if (have) { const b = Buffer.from(have, 'base64'); if (b.length === 32) { this.cache = b; return b; } }
      const fresh = randomBytes(32);
      await this.vault.write(this.name, fresh.toString('base64'));
      this.cache = fresh;
      return fresh;
    })().finally(() => { this.pending = null; });
    return this.pending;
  }
  /** Forget the key for good (erase). Whatever was sealed with it can never be read again. */
  async destroy() { this.cache = null; await this.vault.remove(this.name); }
}
