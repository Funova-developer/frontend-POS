import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EscposBuilder, parseStatus, ruler, testPage, calibrationStrip, STATUS_QUERY } from '../src/core/printing/escpos-local.ts';
import { parseHostPort, isPrivateIp, parseSerial, assertPlainPrinterName } from '../src/core/printing/transports/address.ts';
import { pickBluetoothCom } from '../src/core/printing/transports/bluetooth.ts';
import { LanTransport, type LanDeps, type Socketish } from '../src/core/printing/transports/lan.ts';
import { SerialTransport, type SerialPortLike } from '../src/core/printing/transports/serial.ts';
import { SpoolerTransport, explainWinError, RAW_PRINT_SCRIPT } from '../src/core/printing/transports/spooler.ts';
import { TransportRouter } from '../src/core/printing/transports/router.ts';
import { detectFromName, isVirtualPrinter, buildDiscovered } from '../src/core/printing/discovery.ts';
import { PrintHub } from '../src/core/printing/hub.ts';
import { PrintError } from '../src/core/printing/errors.ts';
import { NoSessionError, type PrintApiPort, type LocalJob } from '../src/core/printing/api.ts';
import { NetworkError } from '../src/core/errors.ts';
import type { JobPrinter, PrintJob, PrinterTransport, PrinterView, Probe } from '../src/core/printing/types.ts';

const P = (o: Partial<JobPrinter> = {}): JobPrinter => ({ id: 'p1', name: 'Bill', role: 'receipt', command_set: 'escpos', connection: 'lan', address: '192.168.1.50', paper: '80mm', dpi: 203, has_drawer: true, ...o });

/* ---------------------------------------------- escpos ---------------------------------------------- */
test('escpos: builder writes the right bytes and keeps text plain ASCII', () => {
  const b = new EscposBuilder().init().align('center').bold(true).text('Hi ₹5').raw(0x0a).cut('full').drawer(1).build();
  assert.deepEqual([...b.subarray(0, 2)], [0x1b, 0x40]);
  assert.ok(b.includes(Buffer.from('Hi ?5')));                       // the rupee sign never reaches a printer that cannot print it
  assert.ok(b.includes(Buffer.from([0x1d, 0x56, 0x30])));            // full cut
  assert.deepEqual([...b.subarray(b.length - 5)], [0x1b, 0x70, 1, 50, 100]);
});
test('escpos: status answers are understood, silence is not an error', () => {
  assert.equal(parseStatus(Buffer.from([0x12])), null);
  assert.deepEqual(parseStatus(Buffer.from([0x12, 0x12, 0x12])), { reachable: true, offline: false, coverOpen: false, paperOut: false, paperLow: false, error: false });
  assert.equal(parseStatus(Buffer.from([0x1a, 0x12, 0x12]))!.offline, true);
  assert.equal(parseStatus(Buffer.from([0x12, 0x16, 0x12]))!.coverOpen, true);
  assert.equal(parseStatus(Buffer.from([0x12, 0x32, 0x12]))!.paperOut, true);
  assert.equal(parseStatus(Buffer.from([0x12, 0x12, 0x1e]))!.paperLow, true);
  assert.equal(STATUS_QUERY.length, 9);
});
test('escpos: the ruler and test pages fit the line', () => {
  assert.equal(ruler(12), '123456789012'.replace('12', '12').slice(0, 12).replace(/./g, (_, i) => String((i + 1) % 10)));
  for (const cols of [32, 42, 48]) {
    const t = testPage({ name: 'Counter printer', where: 'LAN', cols, cut: 'partial', drawer: 0 }).toString('latin1');
    for (const line of t.split('\n')) assert.ok(!/^\d{3,}$/.test(line) || line.length <= cols + 3);
    assert.ok(calibrationStrip({ cols, cut: 'none' }).length > cols);
  }
});

