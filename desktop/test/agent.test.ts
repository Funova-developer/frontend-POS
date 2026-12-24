import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { ApiError, NetworkError } from '../src/core/errors.ts';
import { DEVICE, setup, tick } from './helpers.ts';

let current: ReturnType<typeof setup> | null = null;
const make = (o?: { vaultOk?: boolean }) => (current = setup(o));
afterEach(() => { current?.agent.dispose(); current = null; });

async function pairedAndReady(t = make()) {
  await t.agent.init();
  await t.agent.showEnterCode();
  await t.agent.enterCode('k7qm-4txd');
  assert.equal(t.agent.getState().phase, 'welcome', 'a freshly paired counter first shows which counter it is');
  await t.agent.continueFromWelcome();
  return t;
}

describe('starting', () => {
  it('refuses to run where nothing can be encrypted', async () => {
    const t = make({ vaultOk: false });
    await t.agent.init();
    assert.equal(t.agent.getState().phase, 'unsupported');
    assert.equal(t.api.calls.length, 0);
  });
  it('first start asks how to pair', async () => {
    const t = make();
    await t.agent.init();
    assert.equal(t.agent.getState().phase, 'unpaired');
  });
});

describe('pairing with a manager\'s code (way A)', () => {
  it('claims, proves itself, and shows the staff of this outlet', async () => {
    const t = await pairedAndReady();
    const s = t.agent.getState();
    assert.equal(s.phase, 'sign_in');
    assert.equal(s.device?.name, 'Counter 1');
    assert.equal(s.device?.outlet, 'Main Restaurant');
    assert.deepEqual(s.staff.map((x) => x.name), ['Ravi', 'Sunita']);
    assert.deepEqual(t.api.calls.slice(0, 4), ['claim', 'challenge', 'token', 'staff']);
  });
  it('says so, and stays on the code screen, when the code is wrong or used', async () => {
    const t = make();
    t.api.claimError = new ApiError(400, 'PAIRING_CODE_INVALID', 'That code is not valid.');
    await t.agent.init(); await t.agent.showEnterCode();
    await t.agent.enterCode('K7QM4TXD');
    assert.equal(t.agent.getState().phase, 'enter_code');
    assert.match(t.agent.getState().message ?? '', /not valid/);
  });
  it('does not even ask the server about rubbish or a stranger\'s QR', async () => {
    const t = make();
    await t.agent.init(); await t.agent.showEnterCode();
    await t.agent.enterCode('https://evil.example/?code=K7QM4TXD');
    await t.agent.enterCode('hello');
    assert.equal(t.api.calls.length, 0);
    assert.match(t.agent.getState().message ?? '', /does not look like/);
  });
  it('keeps the private key in the vault only and never publishes a secret', async () => {
    const t = await pairedAndReady();
    const state = JSON.stringify(t.agent.getState());
    const stored = JSON.stringify(t.vault.dump());
    const key = (await t.identity.load()).key!;
    assert.ok(!state.includes(key.privateKey) && !state.includes('SECRET') && !state.includes(key.publicKey));
    assert.ok(!stored.includes('SECRET'), 'no token is ever written to disk');
  });
});

describe('pairing by showing a code (way B)', () => {
  it('shows code, match number and a link, then connects once approved', async () => {
    const t = make();
    await t.agent.init();
    await t.agent.startPairing();
    let s = t.agent.getState();
    assert.equal(s.phase, 'awaiting_approval');
    assert.equal(s.pairing?.code, 'K7QM4TXD');
    assert.equal(s.pairing?.matchNumber, '0417');
    assert.equal(s.pairing?.link, 'funova://pair?code=K7QM4TXD');
    t.api.pairingStatus = { status: 'approved', device: { ...DEVICE } };
    await tick(120);
    s = t.agent.getState();
    assert.equal(s.phase, 'welcome');
    assert.equal(s.pairing, null);
    await t.agent.continueFromWelcome();
    assert.equal(t.agent.getState().phase, 'sign_in');
  });
  it('survives a restart while waiting', async () => {
    const t = make();
    await t.agent.init(); await t.agent.startPairing();
    t.agent.dispose();
    const again = setup();
    // same vault: a new agent over the stored document
    const { DeviceAgent } = await import('../src/core/agent.ts');
    const { IdentityStore } = await import('../src/core/identity.ts');
    const agent = new DeviceAgent({ api: t.api, platform: t.platform, identity: new IdentityStore(t.vault), minPollMs: 5000, heartbeatMs: 1e9, idleCheckMs: 1e9 });
    await agent.init();
    assert.equal(agent.getState().phase, 'awaiting_approval');
    assert.equal(agent.getState().pairing?.matchNumber, '0417');
    agent.dispose(); again.agent.dispose();
  });
  it('offers a new code when it ran out', async () => {
    const t = make();
    await t.agent.init(); await t.agent.startPairing();
    t.api.pairingStatus = { status: 'expired' };
    await tick(120);
    assert.equal(t.agent.getState().phase, 'pairing_expired');
    await t.agent.newPairingCode();
    assert.equal(t.agent.getState().phase, 'awaiting_approval');
  });
});

