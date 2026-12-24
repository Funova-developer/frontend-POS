/**
 * The few things that differ between a Windows counter (Electron) and, later, an Android tablet (Capacitor). The rest of the
 * app is written once against these ports, so a new shell only has to provide a new adapter.
 *
 * Printers (E-2) and the local database (E-3) become ports here too.
 */

/** Keeps small secrets (the private key, who this terminal is) encrypted by the operating system. Never plain text. */
export interface SecretVault {
  /** False when this computer cannot encrypt. Then nothing is stored and the app refuses to run: it never falls back to plain text. */
  available(): boolean;
  read(name: string): Promise<string | null>;
  write(name: string, value: string): Promise<void>;
  remove(name: string): Promise<void>;
}

export interface HostInfo { platform: string; osVersion: string; appVersion: string; hostname: string }

export interface PlatformAdapter {
  vault: SecretVault;
  host(): HostInfo;
  /** Called when the server says "erase yourself". Erase every local copy of business data (E-3 adds the database here). */
  wipeLocalData(): Promise<void>;
}

/** A vault in memory: for tests only. */
export class MemoryVault implements SecretVault {
  private map = new Map<string, string>();
  constructor(private ok = true) {}
  available() { return this.ok; }
  async read(name: string) { return this.map.get(name) ?? null; }
  async write(name: string, value: string) { if (!this.ok) throw new Error('no vault'); this.map.set(name, value); }
  async remove(name: string) { this.map.delete(name); }
  /** Test helper: what is stored right now (to check nothing sensitive leaks). */
  dump() { return Object.fromEntries(this.map); }
}