/* ---------------------------------------------- addresses ---------------------------------------------- */
test('address: host and port, private networks only', () => {
  assert.deepEqual(parseHostPort('192.168.1.50'), { host: '192.168.1.50', port: 9100 });
  assert.deepEqual(parseHostPort('kitchen.local:9101'), { host: 'kitchen.local', port: 9101 });
  for (const bad of ['', 'a b', '1.2.3.4:99999', 'http://x', '1.2.3.4:0']) assert.throws(() => parseHostPort(bad), (e: any) => e.code === 'BAD_ADDRESS');
  for (const ok of ['192.168.0.9', '10.1.2.3', '172.16.0.1', '172.31.255.1', '127.0.0.1', '169.254.1.1', '::1', 'fe80::1', 'fd00::5']) assert.ok(isPrivateIp(ok), ok);
  for (const no of ['8.8.8.8', '172.32.0.1', '172.15.0.1', '1.1.1.1', '2001:db8::1']) assert.ok(!isPrivateIp(no), no);
  assert.deepEqual(parseSerial('com3:19200'), { path: 'COM3', baud: 19200 });
  assert.throws(() => parseSerial('COM3; rm'), (e: any) => e.code === 'BAD_ADDRESS');
  assert.throws(() => assertPlainPrinterName('a\u0000b'));
  assert.equal(assertPlainPrinterName('  POS-80  '), 'POS-80');
});
test('bluetooth: the COM port is found from the printer address', () => {
  const rows = [{ name: 'Standard Serial over Bluetooth link (COM7)', deviceId: 'BTHENUM\\{00001101}_LOCALMFG&0002\\7&1&0&001122334455_C00000000' }];
  assert.equal(pickBluetoothCom('00:11:22:33:44:55', rows), 'COM7');
  assert.equal(pickBluetoothCom('com9', rows), 'COM9');
  assert.throws(() => pickBluetoothCom('AA:BB:CC:DD:EE:FF', rows), (e: any) => e.code === 'OFFLINE');
  assert.throws(() => pickBluetoothCom('nonsense', rows), (e: any) => e.code === 'BAD_ADDRESS');
});

/* ---------------------------------------------- LAN ---------------------------------------------- */
class FakeSocket implements Socketish {
  written: Buffer[] = []; destroyed = false; handlers: Record<string, ((...a: any[]) => void)[]> = {};
  constructor(private mode: 'ok' | 'refuse' | 'hang' | 'answer', private answer = Buffer.alloc(0)) {
    queueMicrotask(() => { if (mode === 'refuse') this.fire('error', Object.assign(new Error('x'), { code: 'ECONNREFUSED' })); else if (mode !== 'hang') this.fire('connect'); });
  }
  fire(ev: string, ...a: any[]) { for (const h of [...(this.handlers[ev] ?? [])]) h(...a); }
  on(ev: string, fn: any) { (this.handlers[ev] ??= []).push(fn); return this; }
  once(ev: string, fn: any) { const w = (...a: any[]) => { this.handlers[ev] = (this.handlers[ev] ?? []).filter((x) => x !== w); fn(...a); }; return this.on(ev, w); }
  write(b: Buffer, cb?: (e?: Error | null) => void) { this.written.push(b); cb?.(null); if (this.mode === 'answer' && b.equals(Buffer.from([0x10, 4, 1, 0x10, 4, 2, 0x10, 4, 4]))) queueMicrotask(() => this.fire('data', this.answer)); return true; }
  end() { this.destroyed = true; } destroy() { this.destroyed = true; } setTimeout(ms: number) { if (ms && this.mode === 'hang') setTimeout(() => this.fire('timeout'), 5); return this; }
}
const lanDeps = (mode: 'ok' | 'refuse' | 'hang' | 'answer', answer?: Buffer, ip = '192.168.1.50'): { d: LanDeps; sock: FakeSocket[] } => {
  const sock: FakeSocket[] = [];
  return { sock, d: { connect: () => { const s = new FakeSocket(mode, answer); sock.push(s); return s; }, resolve: async (h) => { if (h === 'nohost') throw new Error('x'); return h === 'public.example' ? '8.8.8.8' : ip; }, connectTimeoutMs: 50, writeTimeoutMs: 200, probeTimeoutMs: 30, settleMs: 0 } };
};
test('lan: sends the bytes; refuses public addresses, files and dead printers with clear words', async () => {
  const a = lanDeps('ok'); await new LanTransport(a.d).send(P(), Buffer.from('hello'), 'escpos');
  assert.equal(Buffer.concat(a.sock[0]!.written).toString(), 'hello');
  await assert.rejects(new LanTransport(lanDeps('ok').d).send(P({ address: 'public.example' }), Buffer.from('x'), 'escpos'), (e: any) => e.code === 'NOT_ALLOWED' && e.retry === false);
  await assert.rejects(new LanTransport(lanDeps('ok').d).send(P({ address: 'nohost' }), Buffer.from('x'), 'escpos'), (e: any) => e.code === 'OFFLINE');
  await assert.rejects(new LanTransport(lanDeps('refuse').d).send(P(), Buffer.from('x'), 'escpos'), (e: any) => e.code === 'OFFLINE' && /ECONNREFUSED/.test(e.message));
  await assert.rejects(new LanTransport(lanDeps('hang').d).send(P(), Buffer.from('x'), 'escpos'), (e: any) => e.code === 'OFFLINE');
  await assert.rejects(new LanTransport(lanDeps('ok').d).send(P(), Buffer.from('x'), 'pdf'), (e: any) => e.code === 'UNSUPPORTED');
});
test('lan: status probe reads paper-out, treats silence as online, and reports unreachable', async () => {
  assert.equal((await new LanTransport(lanDeps('answer', Buffer.from([0x12, 0x32, 0x12])).d).probe(P())).status, 'paper_out');
  assert.equal((await new LanTransport(lanDeps('answer', Buffer.from([0x12, 0x12, 0x12])).d).probe(P())).status, 'online');
  assert.equal((await new LanTransport(lanDeps('ok').d).probe(P())).status, 'online');
  assert.equal((await new LanTransport(lanDeps('refuse').d).probe(P())).status, 'offline');
  assert.equal((await new LanTransport(lanDeps('ok').d).probe(P({ address: 'public.example' }))).status, 'error');
  assert.equal((await new LanTransport(lanDeps('ok').d).probe(P({ command_set: 'zpl' }))).status, 'online');
});

