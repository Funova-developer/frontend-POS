import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/renderer', { recursive: true });
const common = { bundle: true, minify: false, sourcemap: false, logLevel: 'warning', legalComments: 'none' };
// Main process and preload: Node (CommonJS, Electron is provided at run time).
await build({ ...common, entryPoints: ['src/electron/main.ts'], outfile: 'dist/main.cjs', platform: 'node', format: 'cjs', target: 'node22', external: ['electron', 'serialport', 'usb', 'pdf-to-printer'] });
await build({ ...common, entryPoints: ['src/electron/preload.ts'], outfile: 'dist/preload.cjs', platform: 'node', format: 'cjs', target: 'node22', external: ['electron'] });
// The window: plain browser code, no Node.
await build({ ...common, entryPoints: ['src/renderer/app.ts'], outfile: 'dist/renderer/app.js', platform: 'browser', format: 'iife', target: 'chrome130' });
cpSync('src/renderer/index.html', 'dist/renderer/index.html');
cpSync('src/renderer/app.css', 'dist/renderer/app.css');
console.log('built');
