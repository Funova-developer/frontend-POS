import { protocol } from 'electron';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { APP_ORIGIN, CSP } from './security.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
};

/** Must be called before `app.whenReady()`. */
export function registerScheme() {
  protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: false, corsEnabled: false } }]);
}

/** Serves the packaged window files, and nothing outside that folder (no `..`, no absolute paths, no other drive). */
export function serveApp(root: string) {
  const base = normalize(root) + sep;
  protocol.handle('app', async (request) => {
    try {
      const url = new URL(request.url);
      if (`${url.protocol}//${url.hostname}` !== APP_ORIGIN) return new Response('Not found', { status: 404 });
      const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
      if (rel.includes('\0') || rel.includes('..')) return new Response('Not found', { status: 404 });
      const file = normalize(join(root, rel));
      if (!file.startsWith(base)) return new Response('Not found', { status: 404 });
      const type = TYPES[extname(file).toLowerCase()];
      if (!type) return new Response('Not found', { status: 404 });
      const body = await readFile(file);
      return new Response(body, { headers: { 'Content-Type': type, 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}