/* ---------------------------------------------- serial ---------------------------------------------- */
const fakePort = (fail?: string): { port: SerialPortLike; out: Buffer[]; closed: () => boolean } => {
  const out: Buffer[] = []; let closed = false;
  return { out, closed: () => closed, port: { write: (b, cb) => { out.push(b); cb(fail ? new Error(fail) : null); }, drain: (cb) => cb(null), close: (cb) => { closed = true; cb?.(); }, on: () => undefined } };
};
test('serial: big slips go in small pieces and the port is always closed', async () => {
  const fp = fakePort();
  await new SerialTransport({ open: async () => fp.port, probeTimeoutMs: 10, settleMs: 0 }).send(P({ connection: 'serial', address: 'COM3' }), Buffer.alloc(1300, 1), 'escpos');
  assert.deepEqual(fp.out.map((b) => b.length), [512, 512, 276]); assert.ok(fp.closed());
  const bad = fakePort('Access denied');
  await assert.rejects(new SerialTransport({ open: async () => bad.port, probeTimeoutMs: 10, settleMs: 0 }).send(P({ connection: 'serial', address: 'COM3' }), Buffer.from('x'), 'escpos'), (e: any) => e.code === 'BUSY');
  assert.ok(bad.closed());
  await assert.rejects(new SerialTransport({ open: async () => { throw new Error('File not found'); }, probeTimeoutMs: 10, settleMs: 0 }).send(P({ connection: 'serial', address: 'COM3' }), Buffer.from('x'), 'escpos'), (e: any) => e.code === 'OFFLINE');
});

