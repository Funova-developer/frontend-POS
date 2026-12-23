import { app, BrowserWindow, session } from 'electron';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import type { SecretVault } from '../core/ports.ts';
import { PrintError } from '../core/printing/errors.ts';
import { buildDiscovered, isVirtualPrinter, usbAddress, type PortInfo, type WinPrinter } from '../core/printing/discovery.ts';
import type { LocalJob } from '../core/printing/api.ts';
import { TransportRouter } from '../core/printing/transports/router.ts';
import { LanTransport, realLanDeps } from '../core/printing/transports/lan.ts';
import { SerialTransport, type SerialPortLike } from '../core/printing/transports/serial.ts';
import { SpoolerTransport, type SpoolerDeps } from '../core/printing/transports/spooler.ts';
import { UsbTransport, type UsbDevice } from '../core/printing/transports/usb.ts';
import { DocumentTransport, type DocumentPrinter } from '../core/printing/transports/document.ts';
import { WindowsBluetooth, type PortRow } from '../core/printing/transports/bluetooth.ts';
import type { Discovered } from '../core/printing/types.ts';

/**
 * Everything that touches this computer's printers: the Windows print queue (PowerShell), COM / Bluetooth ports, USB, PDF and
 * picture printing. The printing logic itself is in `src/core/printing` and is tested without any of this.
 * Written for Windows; each part says plainly what happens on another system.
 */
const IS_WIN = process.platform === 'win32';

/* ------------------------------------------------ PowerShell (no shell, no string building) ------------------------------------------------ */
export function runPowerShell(script: string, env: Record<string, string> = {}, timeoutMs = 30_000): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    if (!IS_WIN) return reject(new PrintError('UNSUPPORTED', 'Windows printing is only available on Windows.', false));
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], { env: { ...process.env, ...env }, windowsHide: true, shell: false });
    let out = ''; let err = '';
    const timer = setTimeout(() => { p.kill(); reject(new PrintError('TIMEOUT', 'Windows took too long to answer.')); }, timeoutMs);
    p.stdout.on('data', (d: Buffer) => { out += d.toString('utf8'); if (out.length > 1_000_000) p.kill(); });
    p.stderr.on('data', (d: Buffer) => { err += d.toString('utf8').slice(0, 2000); });
    p.on('error', () => { clearTimeout(timer); reject(new PrintError('DRIVER', 'Windows PowerShell could not be started.')); });
    p.on('close', (code) => { clearTimeout(timer); resolve({ code: code ?? 1, stdout: out, stderr: err }); });
  });
}

const jsonRows = <T>(stdout: string, schema: z.ZodType<T>): T[] => {
  const t = stdout.trim().replace(/^\uFEFF/, '');
  if (!t) return [];
  try { const v = JSON.parse(t); return z.array(schema).parse(Array.isArray(v) ? v : [v]); } catch { return []; }
};

const winPrinter = z.object({ Name: z.string(), PortName: z.string().nullable().optional(), Default: z.boolean().nullable().optional() });
let printerCache: { at: number; rows: WinPrinter[] } | null = null;
export async function windowsPrinters(maxAgeMs = 4000): Promise<WinPrinter[]> {
  if (printerCache && Date.now() - printerCache.at < maxAgeMs) return printerCache.rows;
  if (!IS_WIN) return [];
  const r = await runPowerShell('@(Get-CimInstance Win32_Printer | Select-Object Name,PortName,Default) | ConvertTo-Json -Compress');
  const rows = jsonRows(r.stdout, winPrinter).map((x) => ({ name: x.Name, port: x.PortName ?? '', isDefault: !!x.Default, virtual: isVirtualPrinter(x.Name) }));
  printerCache = { at: Date.now(), rows };
  return rows;
}

const portRow = z.object({ Name: z.string(), DeviceID: z.string() });
async function comPortRows(): Promise<PortRow[]> {
  if (!IS_WIN) return [];
  const r = await runPowerShell(String.raw`@(Get-CimInstance Win32_PnPEntity | Where-Object { $_.Name -match '\(COM\d+\)' } | Select-Object Name,DeviceID) | ConvertTo-Json -Compress`);
  return jsonRows(r.stdout, portRow).map((x) => ({ name: x.Name, deviceId: x.DeviceID }));
}

