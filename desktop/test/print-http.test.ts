import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { createHash } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { HttpPrintApi, NoSessionError } from '../src/core/printing/api.ts';
import { PrintHub } from '../src/core/printing/hub.ts';
import { LanTransport, realLanDeps } from '../src/core/printing/transports/lan.ts';
import { TransportRouter } from '../src/core/printing/transports/router.ts';
import { STATUS_QUERY } from '../src/core/printing/escpos-local.ts';
import { ApiError } from '../src/core/errors.ts';

/** A real TCP "printer": records what it is sent, optionally answers status questions like a real one. */
function fakePrinter(answer?: Buffer) {
  const got: Buffer[] = [];
  const srv = net.createServer((s) => { s.on('data', (b) => { got.push(b); if (answer && b.equals(STATUS_QUERY)) s.write(answer); }); s.on('error', () => undefined); });
  return new Promise<{ port: number; got: Buffer[]; close: () => Promise<void> }>((r) => srv.listen(0, '127.0.0.1', () => r({ port: (srv.address() as AddressInfo).port, got, close: () => new Promise<void>((c) => srv.close(() => c())) })));
}

/** A stand-in for core-api's /printing routes with the same shapes (checked against printing.routes.ts and queue.service.ts). */
async function fakeServer(jobs: object[]) {
  const seen: { path: string; auth: string | undefined; outlet: string | undefined; body: any }[] = [];
  const queue = [...jobs];
  const srv = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : null;
      seen.push({ path: req.url!, auth: req.headers.authorization, outlet: req.headers['x-outlet-id'] as string | undefined, body });
      const json = (code: number, v: unknown) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)); };
      if (req.headers.authorization !== 'Bearer tok') return json(401, { error: 'Unauthorized', code: 'UNAUTHORIZED' });
      if (req.url === '/api/core/printing/printers') return json(200, { data: [printerRow] });
      if (req.url === '/api/core/printing/hub/heartbeat') return json(200, { server_time: new Date().toISOString(), queued_for_this_terminal: queue.length, poll_every_seconds: 2, device_id: 'dev1' });
      if (req.url === '/api/core/printing/hub/claim') return json(200, { data: queue.splice(0, 5) });
      if (req.url?.startsWith('/api/core/printing/hub/jobs/')) return json(200, { ok: true });
      if (req.url === '/api/core/printing/hub/local-report' || req.url === '/api/core/printing/hub/discovered') return json(200, { ok: true });
      json(404, { error: 'nope' });
    });
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  return { url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}/api/core`, seen, close: () => new Promise<void>((c) => { srv.closeAllConnections(); srv.close(() => c()); }) };
}
let printerRow: any;
const mkJob = (data: Buffer, port: number) => ({ id: 'job-1', kind: 'kot', title: 'KOT #12 Table 4', station_code: 'kitchen', order_id: null, copies: 2, attempt: 1, max_attempts: 3, format: 'escpos', render_mode: 'text', size_bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'), data_base64: data.toString('base64'), lease_seconds: 90,
  printer: { id: 'p1', name: 'Kitchen', role: 'kitchen', command_set: 'escpos', connection: 'lan', address: `127.0.0.1:${port}`, paper: '80mm', dpi: 203, has_drawer: false } });

test('end to end over real HTTP and real TCP: claim -> print on a network printer -> report', async () => {
  const prn = await fakePrinter(Buffer.from([0x12, 0x12, 0x12]));
  printerRow = { id: 'p1', name: 'Kitchen', role: 'kitchen', command_set: 'escpos', paper: '80mm', dpi: 203, connection: 'lan', address: `127.0.0.1:${prn.port}`, host_device_id: 'dev1', has_drawer: false, drawer_pin: 0, is_active: true, status: 'online', status_detail: null, characters_per_line: 48, cut: 'partial' };
  const data = Buffer.from('\x1b@KITCHEN SLIP\n\n');
  const srv = await fakeServer([mkJob(data, prn.port)]);
  let outbox: any[] = [];
  const api = new HttpPrintApi({ coreBaseUrl: srv.url, outletId: 'outlet-9', token: async () => 'tok', userAgent: 'test' });
  const hub = new PrintHub({ api, transport: new TransportRouter({ lan: new LanTransport({ ...realLanDeps, settleMs: 20 }), spooler: null as any, document: null as any, serial: null as any, usb: null, ble: null }), deviceId: 'dev1', appVersion: '0.2.0', outbox: { load: async () => outbox, save: async (j) => { outbox = j; } }, claimWaitSeconds: 0, sleep: async () => undefined });
  try {
    assert.equal(await hub.tick(), 1);
    assert.equal(Buffer.concat(prn.got.filter((b) => !b.equals(STATUS_QUERY))).toString('latin1'), data.toString('latin1').repeat(2), 'two copies reached the printer');
    const result = srv.seen.find((x) => x.path.includes('/hub/jobs/job-1/result'))!;
    assert.equal(result.body.status, 'printed');
    for (const s of srv.seen) { assert.equal(s.auth, 'Bearer tok'); assert.equal(s.outlet, 'outlet-9'); }
    const claim = srv.seen.find((x) => x.path.endsWith('/hub/claim'))!;
    assert.deepEqual(claim.body, { device_id: 'dev1', printer_ids: ['p1'], limit: 5, wait_seconds: 0 });
    const hb = srv.seen.find((x) => x.path.endsWith('/hub/heartbeat'))!;
    assert.deepEqual(hb.body.printers, [{ id: 'p1', status: 'online' }]); assert.equal(hb.body.app_version, '0.2.0');
    assert.equal(hub.view().printedToday, 1);
    // the quick tests go straight to the printer
    assert.deepEqual(await hub.localTest('p1', 'ruler'), { ok: true, message: 'Sent. Check the paper.' });
    assert.ok(Buffer.concat(prn.got).toString('latin1').includes('CALIBRATION'));
    assert.equal((await hub.localTest('p1', 'drawer')).ok, false);
  } finally { await srv.close(); await prn.close(); }
});

test('over real HTTP: a printer that is off is reported as failed with a reason', async () => {
  const dead = await fakePrinter(); const port = dead.port; await dead.close();
  printerRow = { id: 'p1', name: 'Kitchen', role: 'kitchen', command_set: 'escpos', paper: '80mm', dpi: 203, connection: 'lan', address: `127.0.0.1:${port}`, host_device_id: null, has_drawer: false, drawer_pin: 0, is_active: true, status: 'online', status_detail: null };
  const srv = await fakeServer([mkJob(Buffer.from('x'), port)]);
  const api = new HttpPrintApi({ coreBaseUrl: srv.url, outletId: 'o', token: async () => 'tok' });
  const hub = new PrintHub({ api, transport: new TransportRouter({ lan: new LanTransport({ ...realLanDeps, connectTimeoutMs: 300 }), spooler: null as any, document: null as any, serial: null as any, usb: null, ble: null }), deviceId: 'dev1', appVersion: '1', outbox: { load: async () => [], save: async () => undefined }, claimWaitSeconds: 0, sleep: async () => undefined });
  try {
    await hub.tick();
    const r = srv.seen.find((x) => x.path.includes('/result'))!;
    assert.equal(r.body.status, 'failed'); assert.equal(r.body.error_code, 'OFFLINE'); assert.equal(r.body.retry, true); assert.match(r.body.error, /Cannot reach the printer/);
    assert.equal(hub.view().printers[0]!.status, 'offline');
  } finally { await srv.close(); }
});

test('http api: no session, expired token and odd answers are told apart', async () => {
  const srv = await fakeServer([]); printerRow = { bogus: true };
  try {
    await assert.rejects(new HttpPrintApi({ coreBaseUrl: srv.url, outletId: 'o', token: async () => null }).printers(), NoSessionError);
    await assert.rejects(new HttpPrintApi({ coreBaseUrl: srv.url, outletId: 'o', token: async () => 'old' }).printers(), (e: any) => e instanceof ApiError && e.status === 401);
    await assert.rejects(new HttpPrintApi({ coreBaseUrl: srv.url, outletId: 'o', token: async () => 'tok' }).printers(), (e: any) => e instanceof ApiError && e.code === 'BAD_SERVER_ANSWER');
  } finally { await srv.close(); }
});