/* ---------------------------------------------- Windows spooler ---------------------------------------------- */
test('spooler: the name and file go through the environment, never into the script', async () => {
  const calls: { script: string; env: Record<string, string> }[] = [];
  const t = new SpoolerTransport({
    runPowerShell: async (script, env) => { calls.push({ script, env }); return { code: 0, stderr: '' }; },
    tempFile: async () => ({ path: 'C:\\t\\x.bin', remove: async () => undefined }),
    installed: async () => [{ name: 'EPSON TM-T82', port: 'USB001', isDefault: false, virtual: false }],
  });
  await t.send(P({ connection: 'usb', address: '' }), Buffer.from('x'), 'escpos', { title: 'KOT #5' });
  assert.equal(calls[0]!.env.FUNOVA_PRINTER, 'EPSON TM-T82'); assert.equal(calls[0]!.script, RAW_PRINT_SCRIPT);
  assert.ok(!RAW_PRINT_SCRIPT.includes('EPSON'));
  await t.send(P({ connection: 'system', address: 'a"; Remove-Item x; "' }), Buffer.from('x'), 'escpos', { title: 'a\nb' });
  assert.equal(calls[1]!.env.FUNOVA_PRINTER, 'a"; Remove-Item x; "');                // harmless: it is only ever a name
  assert.equal(calls[1]!.env.FUNOVA_TITLE, 'a b');
});
test('spooler: USB with no name picks the only real USB printer, and says why when it cannot', async () => {
  const mk = (list: any[]) => new SpoolerTransport({ runPowerShell: async () => ({ code: 0, stderr: '' }), tempFile: async () => ({ path: 'x', remove: async () => undefined }), installed: async () => list });
  await assert.rejects(mk([]).send(P({ connection: 'usb', address: '' }), Buffer.from('x'), 'escpos', { title: 't' }), (e: any) => e.code === 'NO_PRINTER');
  await assert.rejects(mk([{ name: 'A', port: 'USB001', isDefault: false, virtual: false }, { name: 'B', port: 'USB002', isDefault: false, virtual: false }]).send(P({ connection: 'usb', address: '' }), Buffer.from('x'), 'escpos', { title: 't' }), (e: any) => /several/.test(e.message));
  await assert.rejects(mk([{ name: 'PDF', port: 'USB003', isDefault: false, virtual: true }]).send(P({ connection: 'usb', address: '' }), Buffer.from('x'), 'escpos', { title: 't' }), (e: any) => e.code === 'NO_PRINTER');
});
test('spooler: Windows error numbers become plain words', () => {
  assert.equal(explainWinError(1801, 'X').code, 'NO_PRINTER'); assert.equal(explainWinError(1801, 'X').retry, false);
  assert.equal(explainWinError(29, 'X').code, 'OFFLINE'); assert.equal(explainWinError(5, 'X').code, 'NOT_ALLOWED'); assert.equal(explainWinError(999, 'X').code, 'DRIVER');
});

/* ---------------------------------------------- router ---------------------------------------------- */
test('router: picks the way to the printer from connection, address and file type', () => {
  const tag = (n: string): PrinterTransport => ({ send: async () => { throw new Error(n); }, probe: async () => ({ status: 'online' }) });
  const r = new TransportRouter({ lan: tag('lan'), spooler: tag('spooler'), document: tag('document'), serial: tag('serial'), usb: tag('usb'), ble: tag('ble') });
  const is = (p: JobPrinter, f: any) => r.pick(p, f);
  assert.equal(is(P(), 'escpos') as any, (r as any).t.lan);
  assert.equal(is(P({ connection: 'usb', address: '04b8:0e15' }), 'escpos') as any, (r as any).t.usb);
  assert.equal(is(P({ connection: 'usb', address: '' }), 'escpos') as any, (r as any).t.spooler);
  assert.equal(is(P({ connection: 'usb', address: 'POS-80' }), 'escpos') as any, (r as any).t.spooler);
  assert.equal(is(P({ connection: 'bluetooth', address: '00:11:22:33:44:55' }), 'escpos') as any, (r as any).t.serial);
  assert.equal(is(P({ connection: 'bluetooth', address: 'COM5' }), 'escpos') as any, (r as any).t.serial);
  assert.equal(is(P({ connection: 'bluetooth', address: 'MyPrinter' }), 'escpos') as any, (r as any).t.ble);
  assert.equal(is(P({ connection: 'serial', address: 'COM3' }), 'escpos') as any, (r as any).t.serial);
  assert.equal(is(P({ connection: 'system', address: 'HP', command_set: 'system' }), 'pdf') as any, (r as any).t.document);
  assert.equal(is(P({ connection: 'lan' }), 'png') as any, (r as any).t.document);
  assert.equal(is(P({ connection: 'system', address: 'POS-80' }), 'escpos') as any, (r as any).t.spooler);
  const none = new TransportRouter({ lan: tag('l'), spooler: tag('s'), document: tag('d'), serial: tag('se'), usb: null, ble: null });
  assert.throws(() => none.pick(P({ connection: 'usb', address: '04b8:0e15' }), 'escpos'), (e: any) => e.code === 'UNSUPPORTED');
  assert.throws(() => none.pick(P({ connection: 'bluetooth', address: 'MyPrinter' }), 'escpos'), (e: any) => e.code === 'UNSUPPORTED');
});

