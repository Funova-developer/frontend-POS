import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SyncService, SyncError } from '../src/core/sync/service.ts';
import { TransportError, type Command, type CommandResult, type Transport } from '../src/vendor/sync-client/index.ts';
import { makePass, offlineKit } from './offline-helpers.ts';

class FakeTransport implements Transport {
  down = false; authFail = false; blocked: string | null = null;
  received: Command[] = []; passes: Array<string | undefined> = []; heartbeats = 0; bootstraps: Array<string[] | undefined> = [];
  reject = new Set<string>(); stale: string[] = []; pulledOrders: unknown[] = []; failClient = false;
  private check() { if (this.down) throw new TransportError('network', 'down'); if (this.authFail) throw new TransportError('auth', 'no', 401); }
  async heartbeat() { this.check(); this.heartbeats++; return { server_time: new Date().toISOString(), clock_offset_ms: 0, clock_off: false, device_status: this.blocked ? 'blocked' as const : 'active' as const, block_reason: this.blocked, sync_enabled: true, settings_version: 1, cursor: 0 }; }
  async push(b: { batch_id: string; commands: Command[]; pass?: string }) {
    this.check(); if (this.failClient) throw new TransportError('client', 'bad', 400);
    this.passes.push(b.pass);
    const results: CommandResult[] = b.commands.map((c) => {
      const dup = this.received.some((r) => r.id === c.id);
      if (!dup) this.received.push(c);
      const bad = this.reject.has(c.id);
      return { id: c.id, seq: c.seq, type: c.type, status: bad ? 'rejected' : 'applied', duplicate: dup, code: bad ? 'NOPE' : null, message: bad ? 'The item is sold out.' : null, result: null, flags: [], notes: [], order_id: c.order_id ?? null };
    });
    return { batch_id: b.batch_id, server_batch_id: 's', received_at: new Date().toISOString(), clock_offset_ms: 0, clock_off: false, device_blocked: false, open_attention: 0, summary: {}, results };
  }
  async pull() { this.check(); const orders = this.pulledOrders; this.pulledOrders = []; const stale = this.stale; this.stale = []; return { server_time: new Date().toISOString(), cursor: 1, has_more: false, orders, revisions: {}, stale_sections: stale }; }
  async bootstrap(sections?: string[]) {
    this.check(); this.bootstraps.push(sections);
    const all: Record<string, unknown> = { menu: { items: [{ id: 'm1' }, { id: 'm2' }], categories: [{ id: 'c1' }] }, tax: [], floors: [{ tables: [{ id: 't1' }] }], settings: {}, printing: { printers: [] }, kds: {}, tills: [],
      orders: [{ id: 'o-1', status: 'open' }], series: { series_id: 's1', code: 'MR1', fy: '2026-27', last_number: 0, next_number: 1, next_bill_number: 'MR1/2627/00001' } };
    if (!sections) return all;
    return Object.fromEntries(sections.map((s) => [s, all[s]]));
  }
}

function build(o: { session?: { id: string } | null } = {}) {
  const k = offlineKit();
  const tr = new FakeTransport();
  const state = { session: o.session === undefined ? { id: 'u1' } : o.session, actor: { id: 'u1', name: 'Ravi' } as { id: string; name: string } | null };
  const svc = new SyncService({ store: k.store, data: k.data, pass: k.pass, clock: k.clock, transport: tr, deviceId: 'd1', now: k.now,
    hasSession: () => state.session !== null, sessionUserId: () => state.session?.id ?? null, actor: () => state.actor, idleMs: 10, busyMs: 10 });
  return { k, tr, state, svc };
}
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

test('service: the first round downloads the menu and the counter\'s bill numbers', async () => {
  const { svc, tr } = build();
  await svc.init(); svc.start();
  await svc.cycle();
  const v = svc.view();
  assert.equal(v.dataReady, true);
  assert.equal(v.data.menuItems, 2);
  assert.equal(v.state, 'online');
  assert.equal(await svc.billNumber(), 'MR1/2627/00001');
  assert.equal(await svc.billNumber(), 'MR1/2627/00002');
  assert.ok(tr.bootstraps.length >= 2);
  svc.dispose();
});

