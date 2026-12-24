#!/usr/bin/env node
/**
 * Does the website call the backend the way the backend documents it?
 *
 *   FUNOVA_BACKEND_DIR="D:/RESTURANT POS/funova-backend" npm run api:coverage
 *
 * It reads docs/openapi/identity.json and docs/openapi/core.json of the backend repo and every
 * apiRequest(...) / coreRequest(...) call in app/.
 *   1. WRONG CALLS: a call whose method + path does not exist in the backend. Exit code 1 if any.
 *   2. COVERAGE:    per area, how many backend paths the website reaches at all (information only).
 * Calls that build their path in a way this script cannot read are skipped (it says how many).
 * No dependencies. It never reads .env files and never talks to a server.
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const backend = process.env.FUNOVA_BACKEND_DIR;
if (!backend || !existsSync(join(backend, 'docs/openapi/core.json'))) {
  console.error('Set FUNOVA_BACKEND_DIR to the funova-backend folder (it must contain docs/openapi/core.json).');
  process.exit(2);
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const specs = {};
for (const svc of ['identity', 'core']) {
  const doc = JSON.parse(readFileSync(join(backend, `docs/openapi/${svc === 'core' ? 'core' : 'identity'}.json`), 'utf8'));
  specs[svc] = [];
  for (const [path, ops] of Object.entries(doc.paths)) {
    for (const m of METHODS) {
      if (!ops[m]) continue;
      const rx = new RegExp('^' + path.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[^}]+\}/g, '[^/]+') + '$');
      specs[svc].push({ method: m.toUpperCase(), path, rx, tag: (ops[m].tags || ['-'])[0], hit: false });
    }
  }
}

function* files(dir) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(ts|tsx)$/.test(name)) yield p;
  }
}

// orderRequest / paidRequest / post are thin helpers around coreRequest (post always sends a POST).
const CALL = /\b(coreRequest|orderRequest|paidRequest|post|apiRequest|apiDownload)\s*(?:<[^()]*?>)?\(\s*(`[^`]*`|"[^"]*"|'[^']*')\s*(?:,\s*\{([\s\S]*?)\}\s*\)|\))/g;
const wrong = [];
let seen = 0;
let skipped = 0;
for (const file of files(join(root, 'app'))) {
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(CALL)) {
    const svc = ['coreRequest', 'orderRequest', 'paidRequest', 'post'].includes(m[1]) ? 'core' : 'identity';
    let path = m[2].slice(1, -1);
    if (!path.startsWith('/')) { skipped++; continue; }
    path = path.replace(/\$\{[^}]*\}/g, 'x').split('?')[0];
    const method = m[1] === 'post' ? 'POST' : m[1] === 'apiDownload' ? 'GET' : (/method:\s*["'](\w+)["']/.exec(m[3] || '')?.[1] || 'GET').toUpperCase();
    seen++;
    const found = specs[svc].filter((o) => o.method === method && o.rx.test(path));
    if (found.length) found.forEach((o) => (o.hit = true));
    else wrong.push(`${svc.padEnd(8)} ${method.padEnd(6)} ${path}   (${file.slice(root.length + 1)})`);
  }
}

const area = {};
for (const svc of Object.keys(specs)) {
  for (const o of specs[svc]) {
    const k = `${svc.padEnd(9)}${o.tag}`;
    (area[k] ||= [0, 0]);
    area[k][1]++;
    if (o.hit) area[k][0]++;
  }
}
console.log(`Checked ${seen} calls in app/ (${skipped} skipped: path not readable).\n`);
console.log('COVERAGE (backend operations the website calls at least once)');
for (const [k, [a, b]] of Object.entries(area).sort()) console.log(`  ${k.padEnd(40)} ${String(a).padStart(3)} / ${String(b).padEnd(3)} ${a === 0 ? '  <- not used yet' : ''}`);
console.log('');
if (wrong.length) {
  console.log(`WRONG CALLS (${wrong.length}): the backend has no such method + path`);
  wrong.forEach((w) => console.log('  ' + w));
  process.exit(1);
}
console.log('WRONG CALLS: none');