/* ------------------------------------------------ the transports ------------------------------------------------ */
async function tempFile(data: Buffer) {
  const dir = join(app.getPath('temp'), 'funova-print'); await mkdir(dir, { recursive: true });
  const path = join(dir, `${randomBytes(8).toString('hex')}.bin`);
  await writeFile(path, data, { mode: 0o600 });
  return { path, remove: () => unlink(path) };
}
const spoolerDeps: SpoolerDeps = {
  runPowerShell: async (script, env) => { const r = await runPowerShell(script, env); return { code: r.code, stderr: r.stderr }; },
  tempFile,
  installed: async () => (await windowsPrinters()).map((p) => ({ name: p.name, port: p.port, isDefault: p.isDefault, virtual: !!p.virtual })),
};

/** Optional hardware libraries are loaded only when needed, and a missing one gives a clear message instead of a crash. */
async function optional<T>(name: string): Promise<T | null> { try { return (await import(name)) as T; } catch { return null; } }

const serialDeps = {
  probeTimeoutMs: 900, settleMs: 300,
  open: async (path: string, baud: number): Promise<SerialPortLike> => {
    const lib = await optional<{ SerialPort: new (o: object) => any }>('serialport');
    if (!lib) throw new Error('Serial support is not installed in this copy of the app.');
    const port = new lib.SerialPort({ path, baudRate: baud, autoOpen: false });
    await new Promise<void>((res, rej) => port.open((e: Error | null) => (e ? rej(e) : res())));
    return port as SerialPortLike;
  },
};

const usbDeps = {
  chunk: 4096,
  find: async (vendor: number, product: number): Promise<UsbDevice | null> => {
    const lib = await optional<{ findByIds(v: number, p: number): any }>('usb');
    if (!lib) throw new PrintError('UNSUPPORTED', 'Direct USB is not installed in this copy of the app. Choose "Installed on Windows" instead.', false);
    const dev = lib.findByIds(vendor, product);
    if (!dev) return null;
    let iface: any = null;
    return {
      vendorId: vendor, productId: product,
      open: async () => { dev.open(); },
      claimPrinter: async () => {
        iface = dev.interfaces?.find((i: any) => i.descriptor.bInterfaceClass === 7) ?? dev.interfaces?.[0];
        if (!iface) throw new Error('LIBUSB_ERROR_NOT_FOUND');
        iface.claim();
        const out = iface.endpoints.find((e: any) => e.direction === 'out');
        if (!out) throw new Error('LIBUSB_ERROR_NOT_FOUND');
        return { write: (b: Buffer) => new Promise<void>((res, rej) => out.transfer(b, (e: Error | null) => (e ? rej(e) : res()))) };
      },
      close: async () => { try { await new Promise<void>((res) => (iface ? iface.release(true, () => res()) : res())); } finally { try { dev.close(); } catch { /* already closed */ } } },
    };
  },
};