describe('signing in with a PIN', () => {
  it('signs in, remembers who, and never keeps the PIN or token in state', async () => {
    const t = await pairedAndReady();
    await t.agent.signIn({ pin: '123459' });
    const s = t.agent.getState();
    assert.equal(s.phase, 'signed_in');
    assert.equal(s.user?.name, 'Ravi');
    assert.equal(s.lastUserId, 'u1');
    assert.ok(!JSON.stringify(s).includes('123459'));
    assert.ok(!JSON.stringify(t.vault.dump()).includes('123459'));
  });
  it('a wrong PIN is refused with the server\'s words', async () => {
    const t = await pairedAndReady();
    await t.agent.signIn({ pin: '000000' });
    assert.equal(t.agent.getState().phase, 'sign_in');
    assert.match(t.agent.getState().message ?? '', /not accepted/);
  });
  it('shows the lock time when the server says wait, and does not try again meanwhile', async () => {
    const t = await pairedAndReady();
    t.api.pinError = new ApiError(429, 'PIN_LOCKED', 'Too many wrong PINs. Try again in 30 seconds.', undefined, 30);
    await t.agent.signIn({ pin: '123459' });
    const until = t.agent.getState().pinLockedUntil;
    assert.ok(until && new Date(until).getTime() === t.clock.t + 30_000);
    const before = t.api.calls.filter((c) => c === 'pin').length;
    await t.agent.signIn({ pin: '123459' });
    assert.equal(t.api.calls.filter((c) => c === 'pin').length, before);
  });
  it('asks for the name first where the rules need it', async () => {
    const t = make(); t.api.rule = { ...t.api.rule, pin_mode: 'name_pin' };
    await pairedAndReady(t);
    await t.agent.signIn({ pin: '123459' });
    assert.match(t.agent.getState().message ?? '', /name first/);
    await t.agent.signIn({ pin: '123459', userId: 'u2' });
    assert.equal(t.agent.getState().phase, 'signed_in');
  });
  it('a one-time PIN leads to "choose your own", with the usual weak-PIN checks', async () => {
    const t = make(); t.api.pinMustChange = true;
    await pairedAndReady(t);
    await t.agent.signIn({ pin: '123459' });
    assert.equal(t.agent.getState().phase, 'choose_pin');
    await t.agent.changeOwnPin({ currentPin: '123459', newPin: '111111' });
    assert.match(t.agent.getState().message ?? '', /same digit/);
    await t.agent.changeOwnPin({ currentPin: '123459', newPin: '123459' });
    assert.match(t.agent.getState().message ?? '', /different/);
    await t.agent.changeOwnPin({ currentPin: '123459', newPin: '482915' });
    assert.equal(t.agent.getState().phase, 'signed_in');
    assert.deepEqual(t.api.changedPin, { current_pin: '123459', new_pin: '482915' });
  });
});

