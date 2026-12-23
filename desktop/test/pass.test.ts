import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePass, offlineKit } from './offline-helpers.ts';

const DEV = { deviceId: 'd1', outletId: 'o1' };
async function ready(o: Parameters<typeof makePass>[0] = { deviceId: 'd1' }) {
  const k = offlineKit();
  await k.clock.load(); await k.pass.load();
  await k.pass.accept(makePass(o), DEV);
  return k;
}

test('pass: the right PIN signs in, and the answer carries what the person may do', async () => {
  const { pass } = await ready();
  const r = await pass.verify('u1', '123459');
  assert.equal(r.ok, true);
  if (r.ok) { assert.equal(r.user.name, 'Ravi'); assert.deepEqual(r.perms, ['order.take']); }
});

test('pass: wrong PIN, unknown person, and missing name are refused with plain words', async () => {
  const { pass } = await ready();
  const w = await pass.verify('u1', '000000');
  assert.ok(!w.ok && w.code === 'WRONG_PIN' && w.triesLeft === 4);
  const u = await pass.verify('nobody', '123459');
  assert.ok(!u.ok && u.code === 'UNKNOWN_USER');
  const m = await pass.verify(undefined, '123459');
  assert.ok(!m.ok && m.code === 'UNKNOWN_USER' && /name/i.test(m.message));
});

test('pass: 5 wrong PINs lock that person, even with the right PIN, and the lock survives a restart', async () => {
  const k = await ready();
  for (let i = 0; i < 5; i++) await k.pass.verify('u1', '000000');
  const locked = await k.pass.verify('u1', '123459');
  assert.ok(!locked.ok && locked.code === 'LOCKED');
  const other = await k.pass.verify('u2', '654321');
  assert.equal(other.ok, true, 'a lock is per person');
  const again = offlineKit({ now: k.time, files: k.files });
  await again.clock.load(); await again.pass.load();
  const r = await again.pass.verify('u1', '123459');
  assert.ok(!r.ok && r.code === 'LOCKED', 'restart does not clear the lock');
  k.time.t += 6 * 60_000;
  const after = await again.pass.verify('u1', '123459');
  assert.equal(after.ok, true);
});

test('pass: a person who still must choose a PIN cannot sign in offline', async () => {
  const { pass } = await ready({ deviceId: 'd1', people: [{ id: 'u9', name: 'New', pin: '111111', must: true }] });
  const r = await pass.verify('u9', '111111');
  assert.ok(!r.ok && r.code === 'MUST_CHANGE');
});

test('pass: it ends on time, and turning the clock back does not stretch it', async () => {
  const k = await ready({ deviceId: 'd1', hours: 2 });
  assert.equal((await k.pass.verify('u1', '123459')).ok, true);
  k.time.t += 3 * 3600_000;
  const late = await k.pass.verify('u1', '123459');
  assert.ok(!late.ok && late.code === 'EXPIRED');
  assert.equal(k.pass.canWork(), false);
  assert.deepEqual(k.pass.roster(), []);
  k.time.t -= 2.5 * 3600_000;                                           // the cashier turns the clock back to "before it ended"
  const cheat = await k.pass.verify('u1', '123459');
  assert.ok(!cheat.ok && (cheat.code === 'CLOCK' || cheat.code === 'EXPIRED'));
});

test('pass: a pass for another counter or outlet is refused', async () => {
  const k = offlineKit(); await k.pass.load();
  await assert.rejects(k.pass.accept(makePass({ deviceId: 'other' }), DEV), /another counter/);
  await assert.rejects(k.pass.accept(makePass({ deviceId: 'd1', outletId: 'o2' }), DEV), /another outlet/);
  await assert.rejects(k.pass.accept('not-a-pass', DEV));
  assert.equal(k.pass.state().present, false);
});

test('pass: it is remembered across a restart, and "not allowed" removes it', async () => {
  const k = await ready();
  const again = offlineKit({ now: k.time, files: k.files });
  await again.pass.load();
  assert.equal(again.pass.canWork(), true);
  assert.equal(again.pass.roster().length, 2);
  await again.pass.markNotAllowed();
  const r = await again.pass.verify('u1', '123459');
  assert.ok(!r.ok && r.code === 'NOT_ALLOWED');
  assert.equal(again.pass.needsRefresh(), false, 'asked again only after an hour');
  k.time.t += 3_700_000;
  assert.equal(again.pass.needsRefresh(), true);
});

test('pass: a new one is wanted when half of its life is gone or it is an hour old', async () => {
  const k = await ready({ deviceId: 'd1', hours: 72 });
  assert.equal(k.pass.needsRefresh(), false);
  k.time.t += 61 * 60_000;
  assert.equal(k.pass.needsRefresh(), true);
});

test('pass: nothing is allowed before the first pass arrives', async () => {
  const k = offlineKit(); await k.pass.load();
  const r = await k.pass.verify('u1', '123459');
  assert.ok(!r.ok && r.code === 'NO_PASS');
});
