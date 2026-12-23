// A static guard: fails if someone weakens the window or the page rules. Cheap, runs in CI and before every build.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const read = (p) => readFileSync(p, 'utf8');
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const problems = [];
const need = (cond, msg) => { if (!cond) problems.push(msg); };

const sec = read('src/electron/security.ts');
for (const [re, msg] of [
  [/contextIsolation:\s*true/, 'contextIsolation must be true'],
  [/nodeIntegration:\s*false/, 'nodeIntegration must be false'],
  [/sandbox:\s*true/, 'sandbox must be true'],
  [/webSecurity:\s*true/, 'webSecurity must be true'],
  [/allowRunningInsecureContent:\s*false/, 'allowRunningInsecureContent must be false'],
  [/webviewTag:\s*false/, 'webviewTag must be false'],
  [/default-src 'none'/, "CSP must start from default-src 'none'"],
  [/connect-src 'none'/, "CSP must keep connect-src 'none' (the window has no network)"],
  [/setWindowOpenHandler/, 'window.open must be handled (denied)'],
  [/will-navigate/, 'navigation must be blocked'],
  [/setPermissionRequestHandler/, 'permission requests must be handled (denied)'],
  [/certificate-error/, 'certificate errors must be handled (rejected)'],
]) need(re.test(sec), msg);
need(!/unsafe-eval|unsafe-inline/.test(sec), "CSP must not allow 'unsafe-eval' or 'unsafe-inline'");

for (const f of walk('src').filter((x) => /\.(ts|html)$/.test(x))) {
  const t = read(f);
  if (f.startsWith('src/renderer')) {
    need(!/\binnerHTML\b|\bouterHTML\b|insertAdjacentHTML|document\.write|\beval\(|new Function\(/.test(t), `${f}: no HTML injection / eval in the window`);
    need(!/require\(|from 'electron'|from "electron"/.test(t), `${f}: the window must not import electron or Node`);
    need(!/fetch\(|XMLHttpRequest|WebSocket/.test(t), `${f}: the window must not use the network`);
  }
  need(!/enableRemoteModule|nodeIntegrationInWorker:\s*true|nodeIntegrationInSubFrames:\s*true/.test(t), `${f}: unsafe Electron option`);
  need(!/shell\.openExternal\(/.test(t) || f.endsWith('main.ts'), `${f}: openExternal only from main.ts`);
}
const html = read('src/renderer/index.html');
need(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html), 'index.html must not contain inline scripts');
need(!/\bon\w+=/.test(html), 'index.html must not contain inline event handlers');
const pre = read('src/electron/preload.ts');
need(!/exposeInMainWorld\([^)]*ipcRenderer/.test(pre) && /Object\.freeze/.test(pre), 'preload must expose a frozen, narrow bridge (never ipcRenderer)');

if (problems.length) { console.error('Security check FAILED:\n - ' + problems.join('\n - ')); process.exit(1); }
console.log(`Security check passed (${walk('src').length} files looked at).`);