describe('locking', () => {
  it('locks after the idle time, keeps the session for the printers and asks for the PIN again', async () => {
    const t = await pairedAndReady();
    await t.agent.signIn({ pin: '123459' });
    t.clock.t += 4 * 60_000; t.agent.activity(); t.clock.t += 4 * 60_000;
    t.agent.checkIdle();
    assert.equal(t.agent.getState().phase, 'signed_in', 'activity pushed the lock back');
    t.clock.t += 2 * 60_000; t.agent.checkIdle();
    await tick();
    const s = t.agent.getState();
    assert.equal(s.phase, 'locked');
    assert.equal(s.user, null);
    assert.equal(s.lastUserId, 'u1');
    assert.deepEqual(t.api.loggedOut, [], 'a screen lock does not end the session: slips keep printing');
    assert.equal(await t.agent.printToken(), 'staff-token-SECRET');
    await t.agent.signIn({ pin: '123459' });
    assert.equal(t.agent.getState().phase, 'signed_in');
    await tick();
    assert.deepEqual(t.api.loggedOut, ['staff-token-SECRET'], 'the next person replaces the old session');
  });
  it('"Switch user" ends the session, so printing stops until someone signs in', async () => {
    const t = await pairedAndReady();
    await t.agent.signIn({ pin: '123459' });
    assert.ok(await t.agent.printToken());
    await t.agent.signOut();
    assert.equal(await t.agent.printToken(), null);
    assert.deepEqual(t.api.loggedOut, ['staff-token-SECRET']);
  });
  it('renews the session token before it runs out, one renewal at a time', async () => {
    const t = await pairedAndReady();
    await t.agent.signIn({ pin: '123459' });
    assert.equal(await t.agent.printToken(), 'staff-token-SECRET');
    t.clock.t += 14.5 * 60_000;                                   // 1 minute left of 15
    const [a, b] = await Promise.all([t.agent.printToken(), t.agent.printToken()]);
    assert.equal(a, 'staff-token-R1'); assert.equal(b, 'staff-token-R1'); assert.equal(t.api.refreshCalls, 1);
    assert.equal(JSON.stringify(t.agent.getState()).includes('R1'), false, 'tokens are never published');
  });
  it('a refused renewal ends the session (and a lost connection does not)', async () => {
    const t = await pairedAndReady();
    await t.agent.signIn({ pin: '123459' });
    t.clock.t += 14.5 * 60_000; t.api.refreshError = new NetworkError();
    assert.equal(await t.agent.printToken(), 'staff-token-SECRET');
    t.api.refreshError = new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Session ended');
    assert.equal(await t.agent.printToken(), null);
    const s = t.agent.getState(); assert.equal(s.phase, 'sign_in'); assert.equal(s.user, null);
  });
  it('never locks when the rule says 0 minutes', async () => {
    const t = make(); t.api.rule = { ...t.api.rule, idle_lock_minutes: 0 };
    await pairedAndReady(t);
    await t.agent.signIn({ pin: '123459' });
    t.clock.t += 10 * 3_600_000; t.agent.checkIdle();
    assert.equal(t.agent.getState().phase, 'signed_in');
  });
  it('signing out ends the session on the server', async () => {
    const t = await pairedAndReady();
    await t.agent.signIn({ pin: '123459' });
    await t.agent.signOut();
    assert.equal(t.agent.getState().phase, 'sign_in');
    assert.equal(t.api.loggedOut.length, 1);
  });
});

