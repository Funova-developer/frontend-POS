import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { setup, tick } from './helpers.ts';

let current: ReturnType<typeof setup> | null = null;
const make = () => (current = setup({ offline: true }));
afterEach(() => { current?.done(); current = null; });

/** Pairs, signs nobody in yet, and waits until the offline pass has been fetched. */
async function paired(t = make()) {
  await t.agent.init(); await t.agent.showEnterCode(); await t.agent.enterCode('k7qm-4txd'); await t.agent.continueFromWelcome();
  await waitFor(() => t.host!.canWork());
  return t;
}
async function waitFor(f: () => boolean, ms = 1000) { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error('waited too long'); await tick(5); } }
const goOffline = async (t: ReturnType<typeof setup>) => { t.api.down = true; await t.agent.heartbeat(); await t.agent.heartbeat(); };

describe('offline sign-in', () => {
  it('gets the offline pass by itself after connecting, and shows who may sign in', async () => {
    const t = await paired();
    assert.equal(t.host!.canWork(), true);
    assert.deepEqual(t.host!.roster().map((x) => x.name), ['Ravi', 'Sunita']);
    assert.ok(t.api.calls.includes('pass'));
  });

  it('with no internet, a name and the right PIN sign in, with nothing sent to the server', async () => {
    const t = await paired();
    await goOffline(t);
    assert.equal(t.agent.getState().online, false);
    const before = t.api.calls.length;
    await t.agent.signIn({ userId: 'u1', pin: '123459' });
    const s = t.agent.getState();
    assert.equal(s.phase, 'signed_in');
    assert.equal(s.user?.name, 'Ravi');
    assert.equal(s.offlineSession, true);
    assert.deepEqual(t.api.calls.slice(before).filter((c) => c === 'pin'), [], 'offline means the server was not asked');
    assert.equal(JSON.stringify(s).includes('h:123459'), false, 'no hash or PIN reaches the screen');
  });

  it('a wrong PIN is refused with the number of tries left, and five wrong ones lock the person', async () => {
    const t = await paired();
    await goOffline(t);
    await t.agent.signIn({ userId: 'u1', pin: '000000' });
    assert.match(t.agent.getState().message ?? '', /not accepted.*4 tries left/);
    for (let i = 0; i < 4; i++) await t.agent.signIn({ userId: 'u1', pin: '000000' });
    assert.ok(t.agent.getState().pinLockedUntil, 'the screen is told when the lock ends');
    assert.notEqual(t.agent.getState().phase, 'signed_in');
  });

  it('starting the app with no internet at all still lets people on the pass sign in', async () => {
    const t = await paired();
    t.agent.dispose();
    // a new run of the app on the same computer, server unreachable
    const again = setup({ offline: true });
    again.vault.write.bind(again.vault);
    for (const [k, v] of Object.entries(t.vault.dump())) await again.vault.write(k, v);
    for (const [k, v] of t.files.files) again.files.files.set(k, v);
    again.api.down = true;
    again.api.publicKey = t.api.publicKey;
    await again.agent.init();
    await tick(20);
    const s = again.agent.getState();
    assert.equal(s.phase, 'sign_in');
    assert.deepEqual(s.staff.map((x) => x.name), ['Ravi', 'Sunita']);
    assert.match(s.banner?.text ?? '', /No internet/);
    await again.agent.signIn({ userId: 'u2', pin: '654321' });
    assert.equal(again.agent.getState().user?.name, 'Sunita');
    again.done();
  });

  it('without a pass nobody can sign in offline, and the screen says why', async () => {
    const t = make();
    await t.agent.init(); await t.agent.showEnterCode();
    t.api.passError = new (await import('../src/core/errors.ts')).ApiError(500, 'X', 'busy');
    await t.agent.enterCode('k7qm-4txd'); await t.agent.continueFromWelcome();
    await goOffline(t);
    await t.agent.signIn({ userId: 'u1', pin: '123459' });
    assert.match(t.agent.getState().message ?? '', /not been connected to the internet since it was set up/);
    assert.notEqual(t.agent.getState().phase, 'signed_in');
  });

  it('a counter whose rules forbid working offline never gets a pass', async () => {
    const t = make();
    const { ApiError } = await import('../src/core/errors.ts');
    t.api.passError = new ApiError(409, 'OFFLINE_NOT_ALLOWED', 'Offline is off');
    await t.agent.init(); await t.agent.showEnterCode(); await t.agent.enterCode('k7qm-4txd'); await t.agent.continueFromWelcome();
    await waitFor(() => t.host!.pass.isNotAllowed());
    await goOffline(t);
    await t.agent.signIn({ userId: 'u1', pin: '123459' });
    assert.match(t.agent.getState().message ?? '', /turned off/);
  });

  it('when the connection drops during an online sign-in, the offline pass takes over', async () => {
    const t = await paired();
    t.api.down = true;                                    // the agent still believes it is online
    assert.equal(t.agent.getState().online, true);
    await t.agent.signIn({ userId: 'u1', pin: '123459' });
    assert.equal(t.agent.getState().phase, 'signed_in');
    assert.equal(t.agent.getState().offlineSession, true);
  });

  it('a person who still has a first-time PIN cannot sign in offline', async () => {
    const t = make();
    t.api.passPeople = [{ id: 'u1', name: 'Ravi', pin: '123459', must: true }];
    await paired(t);
    await goOffline(t);
    await t.agent.signIn({ userId: 'u1', pin: '123459' });
    assert.match(t.agent.getState().message ?? '', /choose your own PIN/);
    assert.notEqual(t.agent.getState().phase, 'signed_in');
  });
});

