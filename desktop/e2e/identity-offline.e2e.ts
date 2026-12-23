import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DeviceAgent } from '../src/core/agent.ts';
import { HttpDeviceApi } from '../src/core/api.ts';
import { IdentityStore } from '../src/core/identity.ts';
import { MemoryVault, type PlatformAdapter } from '../src/core/ports.ts';
import { MemoryFiles } from '../src/core/offline/files.ts';
import { OfflineHost } from '../src/core/offline/host.ts';

const E = JSON.parse(readFileSync(process.env.FUNOVA_E2E_ENV!, 'utf8'));
const NAME = 'Offline E2E ' + Date.now();
let n = 0; let down = false;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const call = async (m: string, p: string, o: any = {}) => { const r = await fetch(E.base + p, { method: m, headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.9.${++n}.1`, ...(o.token && { authorization: `Bearer ${o.token}` }) }, body: o.body && JSON.stringify(o.body) }); return { status: r.status, json: await r.json().catch(() => null) }; };
const owner = (await call('POST', '/auth/login', { body: { email: E.ownerEmail, password: E.password } })).json.access_token;
const made = await call('POST', '/devices/pairing-codes', { token: owner, body: { name: NAME, kind: 'pos', outlet_id: E.main, password: E.password } });
assert.equal(made.status, 201, JSON.stringify(made.json));

const vault = new MemoryVault(); const files = new MemoryFiles();
const platform: PlatformAdapter = { vault, host: () => ({ platform: 'windows', osVersion: '11', appVersion: '1.0.0', hostname: 'PC' }), async wipeLocalData() {} };
const netFetch = ((u: any, i: any) => { if (down) return Promise.reject(new TypeError('fetch failed')); return fetch(u, { ...i, headers: { ...i.headers, 'x-forwarded-for': `10.9.${++n}.1` } }); }) as typeof fetch;
function start() {
  const api = new HttpDeviceApi({ baseUrl: E.base, fetch: netFetch });
  const host = new OfflineHost({ files, vault, api, coreBaseUrl: 'http://127.0.0.1:9/api/core', host: platform.host, fetch: (async () => { throw new TypeError('no core in this test'); }) as typeof fetch, idleMs: 3_600_000 });
  const agent = new DeviceAgent({ api, platform, identity: new IdentityStore(vault), offline: host, heartbeatMs: 3_600_000, retryMs: [3_600_000], idleCheckMs: 3_600_000 });
  host.bindSession(agent); host.subscribe((v) => agent.setSync(v));
  return { agent, host, stop: async () => { agent.dispose(); await host.dispose(); } };
}
const listed = async () => (await call('GET', '/devices', { token: owner })).json.data.find((x: any) => x.name === NAME);

let a = start();
await a.agent.init(); await a.agent.showEnterCode(); await a.agent.enterCode(made.json.qr_link); await a.agent.continueFromWelcome();
for (let i = 0; i < 50 && !a.host.canWork(); i++) await wait(100);
assert.equal(a.host.canWork(), true, 'the real server gave a pass that the desktop accepts');
const roster = a.host.roster();
console.log('roster from the real pass:', roster.map((r) => `${r.name} (${r.role})`).join(', '));
assert.deepEqual(roster.map((r) => r.name).sort(), ['Ravi Kumar', 'Sunita Devi']);
let d = await listed();
console.log('back office sees the counter: online=', d.online, 'seconds_since_seen=', d.seconds_since_seen);
assert.equal(d.online, true);

// first-time PINs: each person chooses their own while online (the real flow), then the pass has to follow
const NEW: Record<string, string> = { [E.ravi.id]: '583917', [E.sunita.id]: '640218' };
for (const [who, id] of [['ravi', E.ravi.id], ['sunita', E.sunita.id]] as const) {
  await a.agent.signIn({ userId: id, pin: E[who].pin });
  assert.equal(a.agent.getState().phase, 'choose_pin', `${who}: ${a.agent.getState().message}`);
  await a.agent.changeOwnPin({ currentPin: E[who].pin, newPin: NEW[id]! });
  assert.equal(a.agent.getState().phase, 'signed_in', a.agent.getState().message ?? '');
  await a.agent.signOut();
  await wait(700);
}
// internet off
down = true; await a.agent.heartbeat(); await a.agent.heartbeat();
assert.equal(a.agent.getState().online, false);
await a.agent.signIn({ userId: E.ravi.id, pin: '000000' });
console.log('wrong PIN:', a.agent.getState().message);
assert.match(a.agent.getState().message ?? '', /not accepted/);
const t0 = Date.now();
await a.agent.signIn({ userId: E.ravi.id, pin: NEW[E.ravi.id]! });
console.log('msg:', a.agent.getState().message); console.log(`real argon2 hash verified in ${Date.now() - t0} ms ->`, a.agent.getState().phase, a.agent.getState().user?.name, 'offlineSession=', a.agent.getState().offlineSession);
assert.equal(a.agent.getState().phase, 'signed_in'); assert.equal(a.agent.getState().user?.name, 'Ravi Kumar');
// the stranger from the other outlet is not on this counter's pass
await a.agent.signOut();
await a.agent.signIn({ userId: E.stranger.id, pin: E.stranger.pin });
console.log('person of another outlet:', a.agent.getState().message);
assert.notEqual(a.agent.getState().phase, 'signed_in');
await a.agent.signIn({ userId: E.sunita.id, pin: NEW[E.sunita.id]! });
assert.equal(a.agent.getState().user?.name, 'Sunita Devi');

// the app is closed and opened again with no internet at all
await a.stop();
a = start();
await a.agent.init(); await wait(200);
console.log('after restart, offline:', a.agent.getState().phase, a.agent.getState().staff.map((x) => x.name).join(', '));
assert.equal(a.agent.getState().phase, 'sign_in');
await a.agent.signIn({ userId: E.ravi.id, pin: NEW[E.ravi.id]! });
assert.equal(a.agent.getState().user?.name, 'Ravi Kumar');

// internet back: one PIN makes the session that can send the work
down = false; await a.agent.retry();
assert.equal(a.agent.getState().online, true);
await a.agent.upgradeSession({ pin: NEW[E.ravi.id]! });
console.log('after upgrade: hasSession=', a.agent.hasSession(), 'offlineSession=', a.agent.getState().offlineSession);
assert.equal(a.agent.hasSession(), true); assert.equal(a.agent.getState().offlineSession, false);

// closing the app: the back office shows offline at once
d = await listed(); console.log('before bye: online=', d.online);
await a.agent.bye(2000);
d = await listed(); console.log('after bye: online=', d.online);
assert.equal(d.online, false);
await a.stop();
console.log('E2E IDENTITY OK');
process.exit(0);
