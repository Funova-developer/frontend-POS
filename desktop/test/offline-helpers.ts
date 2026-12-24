import { MemoryFiles } from '../src/core/offline/files.ts';
import { PassKeeper, TrustedClock } from '../src/core/offline/pass.ts';
import { ReferenceData } from '../src/core/offline/data.ts';
import { SealedStore } from '../src/core/offline/store.ts';

export const NOW = 1_800_000_000_000;
export const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

/** A pass shaped like the server's (unsigned: the desktop does not check the signature, the server does). The "hash" is `h:<pin>` in tests. */
export function makePass(o: { deviceId: string; outletId?: string; hours?: number; at?: number; people?: Array<{ id: string; name: string; pin: string; role?: string; must?: boolean }> } ) {
  const iat = Math.floor((o.at ?? NOW) / 1000);
  const people = o.people ?? [{ id: 'u1', name: 'Ravi', pin: '123459', role: 'Cashier' }, { id: 'u2', name: 'Sunita', pin: '654321', role: 'Captain' }];
  const claims = { sub: o.deviceId, tid: 't1', oid: o.outletId ?? 'o1', kind: 'pos', series_no: 7, policy: {}, iat, exp: iat + (o.hours ?? 72) * 3600,
    roster: people.map((p) => ({ id: p.id, name: p.name, pin_hash: `h:${p.pin}`, role: p.role ?? 'Staff', pin_must_change: p.must ?? false, perms: ['order.take'], limits: {} })) };
  return `${b64({ alg: 'RS256' })}.${b64(claims)}.sig`;
}
export const fakeVerify = async (pin: string, hash: string) => hash === `h:${pin}`;

export function offlineKit(o: { now?: { t: number }; files?: MemoryFiles } = {}) {
  const time = o.now ?? { t: NOW };
  const files = o.files ?? new MemoryFiles();
  const now = () => time.t;
  const store = new SealedStore(files, async () => Buffer.alloc(32, 3), now);
  const clock = new TrustedClock(store, now);
  const pass = new PassKeeper({ store, clock, now, verifyHash: fakeVerify });
  const data = new ReferenceData(store, now);
  return { time, files, store, clock, pass, data, now };
}