/* ---------------------------------------------- discovery ---------------------------------------------- */
test('discovery: brand and paper width guessed from the name, virtual printers left out', () => {
  assert.deepEqual(detectFromName('EPSON TM-T82 Receipt'), { brand: 'epson', paperMm: 80 });
  assert.deepEqual(detectFromName('POS-58 Printer'), { brand: null, paperMm: 58 });
  assert.equal(detectFromName('Xprinter XP-58IIH').brand, 'xprinter');
  assert.equal(detectFromName('TVS RP 3160 GOLD').brand, 'tvs');
  assert.ok(isVirtualPrinter('Microsoft Print to PDF') && isVirtualPrinter('Fax') && !isVirtualPrinter('Epson TM-T20'));
  const d = buildDiscovered([{ name: 'Microsoft Print to PDF', port: 'PORTPROMPT:', isDefault: false }, { name: 'EPSON TM-T20', port: 'USB001', isDefault: true }],
    [{ path: 'COM7', friendly: 'Standard Serial over Bluetooth link (COM7)' }, { path: 'COM1', friendly: 'Communications Port (COM1)' }]);
  assert.deepEqual(d.map((x) => [x.name, x.connection]), [['EPSON TM-T20', 'system'], ['Standard Serial over Bluetooth link (COM7)', 'bluetooth'], ['Communications Port (COM1)', 'serial']]);
});

