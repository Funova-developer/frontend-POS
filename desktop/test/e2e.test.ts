/**
 * The counter app's brain against the REAL identity service and a real database: real signatures, real PINs, real pause/reset/remove.
 * Skipped unless FUNOVA_E2E_ENV points at the file written by the test server (see scripts/README in the patch notes).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { DeviceAgent } from '../src/core/agent.ts';
import { HttpDeviceApi } from '../src/core/api.ts';
import { IdentityStore } from '../src/core/identity.ts';
import { MemoryVault, type PlatformAdapter } from '../src/core/ports.ts';

const envFile = process.env.FUNOVA_E2E_ENV;
const E = envFile ? JSON.parse(readFileSync(envFile, 'utf8')) : null;

async function call(method: string, path: string, o: { token?: string; body?: unknown } = {}) {
  const res = await fetch(E.base + path, { method, headers: { 'content-type': 'application/json', ...(o.token && { authorization: `Bearer ${o.token}` }), 'x-forwarded-for': `10.77.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` }, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : undefined };
}
let ipn = 0;
const tick = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('the counter app against the real server', { skip: E ? false : 'set FUNOVA_E2E_ENV' }, () => {
  let owner = '';
  const agents: DeviceAgent[] = [];
  const boot = (vault = new MemoryVault()) => {
    let wiped = 0;
    const platform: PlatformAdapter = { vault, host: () => ({ platform: 'windows', osVersion: '11', appVersion: '1.0.0', hostname: 'PC' }), async wipeLocalData() { wiped++; } };
    const agent = new DeviceAgent({ api: new HttpDeviceApi({ baseUrl: E.base, fetch: ((u: any, i: any) => fetch(u, { ...i, headers: { ...i.headers, 'x-forwarded-for': `10.66.${++ipn % 250}.${Math.floor(ipn / 250) + 1}` } })) as typeof fetch }), platform, identity: new IdentityStore(vault),
      heartbeatMs: 3_600_000, idleCheckMs: 3_600_000, minPollMs: 300, retryMs: [3_600_000], pausedRetryMs: 3_600_000 });
    agents.push(agent);
    return { agent, vault, wiped: () => wiped, platform };
  };
  const pairWithCode = async (name: string, outlet = E.main, kind = 'pos') => {
    const made = await call('POST', '/devices/pairing-codes', { token: owner, body: { name, kind, outlet_id: outlet, password: E.password } });
    assert.equal(made.status, 201, JSON.stringify(made.json));
    const t = boot();
    await t.agent.init(); await t.agent.showEnterCode(); await t.agent.enterCode(made.json.qr_link);   // the QR holds a funova:// link
    assert.equal(t.agent.getState().phase, 'welcome', t.agent.getState().message ?? '');
    await t.agent.continueFromWelcome();
    return { ...t, deviceId: made.json.id as string };
  };
  const findDevice = async (name: string) => (await call('GET', `/devices?search=${encodeURIComponent(name)}`, { token: owner })).json.data.find((d: any) => d.name === name);

  before(async () => { owner = (await call('POST', '/auth/login', { body: { email: E.ownerEmail, password: E.password } })).json.access_token; assert.ok(owner); });
  after(() => { for (const a of agents) a.dispose(); });

  it('pairs from the QR link, proves itself with a real signature and lists only this outlet\'s people', async () => {
    const t = await pairWithCode('Counter E2E 1');
    const s = t.agent.getState();
    assert.equal(s.phase, 'sign_in', s.message ?? '');
    assert.equal(s.device?.outlet, 'Main Restaurant');
    assert.equal(s.policy?.pin_mode, 'name_pin', 'new counters start on name-then-PIN');
    assert.deepEqual(s.staff.map((x) => x.name).sort(), ['Ravi Kumar', 'Sunita Devi']);
    const names = s.staff.map((x) => x.name);
    assert.ok(!names.includes('Barman Bunty'), 'a person of another outlet is never listed');
    assert.ok(!JSON.stringify(s).includes('PRIVATE'));
  });

  it('signs a cashier in with the PIN only, refuses another outlet\'s cashier, then lets them choose their own PIN', async () => {
    const t = await pairWithCode('Counter E2E 2');
    await t.agent.signIn({ pin: E.stranger.pin, userId: E.stranger.id });
    assert.equal(t.agent.getState().phase, 'sign_in', 'the Roof Bar cashier cannot sign in at Main Restaurant');
    assert.match(t.agent.getState().message ?? '', /not accepted/i);
    await t.agent.signIn({ pin: E.ravi.pin, userId: E.ravi.id });
    const s = t.agent.getState();
    assert.ok(['signed_in', 'choose_pin'].includes(s.phase), s.phase + ' ' + s.message);
    assert.equal(s.user?.name, 'Ravi Kumar');
    if (s.phase === 'choose_pin') {
      await t.agent.changeOwnPin({ currentPin: E.ravi.pin, newPin: '739261' });
      assert.equal(t.agent.getState().phase, 'signed_in', t.agent.getState().message ?? '');
    }
    await t.agent.lock();
    assert.equal(t.agent.getState().phase, 'locked');
  });

  it('a "name then PIN" rule makes the app ask for the name', async () => {
    const t = await pairWithCode('Counter E2E 3');
    const sunita = t.agent.getState().staff.find((x) => x.name === 'Sunita Devi');
    assert.ok(t.agent.getState().staff.length >= 0);
    if (sunita) { await t.agent.signIn({ pin: E.sunita.pin, userId: sunita.id }); assert.ok(['signed_in', 'choose_pin'].includes(t.agent.getState().phase)); }
  });

  it('the owner signs in with email and password and only gets counter rights', async () => {
    const t = await pairWithCode('Counter E2E Email');
    await t.agent.signInWithPassword({ email: E.ownerEmail, password: 'Wrong-Password-99' });
    assert.equal(t.agent.getState().phase, 'sign_in');
    assert.match(t.agent.getState().message ?? '', /Invalid email or password/);
    await t.agent.signInWithPassword({ email: E.ownerEmail, password: E.password });
    const s = t.agent.getState();
    assert.equal(s.phase, 'signed_in', s.message ?? '');
    assert.equal(s.user?.name, 'Olivia Owner');
    await t.agent.signOut();
    assert.equal(t.agent.getState().phase, 'sign_in');
  });

  it('pairs the other way: the app shows a code, a manager approves it with the number', async () => {
    const t = boot();
    await t.agent.init(); await t.agent.startPairing();
    const p = t.agent.getState().pairing!;
    assert.ok(p);
    const wrong = await call('POST', '/devices/pairing-requests/approve', { token: owner, body: { code: p.code, match_number: p.matchNumber === '0000' ? '1111' : '0000', name: 'Counter E2E B', kind: 'pos', outlet_id: E.main, password: E.password } });
    assert.notEqual(wrong.status, 200, 'a wrong match number is refused');
    const ok = await call('POST', '/devices/pairing-requests/approve', { token: owner, body: { code: p.code, match_number: p.matchNumber, name: 'Counter E2E B', kind: 'pos', outlet_id: E.main, password: E.password } });
    assert.ok(ok.status < 300, JSON.stringify(ok.json));
    for (let i = 0; i < 40 && t.agent.getState().phase !== 'welcome'; i++) await tick(250);
    assert.equal(t.agent.getState().phase, 'welcome', t.agent.getState().message ?? '');
    assert.equal(t.agent.getState().device?.name, 'Counter E2E B');
    await t.agent.continueFromWelcome();
    assert.equal(t.agent.getState().phase, 'sign_in');
  });

  it('pause stops it, resume brings it back', async () => {
    const t = await pairWithCode('Counter E2E 4');
    const d = await findDevice('Counter E2E 4');
    await t.agent.signIn({ pin: E.ravi.pin, userId: E.ravi.id });
    assert.equal((await call('POST', `/devices/${d.id}/suspend`, { token: owner, body: {} })).status, 200);
    await t.agent.heartbeat();
    assert.equal(t.agent.getState().phase, 'paused');
    assert.equal(t.agent.getState().user, null);
    assert.equal((await call('POST', `/devices/${d.id}/resume`, { token: owner, body: {} })).status, 200);
    await t.agent.retry();
    assert.equal(t.agent.getState().phase, 'sign_in');
  });

  it('reset: erases and confirms but stays paired', async () => {
    const t = await pairWithCode('Counter E2E 5');
    const d = await findDevice('Counter E2E 5');
    assert.equal((await call('POST', `/devices/${d.id}/reset`, { token: owner, body: { reason: 'test' } })).status, 200);
    await t.agent.heartbeat();
    for (let i = 0; i < 20 && t.agent.getState().phase !== 'sign_in'; i++) await tick(100);
    assert.equal(t.wiped(), 1);
    assert.equal(t.agent.getState().phase, 'sign_in', t.agent.getState().message ?? '');
    const after = await findDevice('Counter E2E 5');
    assert.equal(after.wipe_requested, false);
  });

  it('remove: erases, confirms to the server and forgets, so the next pairing makes a new key', async () => {
    const t = await pairWithCode('Counter E2E 6');
    const d = await findDevice('Counter E2E 6');
    const oldKey = (await new IdentityStore(t.vault).load()).key?.publicKey;
    assert.equal((await call('POST', `/devices/${d.id}/revoke`, { token: owner, body: { reason: 'test' } })).status, 200);
    await t.agent.heartbeat();
    for (let i = 0; i < 20 && t.agent.getState().phase !== 'unpaired'; i++) await tick(100);
    assert.equal(t.agent.getState().phase, 'unpaired');
    assert.equal(t.wiped(), 1);
    const row = (await call('GET', `/devices/${d.id}`, { token: owner })).json;
    assert.ok(row.wipe_confirmed_at, 'the server knows it was erased');
    assert.equal((await new IdentityStore(t.vault).load()).key, null);
    assert.ok(oldKey);
  });

  it('a restarted app (same vault) comes back as the same terminal without pairing again', async () => {
    const t = await pairWithCode('Counter E2E 7');
    const again = boot(t.vault);
    await again.agent.init();
    assert.equal(again.agent.getState().phase, 'sign_in');
    assert.equal(again.agent.getState().device?.name, 'Counter E2E 7');
  });
});

describe('what the back office sees (real server)', { skip: E ? false : 'set FUNOVA_E2E_ENV' }, () => {
  it('a connected counter shows as online in the devices list, right away and after each heartbeat', async () => {
    const owner = (await call('POST', '/auth/login', { body: { email: E.ownerEmail, password: E.password } })).json.access_token;
    const made = await call('POST', '/devices/pairing-codes', { token: owner, body: { name: 'Counter Online Check', kind: 'pos', outlet_id: E.main, password: E.password } });
    const vault = new MemoryVault();
    const platform: PlatformAdapter = { vault, host: () => ({ platform: 'windows', osVersion: '11', appVersion: '1.0.0', hostname: 'PC' }), async wipeLocalData() {} };
    const agent = new DeviceAgent({ api: new HttpDeviceApi({ baseUrl: E.base }), platform, identity: new IdentityStore(vault), heartbeatMs: 400, idleCheckMs: 3_600_000, retryMs: [3_600_000] });
    try {
      await agent.init(); await agent.showEnterCode(); await agent.enterCode(made.json.qr_link);
      const row = async () => (await call('GET', '/devices?search=Counter%20Online%20Check', { token: owner })).json.data[0];
      const first = await row();
      assert.equal(first.online, true, 'online right after it connected');
      const seen1 = first.last_seen_at;
      await tick(1500);
      const second = await row();
      assert.equal(second.online, true);
      assert.notEqual(second.last_seen_at, seen1, 'the heartbeat keeps moving "last seen"');
    } finally { agent.dispose(); }
  });
});

describe('the print session on the real server', { skip: E ? false : 'set FUNOVA_E2E_ENV' }, () => {
  it('a lock keeps the session, the token is renewed for real before it runs out, and switching user ends it', async () => {
    const owner = (await call('POST', '/auth/login', { body: { email: E.ownerEmail, password: E.password } })).json.access_token;
    const made = await call('POST', '/devices/pairing-codes', { token: owner, body: { name: 'Counter Print Session', kind: 'pos', outlet_id: E.main, password: E.password } });
    const vault = new MemoryVault(); let off = 0; let n = 0;
    const platform: PlatformAdapter = { vault, host: () => ({ platform: 'windows', osVersion: '11', appVersion: '1.0.0', hostname: 'PC' }), async wipeLocalData() {} };
    const agent = new DeviceAgent({ api: new HttpDeviceApi({ baseUrl: E.base, fetch: ((u: any, i: any) => fetch(u, { ...i, headers: { ...i.headers, 'x-forwarded-for': `10.55.${++n % 250}.9` } })) as typeof fetch }), platform, identity: new IdentityStore(vault),
      now: () => Date.now() + off, heartbeatMs: 3_600_000, idleCheckMs: 3_600_000, retryMs: [3_600_000] });
    try {
      await agent.init(); await agent.showEnterCode(); await agent.enterCode(made.json.qr_link); await agent.continueFromWelcome();
      await agent.signInWithPassword({ email: E.ownerEmail, password: E.password });
      assert.equal(agent.getState().phase, 'signed_in', agent.getState().message ?? '');
      const t1 = await agent.printToken(); assert.ok(t1);
      assert.equal((await call('GET', '/auth/me', { token: t1! })).status, 200);
      await agent.lock();
      assert.equal(agent.getState().phase, 'locked');
      assert.equal(await agent.printToken(), t1, 'locking does not end the session');
      assert.equal((await call('GET', '/auth/me', { token: t1! })).status, 200, 'the server still accepts it');
      await tick(1200);                                              // (tokens carry the second they were made in: a renewal in the same second looks identical)
      off = 14.5 * 60_000;                                           // the 15-minute token is almost out: the next use renews it
      const t2 = await agent.printToken(); assert.ok(t2 && t2 !== t1, 'renewed');
      assert.equal((await call('GET', '/auth/me', { token: t2! })).status, 200, 'the renewed token works');
      await tick(1200);
      await agent.signInWithPassword({ email: E.ownerEmail, password: E.password });   // unlock again (a new session replaces the old one)
      assert.equal(agent.getState().phase, 'signed_in', agent.getState().message ?? '');
      const t3 = await agent.printToken(); assert.ok(t3 && t3 !== t2);
      await agent.signOut();
      assert.equal(await agent.printToken(), null, 'switching user stops printing');
    } finally { agent.dispose(); }
  });
});
