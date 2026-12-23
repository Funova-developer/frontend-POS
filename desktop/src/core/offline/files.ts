import { constants } from 'node:fs';
import { mkdir, open, readFile, readdir, rename, rm, statfs } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';

/**
 * The only way the offline code touches the disk. A shell (Electron now, Android later) supplies one; tests use `MemoryFiles`.
 * Names are relative ("engine.fvs", "backups/x.fvs") and never leave the data folder.
 */
export interface FilePort {
  read(name: string): Promise<Uint8Array | null>;
  /** After this resolves the bytes are on the disk. A power cut during it leaves the old file or the new one, never half of one. */
  writeAtomic(name: string, data: Uint8Array): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  remove(name: string): Promise<void>;
  /** File names (not folders) inside a folder. */
  list(dir: string): Promise<string[]>;
  /** Free space where the data lives, in MB (null when unknown). */
  freeMb(): Promise<number | null>;
  /** Deletes the whole data folder. */
  destroy(): Promise<void>;
}

/** The real disk: write to a temporary file, flush it to the disk, then rename it over the old one. */
export class NodeFiles implements FilePort {
  private readonly root: string;
  constructor(root: string) { this.root = resolve(root); }
  private path(name: string) {
    const p = resolve(this.root, name);
    if (p !== this.root && !p.startsWith(this.root + sep)) throw new Error('Path outside the data folder');
    return p;
  }
  async read(name: string) {
    try { return new Uint8Array(await readFile(this.path(name))); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw e; }
  }
  async writeAtomic(name: string, data: Uint8Array) {
    const target = this.path(name);
    await mkdir(dirname(target), { recursive: true });
    const tmp = `${target}.tmp`;
    const fh = await open(tmp, constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC, 0o600);
    try { await fh.writeFile(data); await fh.sync(); } finally { await fh.close(); }
    await rename(tmp, target);
    // Make the rename itself durable where the system allows it (not possible on Windows: ignored there).
    try { const d = await open(dirname(target), 'r'); try { await d.sync(); } finally { await d.close(); } } catch { /* not supported here */ }
  }
  async rename(from: string, to: string) { await mkdir(dirname(this.path(to)), { recursive: true }); await rename(this.path(from), this.path(to)); }
  async remove(name: string) { await rm(this.path(name), { force: true }); }
  async list(dir: string) {
    try { return (await readdir(this.path(dir), { withFileTypes: true })).filter((e) => e.isFile()).map((e) => e.name).sort(); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []; throw e; }
  }
  async freeMb() {
    try { await mkdir(this.root, { recursive: true }); const s = await statfs(this.root); return Math.floor((Number(s.bavail) * Number(s.bsize)) / 1_048_576); } catch { return null; }
  }
  async destroy() { await rm(this.root, { recursive: true, force: true }); }
}

/**
 * A disk in memory for tests, that can also misbehave: a write that fails (disk full), a power cut in the middle of a write
 * (only the temporary file got written), a file damaged on the disk.
 */
export class MemoryFiles implements FilePort {
  files = new Map<string, Uint8Array>();
  /** The next write throws this (disk full, permission denied...). */
  failNextWrite: Error | null = null;
  /** The next write stops half way: the temporary file holds part of the data and the real file is untouched, as after a power cut. */
  crashNextWrite = false;
  writes = 0;
  free: number | null = 10_000;
  async read(name: string) { const f = this.files.get(name); return f ? new Uint8Array(f) : null; }
  async writeAtomic(name: string, data: Uint8Array) {
    if (this.failNextWrite) { const e = this.failNextWrite; this.failNextWrite = null; throw e; }
    if (this.crashNextWrite) { this.crashNextWrite = false; this.files.set(`${name}.tmp`, data.slice(0, Math.floor(data.length / 2))); throw new Error('power cut'); }
    this.files.set(name, new Uint8Array(data)); this.writes++;
  }
  async rename(from: string, to: string) { const f = this.files.get(from); if (!f) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' }); this.files.set(to, f); this.files.delete(from); }
  async remove(name: string) { this.files.delete(name); }
  async list(dir: string) { const p = dir === '' ? '' : dir.endsWith('/') ? dir : `${dir}/`; return [...this.files.keys()].filter((k) => k.startsWith(p) && !k.slice(p.length).includes('/')).map((k) => k.slice(p.length)).sort(); }
  async freeMb() { return this.free; }
  async destroy() { this.files.clear(); }
  /** Test helper: flip one byte of a stored file. */
  damage(name: string, at = 20) { const f = this.files.get(name); if (f) f[Math.min(at, f.length - 1)] = (f[Math.min(at, f.length - 1)]! ^ 0xff); }
}
