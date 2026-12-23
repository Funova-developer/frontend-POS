#!/usr/bin/env node
/**
 * One command for development: the website (Next.js) and the Windows counter app (Electron) together.
 *
 *   npm run dev:all              website + counter app
 *   npm run dev:all -- --no-app  website only        (same as `npm run dev`)
 *   npm run dev:all -- --no-web  counter app only
 *
 * - Output of each is prefixed ([web] / [app]) and coloured.
 * - Ctrl+C stops both (and everything they started).
 * - If you close the counter window, the website keeps running. Type  r  and Enter here to open the counter app again.
 * - It never reads your .env files. It passes on the shell's FUNOVA_API_URL / FUNOVA_CORE_URL, or (if those are not set) the website's
 *   NEXT_PUBLIC_API_BASE_URL / NEXT_PUBLIC_CORE_API_BASE_URL from the shell. Otherwise the counter app uses its own default
 *   (http://localhost:4000/api/identity), which is also the website's default.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const desktop = join(root, 'desktop');
const win = process.platform === 'win32';
const args = new Set(process.argv.slice(2));
const noApp = args.has('--no-app'), noWeb = args.has('--no-web');
if (noApp && noWeb) { console.error('Nothing to start: --no-app and --no-web together.'); process.exit(1); }
const wantWeb = !noWeb, wantApp = !noApp;

const color = (n) => (s) => (process.stdout.isTTY ? `\x1b[${n}m${s}\x1b[0m` : s);
const tag = { web: color(36)('[web]'), app: color(35)('[app]'), dev: color(33)('[dev]') };
const say = (t, s) => console.log(`${tag[t]} ${s}`);

// The test hooks let the process handling be tested without a browser or a display.
const commands = {
  web: process.env.FUNOVA_DEVALL_WEB_CMD || 'npx next dev',
  app: process.env.FUNOVA_DEVALL_APP_CMD || 'npm run start',
};

const children = new Map();
let stopping = false;

function pipe(name, stream) {
  let rest = '';
  stream.on('data', (d) => {
    const parts = (rest + d.toString()).split(/\r?\n/);
    rest = parts.pop() ?? '';
    for (const line of parts) if (line.trim()) say(name, line);
  });
  stream.on('end', () => { if (rest.trim()) say(name, rest); });
}

function start(name, cwd, extraEnv = {}) {
  const child = spawn(commands[name], { cwd, shell: true, detached: !win, env: { ...process.env, FORCE_COLOR: '1', ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
  children.set(name, child);
  pipe(name, child.stdout); pipe(name, child.stderr);
  child.on('error', (e) => say('dev', `could not start ${name}: ${e.message}`));
  child.on('exit', (code, signal) => {
    children.delete(name);
    if (stopping) return;
    if (name === 'app') say('dev', `the counter app closed (${signal ?? `code ${code}`}). The website is still running. Type  r  + Enter to open the counter app again, or Ctrl+C to stop everything.`);
    else { say('dev', `the website stopped (${signal ?? `code ${code}`}). Stopping the counter app too.`); void stopAll(code ?? 1); }
  });
}

function kill(child) {
  if (!child || child.exitCode !== null || !child.pid) return;
  try {
    if (win) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(-child.pid, 'SIGTERM');                 // the whole group: npm -> node -> electron
  } catch { /* already gone */ }
}

async function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const c of children.values()) kill(c);
  const until = Date.now() + 4000;
  while (children.size && Date.now() < until) await new Promise((r) => setTimeout(r, 100));
  for (const c of children.values()) { try { if (!win) process.kill(-c.pid, 'SIGKILL'); } catch { /* gone */ } }
  process.exit(code);
}
process.on('SIGINT', () => { say('dev', 'stopping...'); void stopAll(0); });
process.on('SIGTERM', () => void stopAll(0));

function appEnv() {
  const e = {};
  const pick = (to, ...from) => { if (process.env[to]) return; for (const f of from) if (process.env[f]) { e[to] = process.env[f]; return; } };
  pick('FUNOVA_API_URL', 'NEXT_PUBLIC_API_BASE_URL');
  pick('FUNOVA_CORE_URL', 'NEXT_PUBLIC_CORE_API_BASE_URL');
  return e;
}

if (wantApp && !process.env.FUNOVA_DEVALL_APP_CMD && !existsSync(join(desktop, 'node_modules'))) {
  say('dev', 'first run: installing the counter app packages (npm install in desktop)...');
  const r = spawnSync('npm install', { cwd: desktop, shell: true, stdio: 'inherit' });
  if (r.status !== 0) { say('dev', 'npm install failed in desktop. Fix that first.'); process.exit(1); }
}

if (wantWeb) { say('dev', 'starting the website...'); start('web', root); }
if (wantApp) { say('dev', 'building and starting the counter app...'); start('app', desktop, appEnv()); }

if (process.stdin.isTTY && wantApp) {
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => {
    if (d.trim().toLowerCase() !== 'r') return;
    if (children.has('app')) { say('dev', 'the counter app is still running.'); return; }
    say('dev', 'starting the counter app again...'); start('app', desktop, appEnv());
  });
}
