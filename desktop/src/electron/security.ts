import { app, session, type BrowserWindow, type WebContents } from 'electron';

/** Our only page lives at this address. Nothing else is ever loaded, opened or allowed to talk to the computer. */
export const APP_ORIGIN = 'app://funova';
export const APP_URL = `${APP_ORIGIN}/index.html`;

/**
 * Content Security Policy for the one page. The window itself never talks to the internet (the main process does, and the
 * window only sees a safe description of the app), so `connect-src` is 'none'. No inline script, no eval, no remote anything.
 */
export const CSP = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "font-src 'self'",
  "connect-src 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-src 'none'", "frame-ancestors 'none'",
  "media-src 'none'", "worker-src 'none'", "manifest-src 'none'",
].join('; ');

export const isOurPage = (url: string | undefined | null): boolean => {
  if (!url) return false;
  try { const u = new URL(url); return u.protocol === 'app:' && u.hostname === 'funova'; } catch { return false; }
};

/** Settings every window of this app gets. */
export const secureWebPreferences = (preload: string) => ({
  preload,
  contextIsolation: true,          // the page cannot touch the preload's world
  sandbox: true,                   // the page runs in Chromium's sandbox, no Node.js
  nodeIntegration: false,
  nodeIntegrationInWorker: false,
  nodeIntegrationInSubFrames: false,
  webSecurity: true,
  allowRunningInsecureContent: false,
  experimentalFeatures: false,
  enableBlinkFeatures: '',
  webviewTag: false,
  spellcheck: false,
  devTools: !app.isPackaged,
  safeDialogs: true,
}) as const;

/** Applied once, before any window exists. */
export function lockDownSession() {
  const ses = session.defaultSession;
  // No permission of any kind (camera, microphone, location, notifications, serial, Bluetooth ...). E-2 adds printers here, for our page only.
  ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  ses.setPermissionCheckHandler(() => false);
  ses.setDevicePermissionHandler(() => false);
  // Nothing but our own page may be requested, whatever the page tries.
  ses.webRequest.onBeforeRequest((details, cb) => {
    const ok = details.url.startsWith(`${APP_ORIGIN}/`) || details.url.startsWith('devtools://') && !app.isPackaged;
    cb({ cancel: !ok });
  });
  ses.webRequest.onHeadersReceived((details, cb) => {
    cb({ responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [CSP] } });
  });
}

/** Applied to every window and frame the app ever creates. */
export function lockDownContents() {
  app.on('web-contents-created', (_e, wc: WebContents) => {
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));                       // no pop-ups, no new windows
    wc.on('will-navigate', (e, url) => { if (!isOurPage(url)) e.preventDefault(); });
    wc.on('will-redirect', (e, url) => { if (!isOurPage(url)) e.preventDefault(); });
    wc.on('will-attach-webview', (e) => e.preventDefault());                   // no <webview>
    wc.on('will-frame-navigate', (e) => { if (!isOurPage(e.url)) e.preventDefault(); });
  });
  app.on('certificate-error', (e, _wc, _url, _err, _cert, cb) => { e.preventDefault(); cb(false); });   // a bad certificate is never "accepted anyway"
  app.on('select-client-certificate', (e) => e.preventDefault());
  app.on('login', (e) => e.preventDefault());
}

/** In the shipped app there are no developer shortcuts (F12, Ctrl+Shift+I, reload) and no menu. */
export function hardenWindow(win: BrowserWindow) {
  if (!app.isPackaged) return;
  win.removeMenu();
  win.webContents.on('before-input-event', (e, input) => {
    const k = input.key.toLowerCase();
    const devtools = k === 'f12' || ((input.control || input.meta) && input.shift && ['i', 'j', 'c'].includes(k));
    const reload = k === 'f5' || ((input.control || input.meta) && k === 'r');
    if (devtools || reload) e.preventDefault();
  });
  win.webContents.on('devtools-opened', () => win.webContents.closeDevTools());
}