describe('who sends the work', () => {
  it('an online session stays the sender while somebody else works offline, and leaving does not log it out', async () => {
    const t = await paired();
    await t.agent.signIn({ userId: 'u1', pin: '123459' });
    assert.equal(t.agent.getState().offlineSession, false);
    await t.agent.lock();
    await goOffline(t);
    await t.agent.signIn({ userId: 'u2', pin: '654321' });
    assert.equal(t.agent.getState().user?.name, 'Sunita');
    assert.equal(t.agent.getState().offlineSession, true);
    assert.equal(t.agent.hasSession(), true, 'Ravi\'s session is still the one that sends');
    assert.equal(t.agent.sessionUserId(), 'u1');
    assert.equal(t.agent.actor()?.id, 'u2');
    await t.agent.signOut();
    assert.deepEqual(t.api.loggedOut, [], 'nobody was logged out on the server');
    assert.equal(t.agent.hasSession(), true);
    assert.equal(t.agent.getState().offlineSession, false);
  });

  it('with no online session, the connection coming back asks for one PIN, which is not kept', async () => {
    const t = await paired();
    await goOffline(t);
    await t.agent.signIn({ userId: 'u2', pin: '654321' });
    assert.equal(t.agent.hasSession(), false);
    t.api.down = false;
    await t.agent.heartbeat();
    assert.equal(t.agent.getState().online, true);
    await t.agent.upgradeSession({ pin: '000000' });
    assert.match(t.agent.getState().message ?? '', /not accepted/);
    assert.equal(t.agent.hasSession(), false);
    await t.agent.upgradeSession({ pin: '123459' });
    assert.equal(t.agent.hasSession(), true);
    assert.equal(t.agent.getState().offlineSession, false);
    assert.equal(t.agent.getState().user?.name, 'Sunita', 'the same person stays signed in');
    assert.equal(t.api.pinUsers.at(-1), 'u2', 'the check was for the same person');
    assert.equal(JSON.stringify(t.agent.getState()).includes('123459'), false);
  });

  it('upgrading while still offline says so and keeps everything', async () => {
    const t = await paired();
    await goOffline(t);
    await t.agent.signIn({ userId: 'u1', pin: '123459' });
    await t.agent.upgradeSession({ pin: '123459' });
    assert.match(t.agent.getState().message ?? '', /No connection/);
    assert.equal(t.agent.getState().offlineSession, true);
  });

  it('a person signing in online replaces the session, and offlineSession ends', async () => {
    const t = await paired();
    await goOffline(t);
    await t.agent.signIn({ userId: 'u1', pin: '123459' });
    await t.agent.lock();
    t.api.down = false; await t.agent.heartbeat();
    await t.agent.signIn({ userId: 'u2', pin: '123459' });
    assert.equal(t.agent.getState().offlineSession, false);
    assert.equal(t.agent.hasSession(), true);
  });
});

describe('closing and erasing', () => {
  it('"bye" tells the server at once, and never waits long when the server does not answer', async () => {
    const t = await paired();
    await t.agent.bye(50);
    assert.equal(t.api.byeCalls, 1);
    t.api.byeHangs = true;
    const started = Date.now();
    await t.agent.bye(60);
    assert.ok(Date.now() - started < 500);
  });

  it('a reset erases the queue, the menu and the old key; the counter then gets a fresh pass like a new one', async () => {
    const t = await paired();
    await t.host!.sync!.record('order.open', { a: 1 });
    const oldKey = t.vault.dump()['store-key-v1'];
    assert.ok(oldKey && [...t.files.files.keys()].some((k) => k.startsWith('engine')));
    t.api.heartbeatWipe = true;
    await t.agent.heartbeat();
    await waitFor(() => t.wiped() > 0);
    t.api.heartbeatWipe = false;
    await waitFor(() => t.host!.canWork() && t.agent.getState().phase !== 'wiping');
    const names = [...t.files.files.keys()];
    assert.equal(names.some((k) => k.startsWith('engine') || k.startsWith('ref-') || k.startsWith('attention')), false, `left over: ${names.join(', ')}`);
    assert.notEqual(t.vault.dump()['store-key-v1'], oldKey, 'the old key is gone, so nothing sealed with it can be read');
    assert.equal(t.host!.sync?.view().pending ?? 0, 0);
  });

  it('a counter removed from the business keeps nothing: no queue, no pass, no key', async () => {
    const t = await paired();
    await t.host!.sync!.record('order.open', { a: 1 });
    t.api.heartbeatError = new (await import('../src/core/errors.ts')).ApiError(403, 'DEVICE_REVOKED', 'removed', { wipe_required: true });
    await t.agent.heartbeat();
    await waitFor(() => t.agent.getState().phase === 'unpaired');
    assert.deepEqual([...t.files.files.keys()], []);
    assert.equal(Object.keys(t.vault.dump()).includes('store-key-v1'), false);
    assert.equal(t.host!.canWork(), false);
  });
});

describe('first-time PIN', () => {
  it('after somebody chooses their own PIN, a new offline list is fetched at once so they can work offline', async () => {
    const t = make();
    t.api.passPeople = [{ id: 'u1', name: 'Ravi', pin: '123459', must: true }];
    await paired(t);
    t.api.pinMustChange = true;
    await t.agent.signIn({ userId: 'u1', pin: '123459' });
    assert.equal(t.agent.getState().phase, 'choose_pin');
    const passCalls = () => t.api.calls.filter((c) => c === 'pass').length;
    const before = passCalls();
    t.api.passPeople = [{ id: 'u1', name: 'Ravi', pin: '777123', must: false }];
    await t.agent.changeOwnPin({ currentPin: '123459', newPin: '777123' });
    await waitFor(() => passCalls() > before);
    await goOffline(t);
    await t.agent.lock();
    await t.agent.signIn({ userId: 'u1', pin: '777123' });
    assert.equal(t.agent.getState().user?.name, 'Ravi');
  });
});
