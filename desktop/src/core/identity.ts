import { z } from 'zod';
import { generateDeviceKey, keyPairIsValid, newInstallId, type KeyPair } from './crypto.ts';
import type { DescribedDevice } from './api.ts';
import type { SecretVault } from './ports.ts';

/**
 * Who this computer is, kept in the encrypted vault as ONE small document so it is saved all-or-nothing:
 * its private key, the random install id, which business/outlet/terminal it was paired as, a pairing in progress, and when the server
 * was last reached. A document that is damaged or looks wrong is treated as empty (the computer is simply paired again): it can
 * never crash the app and a forged one cannot be used because the private key must match its public key.
 */
const device = z.object({
  device_id: z.string(), name: z.string(), kind: z.enum(['pos', 'waiter', 'kds', 'kiosk', 'manager', 'hub']), station: z.string().nullable().optional(),
  outlet: z.object({ id: z.string(), name: z.string(), currency: z.string().nullable().optional() }).nullable().optional(),
  tenant: z.object({ id: z.string(), name: z.string() }).nullable().optional(),
  series_no: z.number(),
  policy: z.object({ offline_hours: z.number(), pin_length: z.number(), pin_mode: z.enum(['pin_only', 'name_pin']), idle_lock_minutes: z.number(), max_devices_per_outlet: z.number().optional() }),
});
const doc = z.object({
  v: z.literal(1),
  install_id: z.string().min(8),
  key: z.object({ privateKey: z.string(), publicKey: z.string() }).nullable(),
  device: device.nullable(),
  pairing: z.object({ request_id: z.string(), poll_secret: z.string(), code: z.string(), match_number: z.string(), expires_at: z.string(), poll_every_seconds: z.number() }).nullable(),
  last_contact_at: z.number().nullable(),
  last_user_id: z.string().nullable(),
});
export type IdentityDoc = z.infer<typeof doc>;
const NAME = 'identity-v1';

export class IdentityStore {
  private cache: IdentityDoc | null = null;
  constructor(private readonly vault: SecretVault) {}

  available() { return this.vault.available(); }

  async load(): Promise<IdentityDoc> {
    if (this.cache) return this.cache;
    let parsed: IdentityDoc | null = null;
    try {
      const raw = await this.vault.read(NAME);
      if (raw) {
        const r = doc.safeParse(JSON.parse(raw));
        if (r.success && (!r.data.key || keyPairIsValid(r.data.key))) parsed = r.data;
      }
    } catch { parsed = null; }
    this.cache = parsed ?? { v: 1, install_id: newInstallId(), key: null, device: null, pairing: null, last_contact_at: null, last_user_id: null };
    return this.cache;
  }

  private async save(next: IdentityDoc) {
    await this.vault.write(NAME, JSON.stringify(next));
    this.cache = next;
  }

  async update(change: (d: IdentityDoc) => IdentityDoc | void): Promise<IdentityDoc> {
    const current = await this.load();
    const draft = structuredClone(current);
    const out = change(draft) ?? draft;
    await this.save(out);
    return out;
  }

  /** Always returns the key pair, making (and saving) one the first time. */
  async ensureKey(): Promise<KeyPair> {
    const d = await this.load();
    if (d.key) return d.key;
    const key = generateDeviceKey();
    await this.update((x) => { x.key = key; });
    return key;
  }

  async setDevice(info: DescribedDevice) {
    await this.update((d) => { d.device = info; d.pairing = null; d.last_contact_at = Date.now(); });
  }

  async touchContact(at = Date.now()) { await this.update((d) => { d.last_contact_at = at; }); }

  /** Forget everything about being paired. The next pairing makes a brand-new key (a removed key is retired for good on the server). */
  async forgetDevice() {
    await this.update((d) => { d.key = null; d.device = null; d.pairing = null; d.last_contact_at = null; d.last_user_id = null; });
  }
}
