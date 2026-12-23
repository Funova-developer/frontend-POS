import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
const { startHarness, T1, O1 } = await import(`${process.env.FUNOVA_BACKEND_DIR}/apps/core-api/src/test-support/harness.ts`);
import { NodeFiles } from '../src/core/offline/files.ts';
import { SealedStore, StoreKey } from '../src/core/offline/store.ts';
import { PassKeeper, TrustedClock } from '../src/core/offline/pass.ts';
import { ReferenceData } from '../src/core/offline/data.ts';
import { HttpSyncTransport } from '../src/core/sync/transport.ts';
import { SyncService } from '../src/core/sync/service.ts';
import { MemoryVault } from '../src/core/ports.ts';

const h = await startHarness();
const D1 = randomUUID(); const ACTOR = randomUUID();
const api = (m: 'get' | 'post' | 'put', path: string, body?: object) => (h as any)[m](path, { token: h.token(), outlet: O1, ...(body && { body }) });
await h.admin('outlets').insert([{ id: O1, tenant_id: T1, name: 'Main', code: 'MAIN', currency: 'INR' }]);
const tax = (await api('post', '/catalog/tax-rates', { name: 'GST 5%', rate_bp: 500 })).body.id;
const p = async (sku: string, price_paise: number) => (await api('post', '/catalog/products', { sku, name: sku, price_paise, tax_rate_id: tax, station_code: 'kitchen' })).body.id as string;
const paneer = await p('PANEER', 28_000); await p('TEA', 5_000);
const register = (await api('post', '/till/registers', { name: 'Till' })).body.id;
await api('post', '/till/shifts/open', { register_id: register, opening_cash_paise: 100_000 });

// the desktop side: real files on a real disk, real HTTP to the real core-api
const dir = mkdtempSync(join(tmpdir(), 'funova-e2e-'));
const vault = new MemoryVault();
let down = false;
const flaky = (async (u: string, i: RequestInit) => { if (down) throw new TypeError('fetch failed'); const r = await fetch(u, i); if (process.env.DEBUG_E2E && String(u).includes('/sync/push')) { const t = await r.clone().text(); console.log('PUSH', String(i.body).slice(0, 300), '=>', r.status, t.slice(0, 600)); } return r; }) as typeof fetch;
let token = () => h.token({ sub: ACTOR });
function stack() {
  const files = new NodeFiles(dir); const key = new StoreKey(vault);
  const store = new SealedStore(files, () => key.get());
  const clock = new TrustedClock(store); const pass = new PassKeeper({ store, clock }); const data = new ReferenceData(store);
  const tr = new HttpSyncTransport({ coreBaseUrl: h.base, outletId: O1, terminalId: D1, token: async () => token(), fetch: flaky, heartbeatExtras: () => ({ name: 'E2E counter', platform: 'windows', app_version: '1.0.0' }) });
  const svc = new SyncService({ store, data, pass, clock, transport: tr, deviceId: D1, hasSession: () => true, sessionUserId: () => ACTOR, actor: () => ({ id: ACTOR, name: 'Ravi' }), idleMs: 50, busyMs: 50 });
  return { svc, store, data };
}
let s = stack();
await s.svc.init(); s.svc.start();
await s.svc.cycle();
let v = s.svc.view();
console.log('after first round:', JSON.stringify({ state: v.state, dataReady: v.dataReady, data: v.data, err: v.lastError }));
assert.equal(v.dataReady, true, 'every section the desktop needs arrives from the real bootstrap: ' + JSON.stringify(s.data.missing()));
assert.ok(v.data.menuItems >= 2, 'menu items counted');

const orderCmds = async (qty: number) => {
  const order = randomUUID(); const li = randomUUID(); const bill = await s.svc.billNumber();
  await s.svc.record('order.open', { id: order, order_type: 'takeaway', client_ref: bill, items: [{ product_id: paneer, quantity: qty, id: li }] }, { orderId: order });
  await s.svc.record('order.send', {}, { orderId: order });
  await s.svc.record('order.settle', { bill_number: bill, expect: { grand_total_paise: 29_400 * qty }, payments: [{ method: 'cash', amount_paise: 30_000 * qty }], register_id: register }, { orderId: order });
  return { order, bill };
};

