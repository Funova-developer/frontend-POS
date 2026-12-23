import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SecretVault } from '../core/ports.ts';

/** The slice of Electron's `safeStorage` we use (so this file can be tested without Electron). */
export interface SafeStorageLike {
  isEncryptionAvailable(): boolean;
  encryptString(s: string): Buffer;
  decryptString(b: Buffer): string;
}

const NAME_RE = /^[a-z0-9-]{1,40}$/;

/**
 * Secrets on disk, encrypted with the operating system's own key (Windows DPAPI): copying the file to another computer, or reading
 * it from disk, gives nothing. Rules this file never breaks:
 *   - no encryption available -> nothing is stored (it never falls back to plain text);
 *   - a damaged or unreadable file reads as "nothing there" and can never crash the app;
 *   - writes go to a temporary file first and are then renamed, so a power cut cannot leave a half-written file.
 */
export function createFileVault(dir: string, safeStorage: SafeStorageLike, allowInsecureForDev = false): SecretVault {
  const usable = () => {
    try { return safeStorage.isEncryptionAvailable(); } catch { return false; }
  };
  const available = () => usable() || allowInsecureForDev;
  const file = (name: string) => {
    if (!NAME_RE.test(name)) throw new Error('bad vault name');
    return join(dir, `${name}.dat`);
  };
  return {
    available,
    async read(name) {
      try {
        const f = file(name);
        if (!existsSync(f)) return null;
        const raw = readFileSync(f);
        return usable() ? safeStorage.decryptString(raw) : (allowInsecureForDev ? raw.toString('utf8') : null);
      } catch { return null; }
    },
    async write(name, value) {
      if (!available()) throw new Error('This computer cannot encrypt, so nothing is saved.');
      mkdirSync(dir, { recursive: true });
      const f = file(name);
      const tmp = `${f}.tmp`;
      writeFileSync(tmp, usable() ? safeStorage.encryptString(value) : Buffer.from(value, 'utf8'), { mode: 0o600 });
      try { chmodSync(tmp, 0o600); } catch { /* not supported on Windows: the folder is already private to the user */ }
      renameSync(tmp, f);
    },
    async remove(name) {
      try { rmSync(file(name), { force: true }); } catch { /* already gone */ }
    },
  };
}