describe('a manager acts on the terminal', () => {
  it('paused: everybody is signed out and nobody can sign in', async () => {
    const t = await pairedAndReady();
    await t.agent.signIn({ pin: '123459' });
    t.api.heartbeatError = new ApiError(403, 'DEVICE_SUSPENDED', 'This terminal is paused by a manager.');
    await t.agent.heartbeat();
    const s = t.agent.getState();
    assert.equal(s.phase, 'paused'); assert.equal(s.user, null);
    await t.agent.signIn({ pin: '123459' });
    assert.equal(t.agent.getState().phase, 'paused');
  });
  it('resumed: connects again by itself on retry', async () => {
    const t = await pairedAndReady();
    t.api.heartbeatError = new ApiError(403, 'DEVICE_SUSPENDED', 'paused');
    await t.agent.heartbeat();
    t.api.heartbeatError = null;
    await t.agent.retry();
    assert.equal(t.agent.getState().phase, 'sign_in');
  });
  it('removed: erases local data, tells the server, forgets everything, needs a brand-new key', async () => {
    const t = await pairedAndReady();
    const oldKey = (await t.identity.load()).key!.publicKey;
    await t.agent.signIn({ pin: '123459' });
    t.api.heartbeatError = new ApiError(403, 'DEVICE_REVOKED', 'removed', { wipe_required: true });
    t.api.tokenError = new ApiError(403, 'DEVICE_REVOKED', 'removed', { wipe_required: true });
    await t.agent.heartbeat();
    await tick();
    const s = t.agent.getState();
    assert.equal(s.phase, 'unpaired'); assert.equal(s.device, null); assert.equal(s.user, null);
    assert.equal(t.wiped(), 1);
    assert.equal(t.api.wipeConfirmed, 1);
    assert.equal((await t.identity.load()).key, null);
    await t.agent.startPairing();
    assert.notEqual((await t.identity.load()).key!.publicKey, oldKey);
  });
  it('reset: erases, confirms and stays the same paired terminal', async () => {
    const t = await pairedAndReady();
    await t.agent.signIn({ pin: '123459' });
    t.api.heartbeatWipe = true;
    await t.agent.heartbeat();
    t.api.heartbeatWipe = false;
    await tick(60);
    assert.equal(t.wiped(), 1); assert.equal(t.api.wipeConfirmed, 1);
    assert.equal(t.agent.getState().user, null);
    assert.equal(t.agent.getState().phase, 'sign_in');
    assert.ok((await t.identity.load()).key, 'still paired');
  });
  it('a reset noticed while connecting works too (no deadlock)', async () => {
    const t = make(); t.api.wipeRequired = true;
    const confirm = t.api.confirmWipe.bind(t.api);
    t.api.confirmWipe = async (i) => { t.api.wipeRequired = false; return confirm(i); };
    await t.agent.init(); await t.agent.showEnterCode();
    await Promise.race([t.agent.enterCode('K7QM4TXD'), tick(2000).then(() => { throw new Error('stuck'); })]);
    await tick(80);
    assert.equal(t.wiped(), 1);
    assert.equal(t.api.wipeConfirmed, 1);
    await t.agent.continueFromWelcome();
    assert.equal(t.agent.getState().phase, 'sign_in');
  });
  it('the server not knowing the terminal at all means erase and start over', async () => {
    const t = await pairedAndReady();
    t.agent.dispose();
    const t2 = setup();
    await t2.vault.write('identity-v1', await t.vault.read('identity-v1') as string);
    t2.api.publicKey = '';
    t2.api.challengeError = new ApiError(401, 'DEVICE_AUTH_FAILED', 'Terminal not recognised');
    await t2.agent.init();
    assert.equal(t2.agent.getState().phase, 'unpaired');
    assert.equal(t2.wiped(), 1);
    t2.agent.dispose();
  });
  it('too old an app is stopped, with the reason', async () => {
    const t = make(); t.api.minVersion = '2.0.0';
    await t.agent.init(); await t.agent.showEnterCode(); await t.agent.enterCode('k7qm-4txd');
    assert.equal(t.agent.getState().phase, 'update_required');
  });
});

