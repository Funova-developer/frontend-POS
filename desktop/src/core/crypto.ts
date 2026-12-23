import { createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, randomUUID, sign } from 'node:crypto';

/**
 * The terminal's identity is an ECDSA P-256 key pair made on this computer. The server only ever sees the public half
 * (SPKI DER, base64). The private half (PKCS8 DER, base64) goes straight into the encrypted vault and is never sent anywhere,
 * never shown to the window and never logged.
 */
export interface KeyPair { privateKey: string; publicKey: string }

export function generateDeviceKey(): KeyPair {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  return {
    privateKey: (privateKey.export({ format: 'der', type: 'pkcs8' }) as Buffer).toString('base64'),
    publicKey: (publicKey.export({ format: 'der', type: 'spki' }) as Buffer).toString('base64'),
  };
}

/** Is this stored text really a P-256 private key whose public half is `publicKey`? A damaged vault must never be trusted. */
export function keyPairIsValid(pair: KeyPair): boolean {
  try {
    const priv = createPrivateKey({ key: Buffer.from(pair.privateKey, 'base64'), format: 'der', type: 'pkcs8' });
    if (priv.asymmetricKeyType !== 'ec' || priv.asymmetricKeyDetails?.namedCurve !== 'prime256v1') return false;
    const derived = (createPublicKey(priv).export({ format: 'der', type: 'spki' }) as Buffer).toString('base64');
    return derived === pair.publicKey;
  } catch {
    return false;
  }
}

/** The exact text the server asks a terminal to sign. Must match the server byte for byte. */
export const challengeMessage = (prefix: string, deviceId: string, challengeId: string, nonce: string) =>
  `${prefix}:${deviceId}:${challengeId}:${nonce}`;

/** ECDSA-SHA256, raw r||s (the server accepts this and DER). */
export function signMessage(privateKeyPkcs8Base64: string, message: string): string {
  const key = createPrivateKey({ key: Buffer.from(privateKeyPkcs8Base64, 'base64'), format: 'der', type: 'pkcs8' });
  return sign('sha256', Buffer.from(message), { key, dsaEncoding: 'ieee-p1363' }).toString('base64');
}

export const newInstallId = () => `${randomUUID()}-${randomBytes(4).toString('hex')}`;
