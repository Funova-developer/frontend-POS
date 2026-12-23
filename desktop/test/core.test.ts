import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { describe, it } from 'node:test';
import { challengeMessage, generateDeviceKey, keyPairIsValid, signMessage } from '../src/core/crypto.ts';
import { readPairingCode, versionIsOlder, weakPinReason } from '../src/core/util.ts';
import { IdentityStore } from '../src/core/identity.ts';
import { MemoryVault } from '../src/core/ports.ts';
import { assertSafeBaseUrl } from '../src/core/api.ts';

describe('the terminal key', () => {
  it('makes a valid P-256 pair and signs in a way the server can check', () => {
    const k = generateDeviceKey();
    assert.ok(keyPairIsValid(k));
    const msg = challengeMessage('funova-device-auth:v1', 'dev', 'ch', 'nonce');
    assert.equal(msg, 'funova-device-auth:v1:dev:ch:nonce');
    const sig = signMessage(k.privateKey, msg);
    const pub = createPublicKey({ key: Buffer.from(k.publicKey, 'base64'), format: 'der', type: 'spki' });
    assert.ok(verify('sha256', Buffer.from(msg), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64')));
    assert.equal(verify('sha256', Buffer.from(msg + 'x'), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64')), false);
  });
  it('refuses a key pair whose halves do not match', () => {
    const a = generateDeviceKey();
    const b = generateDeviceKey();
    assert.equal(keyPairIsValid({ privateKey: a.privateKey, publicKey: b.publicKey }), false);
    assert.equal(keyPairIsValid({ privateKey: 'junk', publicKey: 'junk' }), false);
  });
});

describe('pairing code from a person or a QR', () => {
  it('accepts typed codes in any case with dashes and spaces', () => {
    assert.equal(readPairingCode('k7qm-4txd'), 'K7QM4TXD');
    assert.equal(readPairingCode('  K7QM 4TXD '), 'K7QM4TXD');
  });
  it('accepts only our own link', () => {
    assert.equal(readPairingCode('funova://pair?code=K7QM-4TXD'), 'K7QM4TXD');
    assert.equal(readPairingCode('https://evil.example/pair?code=K7QM4TXD'), null);
    assert.equal(readPairingCode('funova://other?code=K7QM4TXD'), null);
    assert.equal(readPairingCode('javascript:alert(1)'), null);
  });
  it('refuses look-alike letters, wrong length and rubbish', () => {
    for (const bad of ['K7QM-4TX0', 'K7QM-4TXI', 'K7QM4TX', 'K7QM4TXDD', '', 'x'.repeat(500)]) assert.equal(readPairingCode(bad), null, bad);
  });
});

describe('helpers', () => {
  it('compares versions like numbers', () => {
    assert.equal(versionIsOlder('1.4.2', '1.10.0'), true);
    assert.equal(versionIsOlder('1.10.0', '1.4.2'), false);
    assert.equal(versionIsOlder('1.0.0', '1.0.0'), false);
    assert.equal(versionIsOlder('1.0', '1.0.1'), true);
    assert.equal(versionIsOlder('1.0.0', null), false);
    assert.equal(versionIsOlder('1.0.0', 'garbage'), false);
  });
  it('rejects easy PINs', () => {
    for (const w of ['111111', '123456', '654321', '121212', '123123', '1234']) assert.ok(weakPinReason(w), w);
    for (const ok of ['482915', '7391', '906274']) assert.equal(weakPinReason(ok), null, ok);
  });
  it('allows plain http only for this computer', () => {
    assert.equal(assertSafeBaseUrl('http://localhost:4000/api/identity', true), 'http://localhost:4000/api/identity');
    assert.throws(() => assertSafeBaseUrl('http://example.com', true));
    assert.throws(() => assertSafeBaseUrl('http://localhost:4000', false));
    assert.equal(assertSafeBaseUrl('https://api.funova.in/api/identity/', false), 'https://api.funova.in/api/identity');
  });
});

describe('the identity document', () => {
  it('survives a restart, and a damaged one is treated as empty', async () => {
    const vault = new MemoryVault();
    const a = new IdentityStore(vault);
    const key = await a.ensureKey();
    const b = new IdentityStore(vault);
    assert.equal((await b.load()).key?.publicKey, key.publicKey);
    await vault.write('identity-v1', '{not json');
    const c = new IdentityStore(vault);
    assert.equal((await c.load()).key, null);
  });
  it('does not trust a document whose key halves do not match', async () => {
    const vault = new MemoryVault();
    const a = new IdentityStore(vault);
    await a.ensureKey();
    const doc = JSON.parse((await vault.read('identity-v1'))!);
    doc.key.publicKey = generateDeviceKey().publicKey;
    await vault.write('identity-v1', JSON.stringify(doc));
    assert.equal((await new IdentityStore(vault).load()).key, null);
  });
  it('forgetting makes the next key brand new', async () => {
    const vault = new MemoryVault();
    const s = new IdentityStore(vault);
    const first = await s.ensureKey();
    await s.forgetDevice();
    assert.notEqual((await s.ensureKey()).publicKey, first.publicKey);
  });
});