/* ---------------------------------------------- hub ---------------------------------------------- */
const view = (o: Partial<PrinterView> = {}): PrinterView => ({ id: 'p1', name: 'Bill', role: 'receipt', command_set: 'escpos', paper: '80mm', dpi: 203, connection: 'lan', address: '192.168.1.50', host_device_id: null, has_drawer: true, drawer_pin: 0, is_active: true, status: 'online', status_detail: null, ...o });
const job = (data: Buffer, o: Partial<PrintJob> = {}): PrintJob => ({ id: 'j1', kind: 'bill', title: 'Bill #7', station_code: null, order_id: null, copies: 1, attempt: 1, max_attempts: 3, format: 'escpos', render_mode: 'text', size_bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'), data_base64: data.toString('base64'), lease_seconds: 90, printer: P(), ...o });
function rig(opts: { jobs?: PrintJob[][]; printers?: PrinterView[]; send?: (p: JobPrinter, d: Buffer) => Promise<void>; resultFails?: boolean; probe?: Probe } = {}) {
  const results: any[] = []; const sent: Buffer[] = []; const heartbeats: any[] = []; const reports: LocalJob[][] = []; let stored: LocalJob[] = []; let claims = 0;
  const api: PrintApiPort = {
    claim: async () => { if (opts.jobs && claims >= opts.jobs.length) return []; return opts.jobs?.[claims++] ?? []; },
    result: async (id, i) => { if (opts.resultFails) throw new NetworkError(); results.push({ id, ...i }); },
    heartbeat: async (i) => { heartbeats.push(i); return { pollEverySeconds: 5, queued: 0 }; },
    discovered: async () => undefined, printers: async () => opts.printers ?? [view()], localReport: async (j) => { reports.push(j); },
  };
  const transport: PrinterTransport = { send: async (p, d) => { await opts.send?.(p, d); sent.push(d); }, probe: async () => opts.probe ?? { status: 'online' } };
  const hub = new PrintHub({ api, transport, deviceId: 'dev1', appVersion: '0.2.0', outbox: { load: async () => stored, save: async (j) => { stored = j; } }, sleep: async () => undefined, claimWaitSeconds: 0 });
  return { hub, results, sent, heartbeats, reports, stored: () => stored };
}
test('hub: prints a claimed slip, repeats it per copy and reports success', async () => {
  const r = rig({ jobs: [[job(Buffer.from('KOT'), { copies: 2 })]] });
  assert.equal(await r.hub.tick(), 1);
  assert.equal(r.sent.length, 2); assert.equal(r.results[0].status, 'printed');
  assert.equal(r.hub.view().printedToday, 1); assert.equal(r.hub.view().jobs[0]!.status, 'printed');
});
test('hub: a damaged slip is refused and reported, never printed', async () => {
  const bad = job(Buffer.from('abc')); bad.data_base64 = Buffer.from('abd').toString('base64');
  const r = rig({ jobs: [[bad]] }); await r.hub.tick();
  assert.equal(r.sent.length, 0); assert.equal(r.results[0].status, 'failed'); assert.equal(r.results[0].errorCode, 'BAD_DATA');
});
test('hub: a failed print goes back with the reason and the printer is marked', async () => {
  const r = rig({ jobs: [[job(Buffer.from('x'))]], send: async () => { throw new PrintError('PAPER_OUT', 'The paper roll is empty.'); } });
  await r.hub.tick();
  assert.deepEqual([r.results[0].status, r.results[0].errorCode, r.results[0].retry], ['failed', 'PAPER_OUT', true]);
  assert.equal(r.hub.view().printers[0]!.status, 'paper_out'); assert.equal(r.hub.view().failedToday, 1);
});
test('hub: when the server cannot be told, the result is kept and sent later', async () => {
  const r = rig({ jobs: [[job(Buffer.from('x'))]], resultFails: true });
  await r.hub.tick();
  assert.equal(r.stored().length, 1); assert.equal(r.stored()[0]!.status, 'printed');
  // simulate a restart: a new hub with the stored outbox reports it first
  const r2 = rig(); (r2.hub as any).outbox = r.stored(); await r2.hub.tick();
  assert.equal(r2.reports[0]!.length, 1); assert.equal(r2.stored().length, 0);
});
test('hub: only printers of this computer are served, and health goes to the server', async () => {
  const r = rig({ printers: [view({ id: 'a', host_device_id: 'other' }), view({ id: 'b', host_device_id: 'dev1' }), view({ id: 'c', host_device_id: null }), view({ id: 'd', is_active: false })], probe: { status: 'paper_low', detail: 'nearly finished' } });
  await r.hub.tick();
  assert.deepEqual(r.heartbeats[0].printers.map((p: any) => p.id).sort(), ['b', 'c']); assert.equal(r.heartbeats[0].printers[0].status, 'paper_low');
  assert.deepEqual(r.hub.view().printers.map((p) => p.id).sort(), ['b', 'c']);
});
test('hub: no printers on this computer means no claiming', async () => {
  const r = rig({ printers: [view({ host_device_id: 'other' })] });
  assert.equal(await r.hub.tick(), 0);
});
test('hub: loop pauses without a session and carries on after sign-in', async () => {
  let signedIn = false; const results: string[] = []; let claimed = 0;
  const api: PrintApiPort = { claim: async () => { if (!signedIn) throw new NoSessionError(); claimed++; return claimed === 1 ? [job(Buffer.from('x'))] : []; }, result: async (id) => { results.push(id); }, heartbeat: async () => ({ pollEverySeconds: 5, queued: 0 }), discovered: async () => undefined, printers: async () => [view()], localReport: async () => undefined };
  const hub = new PrintHub({ api, transport: { send: async () => undefined, probe: async () => ({ status: 'online' }) }, deviceId: 'dev1', appVersion: '1', outbox: { load: async () => [], save: async () => undefined }, claimWaitSeconds: 0,
    sleep: async () => { await new Promise((r) => setTimeout(r, 2)); } });
  const states: string[] = []; hub.subscribe((v) => states.push(v.status));
  hub.start(); await new Promise((r) => setTimeout(r, 30));
  assert.ok(states.includes('waiting_sign_in')); signedIn = true; await new Promise((r) => setTimeout(r, 60));
  await hub.stop(); assert.deepEqual(results, ['j1']); assert.equal(hub.view().status, 'stopped');
});
test('hub: a direct test print goes only to printers of this computer', async () => {
  const r = rig({ printers: [view({ id: 'a', host_device_id: 'other' }), view({ id: 'b' })] }); await r.hub.tick();
  assert.equal((await r.hub.directSend('a', Buffer.from('x'), 't')).ok, false);
  assert.equal((await r.hub.directSend('b', Buffer.from('x'), 't')).ok, true);
  const f = rig({ send: async () => { throw new PrintError('OFFLINE', 'Switched off.'); } }); await f.hub.tick();
  assert.deepEqual(await f.hub.directSend('p1', Buffer.from('x'), 't'), { ok: false, message: 'Switched off.' });
});