describe('without the internet', () => {
  it('keeps trying at start and says so', async () => {
    const t = make();
    await t.agent.init(); await t.agent.showEnterCode(); await t.agent.enterCode('K7QM4TXD');
    t.agent.dispose();
    const t2 = setup(); await t2.vault.write('identity-v1', await t.vault.read('identity-v1') as string);
    t2.api.down = true;
    await t2.agent.init();
    assert.equal(t2.agent.getState().phase, 'connecting');
    assert.equal(t2.agent.getState().online, false);
    t2.agent.dispose();
  });
  it('a signed-in person keeps working through a short outage but not past the offline limit', async () => {
    const t = await pairedAndReady();
    await t.agent.signIn({ pin: '123459' });
    t.api.down = true;
    await t.agent.heartbeat(); await t.agent.heartbeat();
    assert.equal(t.agent.getState().online, false);
    assert.equal(t.agent.getState().phase, 'signed_in');
    t.clock.t += 73 * 3_600_000;
    await t.agent.heartbeat();
    assert.equal(t.agent.getState().phase, 'must_reconnect');
    assert.equal(t.agent.getState().user, null);
    t.api.down = false;
    await t.agent.heartbeat();
    await tick(20);
    assert.equal(t.agent.getState().phase, 'sign_in');
  });
  it('with 0 offline hours the terminal stops as soon as it loses the server', async () => {
    const t = make(); t.api.rule = { ...t.api.rule, offline_hours: 0 };
    await pairedAndReady(t);
    await t.agent.signIn({ pin: '123459' });
    t.clock.t += 1000; t.api.down = true;
    await t.agent.heartbeat(); await t.agent.heartbeat();
    assert.equal(t.agent.getState().phase, 'must_reconnect');
  });
  it('a failed erase confirmation is retried, never forgotten early', async () => {
    const t = await pairedAndReady();
    t.api.heartbeatError = new ApiError(403, 'DEVICE_REVOKED', 'removed', { wipe_required: true });
    t.api.down = true;
    // the heartbeat fails the same way: network. Use a revoked answer from token instead
    t.api.down = false;
    t.api.heartbeatError = new ApiError(403, 'DEVICE_REVOKED', 'removed', { wipe_required: true });
    const original = t.api.confirmWipe.bind(t.api);
    let first = true;
    t.api.confirmWipe = async (i) => { if (first) { first = false; t.api.calls.push('wipe'); throw new (await import('../src/core/errors.ts')).NetworkError(); } return original(i); };
    await t.agent.heartbeat();
    assert.ok((await t.identity.load()).key, 'identity kept until the server has been told');
    assert.equal(t.agent.getState().phase, 'wiping');
  });
});

describe('owners and managers: email and password on the counter', () => {
  it('signs in with email and password and keeps neither in the state', async () => {
    const t = await pairedAndReady();
    await t.agent.signInWithPassword({ email: 'owner@shop.test', password: 'Correct-Horse-1' });
    const s = t.agent.getState();
    assert.equal(s.phase, 'signed_in');
    assert.equal(s.user?.name, 'Olivia Owner');
    assert.ok(!JSON.stringify(s).includes('Correct-Horse') && !JSON.stringify(s).includes('SECRET'));
  });
  it('a wrong password shows the server\'s words and stays on the sign-in screen', async () => {
    const t = await pairedAndReady();
    await t.agent.signInWithPassword({ email: 'owner@shop.test', password: 'nope' });
    assert.equal(t.agent.getState().phase, 'sign_in');
    assert.match(t.agent.getState().message ?? '', /Invalid email or password/);
  });
  it('asks for the authenticator code when the person uses one, then signs in', async () => {
    const t = await pairedAndReady();
    t.api.mfaCode = '123456';
    await t.agent.signInWithPassword({ email: 'owner@shop.test', password: 'Correct-Horse-1' });
    assert.equal(t.agent.getState().needsCode, true);
    assert.equal(t.agent.getState().phase, 'sign_in');
    await t.agent.signInWithPassword({ email: 'owner@shop.test', password: 'Correct-Horse-1', code: '000000' });
    assert.equal(t.agent.getState().phase, 'sign_in');
    assert.match(t.agent.getState().message ?? '', /not correct/);
    await t.agent.signInWithPassword({ email: 'owner@shop.test', password: 'Correct-Horse-1', code: '123456' });
    assert.equal(t.agent.getState().phase, 'signed_in');
    assert.equal(t.agent.getState().needsCode, false);
  });
  it('checks the email shape before asking the server', async () => {
    const t = await pairedAndReady();
    const before = t.api.calls.length;
    await t.agent.signInWithPassword({ email: 'not-an-email', password: 'x' });
    assert.equal(t.api.calls.length, before);
    assert.match(t.agent.getState().message ?? '', /email/i);
  });
  it('switching user ends the session and returns to the list', async () => {
    const t = await pairedAndReady();
    await t.agent.signInWithPassword({ email: 'owner@shop.test', password: 'Correct-Horse-1' });
    await t.agent.signOut();
    assert.equal(t.agent.getState().phase, 'sign_in');
    assert.equal(t.api.loggedOut.length, 1);
  });
});