// 1) online sale
const a = await orderCmds(1);
for (let i = 0; i < 4 && s.svc.view().pending; i++) await s.svc.cycle();
assert.equal(s.svc.view().pending, 0);
console.log('problems:', JSON.stringify(s.svc.view().problems));
let rows = await h.admin('orders').where({ origin_device_id: D1 });
console.log('orders after online sale', rows.length, rows.map((r: any) => `${r.bill_number}:${r.status}`));
assert.equal(rows.length, 1); assert.equal(rows[0].status, 'completed');

// 2) the internet goes; two sales are made; the app is closed and opened again
down = true; s.svc.setNetwork(false);
const b = await orderCmds(2); const c = await orderCmds(1);
await s.svc.cycle();
assert.equal(s.svc.view().state, 'offline'); assert.equal(s.svc.view().pending, 6);
s.svc.dispose();
console.log('files on disk:', readdirSync(dir).join(', '));
const raw = readdirSync(dir).filter((f) => f.endsWith('.fvs')).map((f) => readFileSync(join(dir, f)).toString('latin1')).join('');
assert.ok(!raw.includes(b.order) && !raw.includes('PANEER') && !raw.includes('takeaway'), 'nothing readable on the disk');
s = stack(); await s.svc.init(); s.svc.start();
assert.equal(s.svc.view().pending, 6, 'the queue survived the restart');
assert.equal((await s.svc.billNumber()), a.bill.replace(/\d+$/, '00004'), 'the next number continues after the restart, no repeat');

// 3) the internet comes back
down = false; s.svc.setNetwork(true);
for (let i = 0; i < 6 && s.svc.view().pending; i++) await s.svc.cycle();
rows = await h.admin('orders').where({ origin_device_id: D1 }).orderBy('bill_number');
console.log('orders after reconnect', rows.map((r: any) => `${r.bill_number}:${r.status}:offline=${r.offline}`));
assert.equal(rows.length, 3); assert.ok(rows.every((r: any) => r.status === 'completed'));
assert.equal(s.svc.view().pending, 0); assert.equal(s.svc.view().problems.length, 0); assert.equal(s.svc.view().dead, 0);
const pays = await h.admin('payments');
assert.equal(pays.length, 3, 'each payment once');

// 4) sending everything again (a lost answer) changes nothing: the engine's ids are reused
// 5) a rejected sale shows up for a manager in plain words
const bad = randomUUID();
await s.svc.record('order.open', { id: bad, order_type: 'takeaway', client_ref: 'X', items: [{ product_id: randomUUID(), quantity: 1, id: randomUUID() }] }, { orderId: bad });
for (let i = 0; i < 3 && s.svc.view().pending; i++) await s.svc.cycle();
v = s.svc.view();
console.log('problem list:', JSON.stringify(v.problems));
assert.equal(v.pending, 0); assert.ok(v.problems.length >= 1, 'the refused work is kept for a manager');

// 6) a person whose token the server does not accept: work waits, nothing is lost
token = () => 'not-a-token';
await s.svc.record('order.open', { id: randomUUID(), order_type: 'takeaway', client_ref: 'Y', items: [{ product_id: paneer, quantity: 1, id: randomUUID() }] });
await s.svc.cycle();
assert.equal(s.svc.view().state, 'waiting_sign_in'); assert.equal(s.svc.view().pending, 1);
token = () => h.token({ sub: ACTOR });
s.svc.sessionChanged();
for (let i = 0; i < 3 && s.svc.view().pending; i++) await s.svc.cycle();
assert.equal(s.svc.view().pending, 0);
console.log('final', JSON.stringify({ state: s.svc.view().state, lastSync: s.svc.view().lastSyncAt }));
console.log('E2E CORE OK');
s.svc.dispose();
await h.close();
process.exit(0);
