import { app, BrowserWindow, powerMonitor, safeStorage } from 'electron';
import { hostname, release } from 'node:os';
import { join } from 'node:path';
import { DeviceAgent } from '../core/agent.ts';
import { assertSafeBaseUrl, HttpDeviceApi } from '../core/api.ts';
import { IdentityStore } from '../core/identity.ts';
import type { PlatformAdapter } from '../core/ports.ts';
import { NodeFiles } from '../core/offline/files.ts';
import { OfflineHost } from '../core/offline/host.ts';
import { SyncError } from '../core/sync/service.ts';
import type { CommandType } from '../vendor/sync-client/index.ts';
import { HttpPrintApi } from '../core/printing/api.ts';
import { PrintHub } from '../core/printing/hub.ts';
import { registerIpc } from './ipc.ts';
import { createTransport, discoverPrinters, vaultOutbox } from './printing.ts';
import { registerScheme, serveApp } from './protocol.ts';
import { APP_URL, hardenWindow, lockDownContents, lockDownSession, secureWebPreferences } from './security.ts';
import { createFileVault } from './vault.ts';

/**
 * Where the program starts. Order matters: lock everything down BEFORE any window exists, then start the agent, then show the screen.
 */
registerScheme();
app.enableSandbox();
if (!app.requestSingleInstanceLock()) app.quit();     // one counter app per computer

const DEV = !app.isPackaged;
const API = process.env.FUNOVA_API_URL || (DEV ? 'http://localhost:4000/api/identity' : 'https://api.funova.in/api/identity');
// The print server (core-api). By default it sits next to the identity service: .../api/identity -> .../api/core
const CORE = process.env.FUNOVA_CORE_URL || API.replace(/\/api\/identity\/?$/, '/api/core');
const insecureDevVault = DEV && process.env.FUNOVA_DEV_INSECURE_VAULT === '1';     // Linux test boxes without a keyring; never in a shipped app

let win: BrowserWindow | null = null;
let agent: DeviceAgent | null = null;
let hub: PrintHub | null = null;
let hubKey = '';
let offline: OfflineHost | null = null;

const platform: PlatformAdapter = {
  vault: createFileVault(join(app.getPath('userData'), 'vault'), safeStorage, insecureDevVault),
  host: () => ({ platform: process.platform === 'win32' ? 'windows' : process.platform, osVersion: release(), appVersion: app.getVersion(), hostname: hostname() }),
  async wipeLocalData() {
    // E-3 erases the offline database here. Today the only local business data is the window's own cache.
    await platform.vault.remove('print-outbox-v1').catch(() => undefined);
    await (await import('electron')).session.defaultSession.clearStorageData();
    await (await import('electron')).session.defaultSession.clearCache();
  },
};

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 900, minHeight: 600, show: false, backgroundColor: '#0f2a22', title: 'Funova',
    autoHideMenuBar: true, fullscreenable: true, fullscreen: process.env.FUNOVA_FULLSCREEN === '1',
    webPreferences: secureWebPreferences(join(__dirname, 'preload.cjs')),
  });
  hardenWindow(win);
  win.once('ready-to-show', () => win?.show());
  win.on('closed', () => { win = null; });
  void win.loadURL(APP_URL);
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());

void app.whenReady().then(async () => {
  lockDownContents();
  lockDownSession();
  serveApp(join(__dirname, 'renderer'));
  const base = assertSafeBaseUrl(API, DEV);
  const deviceApi = new HttpDeviceApi({ baseUrl: base, userAgent: `FunovaCounter/${app.getVersion()}` });
  // Offline work: sealed files in this computer's own data folder, the key inside the operating system's vault.
  offline = new OfflineHost({ files: new NodeFiles(join(app.getPath('userData'), 'offline')), vault: platform.vault, api: deviceApi, coreBaseUrl: CORE, host: platform.host });
  agent = new DeviceAgent({ api: deviceApi, platform, identity: new IdentityStore(platform.vault), offline });
  offline.bindSession(agent);
  const a = agent;
  offline.subscribe((v) => a.setSync(v));
  registerIpc(agent, () => (win ? [win.webContents] : []), {
    test: async (id, kind) => hub?.localTest(id, kind) ?? { ok: false, message: 'Printing is not ready yet.' },
    rescan: async () => { hub?.poke(); const found = await discoverPrinters().catch(() => []); await hubApi?.discovered(found).catch(() => undefined); },
  }, {
    now: () => offline?.syncNow(),
    record: async (type, payload, orderId) => {
      try { const r = await offline!.record(type as CommandType, payload, { orderId }); return { ok: true as const, ...r }; }
      catch (e) { return { ok: false as const, message: e instanceof SyncError ? e.message : 'Something went wrong. Nothing was saved.' }; }
    },
    billNumber: async () => {
      try { return { ok: true as const, number: await offline!.billNumber() }; }
      catch (e) { return { ok: false as const, message: e instanceof SyncError ? e.message : 'Something went wrong. No bill number was used.' }; }
    },
  });
  wirePrinting(agent, base);
  createWindow();
  // The computer waking up from sleep: reconnect at once instead of waiting for the next beat.
  powerMonitor.on('resume', () => { void agent?.heartbeat(); });
  powerMonitor.on('lock-screen', () => { void agent?.lock(); });      // Windows lock screen (Win+L) also locks the till
  await agent.init();
});
// Closing the app: tell the back office first (so it shows "offline" at once), but never wait more than a moment.
let quitting = false;
app.on('before-quit', (e) => {
  if (quitting) return;
  quitting = true;
  e.preventDefault();
  void (async () => {
    try { await agent?.bye(1200); } catch { /* the server learns about it after a minute anyway */ }
    await offline?.dispose();
    agent?.dispose();
    app.quit();
  })();
});

/**
 * The print hub runs whenever this counter is paired and connected, and prints for the whole outlet. It uses the session of whoever is
 * signed in (a screen lock keeps it, "Switch user" ends it: then printing waits for the next person).
 */
let hubApi: HttpPrintApi | null = null;
function wirePrinting(a: DeviceAgent, _identityBase: string) {
  const ready = (s: ReturnType<DeviceAgent['getState']>) => !!s.device && ['welcome', 'sign_in', 'locked', 'signed_in', 'choose_pin'].includes(s.phase) && !!a.outletId();
  const sync = async () => {
    const s = a.getState();
    const deviceId = a.deviceId();
    const key = ready(s) && deviceId ? `${deviceId}:${a.outletId()}` : '';
    if (key === hubKey) return;
    hubKey = key;
    await hub?.stop(); hub = null; hubApi = null; a.setPrinting(null);
    if (!key || !deviceId) return;
    hubApi = new HttpPrintApi({ coreBaseUrl: CORE, outletId: a.outletId()!, token: () => a.printToken(), userAgent: `FunovaCounter/${app.getVersion()}` });
    hub = new PrintHub({ api: hubApi, transport: createTransport(), deviceId, appVersion: app.getVersion(), outbox: vaultOutbox(platform.vault) });
    hub.subscribe((v) => a.setPrinting(v));
    hub.start();
    void discoverPrinters().then((f) => hubApi?.discovered(f)).catch(() => undefined);   // best effort; needs a signed-in person
  };
  a.subscribe(() => { void sync(); });
  void sync();
}
