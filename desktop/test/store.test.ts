import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MemoryFiles } from '../src/core/offline/files.ts';
import { SealedStore } from '../src/core/offline/store.ts';

const KEY = Buffer.alloc(32, 7);
const make = (files = new MemoryFiles(), key = KEY, now = () => 1_700_000_000_000) => ({ files, store: new SealedStore(files, async () => key, now) });

test('store: write then read gives the same text, and the file is not readable text', async () => {
  const { files, store } = make();
  await store.write('engine', '{"secret":"order 17 for Rahul"}');
  assert.equal(await store.read('engine'), '{"secret":"order 17 for Rahul"}');
  for (const f of files.files.values()) assert.ok(!Buffer.from(f).toString('latin1').includes('Rahul'), 'sealed on disk');
});

test('store: a new store object (a restart) reads what the old one wrote', async () => {
  const { files, store } = make();
  await store.write('a', 'one'); await store.write('a', 'two');
  assert.equal(await make(files).store.read('a'), 'two');
});

test('store: the wrong key cannot read, and nothing is returned as data', async () => {
  const { files, store } = make();
  await store.write('a', 'hello');
  const other = make(files, Buffer.alloc(32, 9)).store;
  assert.equal(await other.read('a'), null);
  assert.ok(other.getProblems().some((p) => p.kind === 'unreadable'));
});

test('store: a damaged main file falls back to the previous copy and says so', async () => {
  const { files, store } = make();
  await store.write('a', 'old'); await store.write('a', 'new');
  files.damage('a.fvs', 30);
  const fresh = make(files).store;
  assert.equal(await fresh.read('a'), 'old');
  assert.ok(fresh.getProblems().some((p) => p.kind === 'recovered_previous'));
});

test('store: a power cut while writing leaves the last good copy', async () => {
  const { files, store } = make();
  await store.write('a', 'good');
  files.crashNextWrite = true;
  await assert.rejects(store.write('a', 'half written'));
  assert.equal(await make(files).store.read('a'), 'good');
});

test('store: a full disk makes write throw (so nothing is reported as saved) and the old data stays', async () => {
  const { files, store } = make();
  await store.write('a', 'good');
  files.failNextWrite = new Error('ENOSPC');
  await assert.rejects(store.write('a', 'more'), /ENOSPC/);
  assert.equal(await store.read('a'), 'good');
  await store.write('a', 'again');                                  // the next write works: the failure did not poison the store
  assert.equal(await store.read('a'), 'again');
});

test('store: when every live copy is damaged the newest daily backup is used', async () => {
  const { files, store } = make();
  await store.write('a', 'v1');
  await store.backup(['a']);
  await store.write('a', 'v2');
  for (const k of [...files.files.keys()]) if (!k.startsWith('backups/')) files.damage(k, 25);
  const fresh = make(files).store;
  assert.equal(await fresh.read('a'), 'v1');
  assert.ok(fresh.getProblems().some((p) => p.kind === 'recovered_backup'));
});

test('store: writes to one name keep their order even when started together', async () => {
  const { store } = make();
  await Promise.all(Array.from({ length: 20 }, (_, i) => store.write('a', String(i))));
  assert.equal(await store.read('a'), '19');
});

test('store: backups are dated, one per day per name, and only the newest 7 stay', async () => {
  const files = new MemoryFiles();
  let t = Date.UTC(2026, 0, 1, 10);
  const store = new SealedStore(files, async () => KEY, () => t);
  await store.write('a', 'x');
  for (let d = 0; d < 10; d++) { await store.backup(['a'], 7); t += 86_400_000; }
  assert.equal(await store.backupCount('a'), 7);
});

test('store: wipeAll erases everything', async () => {
  const { files, store } = make();
  await store.write('a', 'x'); await store.backup(['a']);
  await store.wipeAll();
  assert.equal(files.files.size, 0);
  assert.equal(await store.read('a'), null);
});