test('service: work made offline is kept in order and sent once when the internet is back', async () => {
  const { svc, tr } = build();
  await svc.init(); svc.start(); await svc.cycle();
  tr.down = true; svc.setNetwork(false);
  await svc.record('order.open', { table: 't1' }, { orderId: uuid(1) });
  await svc.record('order.add_items', { items: [1] }, { orderId: uuid(1) });
  await svc.cycle();
  assert.equal(svc.view().state, 'offline');
  assert.equal(svc.view().pending, 2);
  assert.equal(tr.received.length, 0);
  tr.down = false; svc.setNetwork(true);
  await svc.cycle();
  assert.deepEqual(tr.received.map((c) => c.type), ['order.open', 'order.add_items']);
  assert.equal(svc.view().pending, 0);
  await svc.cycle(); await svc.cycle();
  assert.equal(tr.received.length, 2, 'never sent twice');
  svc.dispose();
});

test('service: work survives a restart of the app and is still sent exactly once', async () => {
  const a = build();
  await a.svc.init(); a.svc.start(); await a.svc.cycle();
  a.tr.down = true;
  await a.svc.record('order.open', { n: 1 }, { orderId: uuid(2) });
  a.svc.dispose();
  const k = a.k;
  const tr = a.tr; tr.down = false;
  const svc2 = new SyncService({ store: k.store, data: k.data, pass: k.pass, clock: k.clock, transport: tr, deviceId: 'd1', now: k.now,
    hasSession: () => true, sessionUserId: () => 'u1', actor: () => ({ id: 'u1', name: 'Ravi' }), idleMs: 10, busyMs: 10 });
  await svc2.init(); svc2.start();
  assert.equal(svc2.view().pending, 1);
  await svc2.cycle();
  assert.equal(tr.received.length, 1);
  assert.equal(svc2.view().pending, 0);
  svc2.dispose();
});

test('service: nobody signed in means work waits, then goes when somebody signs in', async () => {
  const { svc, tr, state } = build();
  await svc.init(); svc.start(); await svc.cycle();
  state.session = null;
  await svc.record('order.open', {}, { orderId: uuid(3) });
  await svc.cycle();
  assert.equal(svc.view().state, 'waiting_sign_in');
  assert.equal(tr.received.length, 0);
  state.session = { id: 'u1' }; svc.sessionChanged();
  await svc.cycle();
  assert.equal(tr.received.length, 1);
  svc.dispose();
});

test('service: the server refusing the token (401) waits for a new sign-in and loses nothing', async () => {
  const { svc, tr } = build();
  await svc.init(); svc.start(); await svc.cycle();
  await svc.record('order.open', {}, { orderId: uuid(4) });
  tr.authFail = true;
  await svc.cycle();
  assert.equal(svc.view().state, 'waiting_sign_in');
  assert.equal(svc.view().pending, 1);
  tr.authFail = false; svc.sessionChanged();
  await svc.cycle();
  assert.equal(svc.view().pending, 0);
  svc.dispose();
});

test('service: the offline pass is sent only when somebody other than the token holder did some of the work', async () => {
  const { svc, tr, state, k } = build();
  await k.pass.accept(makePass({ deviceId: 'd1' }), { deviceId: 'd1' });
  await svc.init(); svc.start(); await svc.cycle();
  await svc.record('order.open', {}, { orderId: uuid(5) });
  await svc.cycle();
  state.actor = { id: 'u2', name: 'Sunita' };
  await svc.record('order.open', {}, { orderId: uuid(6) });
  await svc.cycle();
  assert.equal(tr.passes[0], undefined, 'holder\'s own work: no pass');
  assert.ok(typeof tr.passes[1] === 'string', 'somebody else\'s work: pass attached');
  svc.dispose();
});

test('service: rejected work is kept for a manager with plain words, and survives a restart', async () => {
  const { svc, tr, k } = build();
  await svc.init(); svc.start(); await svc.cycle();
  const r = await svc.record('order.open', {}, { orderId: uuid(7) });
  tr.reject.add(r.id);
  await svc.cycle();
  const v = svc.view();
  assert.equal(v.problems.length, 1);
  assert.equal(v.problems[0]!.label, 'New order');
  assert.match(v.problems[0]!.message, /sold out/);
  assert.equal(v.pending, 0);
  const again = new SyncService({ store: k.store, data: k.data, pass: k.pass, clock: k.clock, transport: tr, deviceId: 'd1', now: k.now, hasSession: () => true, sessionUserId: () => 'u1', actor: () => null });
  await again.init();
  assert.equal(again.view().problems.length, 1);
  svc.dispose(); again.dispose();
});

