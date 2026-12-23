import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpSyncTransport } from '../src/core/sync/transport.ts';
import { TransportError } from '../src/vendor/sync-client/index.ts';

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
const make = (f: typeof fetch, token: string | null = 'tok') => new HttpSyncTransport({ coreBaseUrl: 'http://core.test/api/core/', outletId: 'o1', terminalId: 'd1', token: async () => token, fetch: f, timeoutMs: 200,
  heartbeatExtras: () => ({ name: 'Counter 1', app_version: '1.0.0' }) });
const kind = async (p: Promise<unknown>) => { try { await p; return 'ok'; } catch (e) { return e instanceof TransportError ? `${e.kind}${e.status ? ':' + e.status : ''}` : 'other'; } };

test('transport: sends the person\'s token, the outlet and the terminal, and merges the extras into the heartbeat', async () => {
  let seen: { url: string; init: RequestInit } | null = null;
  const t = make((async (url: string, init: RequestInit) => { seen = { url, init }; return new Response(JSON.stringify({ server_time: 'x', device_status: 'active' })); }) as unknown as typeof fetch);
  await t.heartbeat({ pending_count: 2 });
  const h = seen!.init.headers as Record<string, string>;
  assert.equal(seen!.url, 'http://core.test/api/core/sync/heartbeat');
  assert.equal(h.Authorization, 'Bearer tok'); assert.equal(h['X-Outlet-Id'], 'o1'); assert.equal(h['X-Terminal-Id'], 'd1');
  assert.deepEqual(JSON.parse(String(seen!.init.body)), { name: 'Counter 1', app_version: '1.0.0', pending_count: 2 });
  assert.equal(seen!.init.redirect, 'error');
});

test('transport: nobody signed in is "auth" without asking the server', async () => {
  let called = 0;
  const t = make((async () => { called++; return new Response('{}'); }) as unknown as typeof fetch, null);
  assert.equal(await kind(t.pull({ cursor: 0 })), 'auth:401');
  assert.equal(called, 0);
});

test('transport: how answers are understood', async () => {
  const hb = { server_time: 'x', device_status: 'active' };
  const cases: Array<[string, typeof fetch, string]> = [
    ['no connection', (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch, 'network'],
    ['bad gateway', reply(502, 'oops') as unknown as typeof fetch, 'network:502'],
    ['unavailable', reply(503, '') as unknown as typeof fetch, 'network:503'],
    ['a Wi-Fi login page with 200', reply(200, '<html>Please log in</html>') as unknown as typeof fetch, 'network'],
    ['an empty 200', reply(200, '') as unknown as typeof fetch, 'network'],
    ['token expired', reply(401, { error: 'expired' }) as unknown as typeof fetch, 'auth:401'],
    ['not allowed', reply(403, { error: 'no' }) as unknown as typeof fetch, 'auth:403'],
    ['too many', reply(429, { error: 'slow' }, { 'retry-after': '7' }) as unknown as typeof fetch, 'server:429'],
    ['server error', reply(500, { error: 'boom' }) as unknown as typeof fetch, 'server:500'],
    ['a request the server cannot read', reply(400, { error: 'bad', code: 'VALIDATION' }) as unknown as typeof fetch, 'client:400'],
    ['an answer of another shape', reply(200, { hello: 'world' }) as unknown as typeof fetch, 'network'],
    ['fine', reply(200, hb) as unknown as typeof fetch, 'ok'],
  ];
  for (const [name, f, want] of cases) assert.equal(await kind(make(f).heartbeat({})), want, name);
});

test('transport: a slow server is cut off and counts as no connection', async () => {
  const t = make(((_u: string, init: RequestInit) => new Promise((_r, rej) => init.signal!.addEventListener('abort', () => rej(new Error('aborted'))))) as unknown as typeof fetch);
  assert.equal(await kind(t.heartbeat({})), 'network');
});

test('transport: Retry-After is kept so the engine waits as long as the server asked', async () => {
  const t = make(reply(429, { error: 'slow' }, { 'retry-after': '7' }) as unknown as typeof fetch);
  try { await t.pull({ cursor: 1 }); assert.fail('should throw'); } catch (e) { assert.equal((e as TransportError).retryAfterMs, 7000); }
});

test('transport: pull and bootstrap put their parameters in the address', async () => {
  const urls: string[] = [];
  const t = make((async (u: string) => { urls.push(u); return new Response(JSON.stringify({ server_time: 'x', cursor: 3, orders: [], has_more: false })); }) as unknown as typeof fetch);
  await t.pull({ cursor: 5, cursors: { cloud: 9 }, revisions: { menu: 'a' } });
  await t.bootstrap(['menu', 'tax']);
  assert.ok(urls[0]!.includes('cursor=9') && urls[0]!.includes('revisions='));
  assert.ok(urls[1]!.endsWith('/sync/bootstrap?sections=menu%2Ctax'));
});