/** PDF through the Windows driver (SumatraPDF inside `pdf-to-printer`), and a picture through a hidden window that prints silently. */
const documents: DocumentPrinter = {
  installed: async () => (await windowsPrinters()).map((p) => ({ name: p.name, port: p.port, isDefault: p.isDefault, virtual: !!p.virtual })),
  async printPdf(file, o) {
    const lib = await optional<{ print(path: string, o: object): Promise<void> }>('pdf-to-printer');
    if (!lib) throw new PrintError('UNSUPPORTED', 'PDF printing is not installed in this copy of the app.', false);
    const f = await tempFile(file); const pdf = `${f.path}.pdf`;
    try { await writeFile(pdf, file, { mode: 0o600 }); await lib.print(pdf, { printer: o.printer, copies: o.copies, ...(/^a[45]$/i.test(o.paper) && { paperSize: o.paper.toUpperCase() }) }); }
    catch (e) { throw new PrintError('DRIVER', `Windows could not print the document (${String((e as Error)?.message ?? e).slice(0, 100)}).`); }
    finally { await f.remove().catch(() => undefined); await unlink(pdf).catch(() => undefined); }
  },
  async printPicture(file, o) {
    const size = pngSize(file);
    if (!size) throw new PrintError('BAD_DATA', 'The slip picture is not a valid PNG.', false);
    const widthMm = /^(\d{2,3})\s?mm$/i.exec(o.paper)?.[1];
    const pageSize = widthMm ? { width: Number(widthMm) * 1000, height: Math.max(20_000, Math.round(Number(widthMm) * 1000 * (size.h / size.w))) } : (/^a5$/i.test(o.paper) ? 'A5' : 'A4');
    const ses = session.fromPartition('funova-print');                                     // a plain room of its own: only the picture itself can load
    ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !d.url.startsWith('data:') }));
    ses.setPermissionRequestHandler((_w, _p, cb) => cb(false));
    const w = new BrowserWindow({ show: false, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false } });
    try {
      const html = `<!doctype html><meta charset=utf-8><style>@page{margin:0}html,body{margin:0;background:#fff}img{display:block;width:100%}</style><img src="data:image/png;base64,${file.toString('base64')}">`;
      await w.loadURL(`data:text/html;base64,${Buffer.from(html).toString('base64')}`);
      await new Promise<void>((res, rej) => w.webContents.print({ silent: true, deviceName: o.printer, copies: o.copies, margins: { marginType: 'none' }, pageSize, printBackground: true },
        (ok, why) => (ok ? res() : rej(new PrintError(/cancel/i.test(why) ? 'ERROR' : 'DRIVER', `Windows could not print the slip (${why || 'unknown reason'}).`)))));
    } finally { w.destroy(); }
  },
};
export const pngSize = (b: Buffer) => (b.length > 24 && b.readUInt32BE(0) === 0x89504e47 ? { w: b.readUInt32BE(16), h: b.readUInt32BE(20) } : null);

export function createTransport() {
  const bt = new WindowsBluetooth(comPortRows);
  return new TransportRouter({
    lan: new LanTransport(realLanDeps),
    spooler: new SpoolerTransport(spoolerDeps),
    document: new DocumentTransport(documents),
    serial: new SerialTransport(serialDeps, bt),
    usb: new UsbTransport(usbDeps),
    ble: null,                      // Bluetooth LE printers are not supported in this version (see README); Bluetooth Classic works through its COM port
  });
}

/* ------------------------------------------------ discovery: what this computer can print to ------------------------------------------------ */
export async function discoverPrinters(): Promise<Discovered[]> {
  const win = await windowsPrinters(0).catch((): WinPrinter[] => []);
  const rows = await comPortRows().catch((): PortRow[] => []);
  const ports: PortInfo[] = rows.flatMap((r) => { const m = /\((COM\d+)\)/i.exec(r.name); return m ? [{ path: m[1]!.toUpperCase(), friendly: r.name }] : []; });
  const found = buildDiscovered(win, ports);
  const usb = await optional<{ getDeviceList(): any[] }>('usb');
  try {
    for (const d of usb?.getDeviceList() ?? []) {
      const cls = d.deviceDescriptor?.bDeviceClass;
      if (cls === 7 || d.configDescriptor?.interfaces?.some((i: any[]) => i.some((x) => x.bInterfaceClass === 7)))
        found.push({ name: `USB printer ${usbAddress(d.deviceDescriptor.idVendor, d.deviceDescriptor.idProduct)}`, connection: 'usb', address: usbAddress(d.deviceDescriptor.idVendor, d.deviceDescriptor.idProduct), vendor_id: d.deviceDescriptor.idVendor.toString(16), product_id: d.deviceDescriptor.idProduct.toString(16) });
    }
  } catch { /* USB list is a bonus; the Windows list above is the main one */ }
  return found;
}

/* ------------------------------------------------ the little queue of results that could not be sent ------------------------------------------------ */
const OUTBOX = 'print-outbox-v1';
const outboxDoc = z.array(z.object({ client_id: z.string(), printer_id: z.string(), kind: z.string(), title: z.string(), status: z.enum(['printed', 'failed']), printed_at: z.string(), error: z.string().optional() }));
export const vaultOutbox = (vault: SecretVault) => ({
  async load(): Promise<LocalJob[]> { try { const t = await vault.read(OUTBOX); return t ? outboxDoc.parse(JSON.parse(t)) : []; } catch { return []; } },
  async save(j: LocalJob[]) { if (j.length) await vault.write(OUTBOX, JSON.stringify(j)); else await vault.remove(OUTBOX); },
});