test('service: a full disk refuses the work with a plain sentence and nothing is queued; trying again later works', async () => {
  const { svc, k } = build();
  await svc.init(); svc.start(); await svc.cycle();
  k.files.failNextWrite = new Error('ENOSPC');
  await assert.rejects(svc.record('order.open', {}, { orderId: uuid(8) }), (e: unknown) => e instanceof SyncError && e.code === 'NOT_SAVED');
  assert.equal(svc.view().pending, 0, 'not saved means not queued');
  await svc.record('order.open', {}, { orderId: uuid(8) });
  assert.equal(svc.view().pending, 1);
  k.files.failNextWrite = new Error('ENOSPC');
  await assert.rejects(svc.billNumber(), (e: unknown) => e instanceof SyncError && e.code === 'NOT_SAVED');
  assert.equal(await svc.billNumber(), 'MR1/2627/00001', 'the number that could not be saved was not used up');
  svc.dispose();
});

test('service: bill numbers need the first download, and never repeat after a restart', async () => {
  const { svc, tr, k } = build({ session: null });
  await svc.init(); svc.start(); await svc.cycle();
  await assert.rejects(svc.billNumber(), (e: unknown) => e instanceof SyncError && e.code === 'NO_SERIES');
  const on = build();
  await on.svc.init(); on.svc.start(); await on.svc.cycle();
  const n1 = await on.svc.billNumber();
  on.svc.dispose();
  const svc2 = new SyncService({ store: on.k.store, data: on.k.data, pass: on.k.pass, clock: on.k.clock, transport: on.tr, deviceId: 'd1', now: on.k.now, hasSession: () => true, sessionUserId: () => 'u1', actor: () => null });
  await svc2.init(); svc2.start();
  const n2 = await svc2.billNumber();
  assert.notEqual(n1, n2);
  assert.equal(n2, 'MR1/2627/00002');
  void tr; void k;
  svc2.dispose(); svc.dispose();
});

test('service: a counter a manager blocked refuses new work with the reason', async () => {
  const { svc, tr } = build();
  await svc.init(); svc.start(); await svc.cycle();
  tr.blocked = 'stolen';
  await svc.cycle();
  assert.equal(svc.view().state, 'blocked');
  await assert.rejects(svc.record('order.open', {}), (e: unknown) => e instanceof SyncError && e.code === 'BLOCKED' && /stolen/.test(e.message));
  svc.dispose();
});

test('service: stale sections named by the server are downloaded again, and changed orders are kept', async () => {
  const { svc, tr } = build();
  await svc.init(); svc.start(); await svc.cycle();
  tr.stale = ['menu']; tr.pulledOrders = [{ id: 'o-2', status: 'open' }];
  const before = tr.bootstraps.length;
  await svc.cycle();
  assert.deepEqual(tr.bootstraps[before], ['menu']);
  assert.equal(svc.view().data.openOrders, 2);
  svc.dispose();
});

test('service: when the pass ran out, new work is refused offline but online work still goes', async () => {
  const { svc, tr, k } = build();
  await k.pass.accept(makePass({ deviceId: 'd1', hours: 1 }), { deviceId: 'd1' });
  await svc.init(); svc.start(); await svc.cycle();
  k.time.t += 2 * 3600_000;
  svc.setNetwork(false); tr.down = true;
  await assert.rejects(svc.record('order.open', {}), (e: unknown) => e instanceof SyncError && e.code === 'OFFLINE_LIMIT');
  svc.setNetwork(true); tr.down = false;
  await svc.record('order.open', {}, { orderId: uuid(9) });
  svc.dispose();
});

test('service: a command the server cannot read is set aside, the others still go', async () => {
  const { svc, tr } = build();
  await svc.init(); svc.start(); await svc.cycle();
  await svc.record('order.open', { a: 1 }, { orderId: uuid(10) });
  tr.failClient = true;
  await svc.cycle();
  assert.equal(svc.view().dead, 1);
  assert.equal(svc.view().pending, 0);
  svc.dispose();
});

test('service: wipe erases the queue, the menu and the saved problems', async () => {
  const { svc, k } = build();
  await svc.init(); svc.start(); await svc.cycle();
  await svc.record('order.open', {}, { orderId: uuid(11) });
  await svc.wipe();
  assert.equal(k.files.files.size, 0);
  assert.equal(svc.view().state, 'off');
  svc.dispose();
});
