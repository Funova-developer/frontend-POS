export interface TerminalPolicy {
  idle_lock_minutes?: number;
  pin_length?: number;
  pin_mode?: "pin_only" | "name_pin";
  [key: string]: unknown;
}

export interface StoredTerminalState {
  device_id: string;
  outlet_id?: string;
  outlet_name?: string;
  tenant_id?: string;
  series_no?: string;
  kind?: string;
  device_name?: string;
  policy?: TerminalPolicy;
  public_key_pem: string;
  private_key_jwk: JsonWebKey;
  terminal_token?: string;
  terminal_token_expires_at?: number;
}

const TERMINAL_STORAGE_KEY = "funova_pos_terminal_state";

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function toPem(base64: string, label: string): string {
  const lines = base64.match(/.{1,64}/g) || [base64];
  return `-----BEGIN ${label}-----\n${lines.join("\n")}\n-----END ${label}-----`;
}

export async function generateTerminalKeyPair(): Promise<{
  publicKeyPem: string;
  privateKeyJwk: JsonWebKey;
}> {
  const keyPair = await window.crypto.subtle.generateKey(
    {
      name: "ECDSA",
      namedCurve: "P-256",
    },
    true,
    ["sign", "verify"]
  );

  const spki = await window.crypto.subtle.exportKey("spki", keyPair.publicKey);
  const privateKeyJwk = await window.crypto.subtle.exportKey("jwk", keyPair.privateKey);
  const publicKeyPem = toPem(arrayBufferToBase64(spki), "PUBLIC KEY");

  return { publicKeyPem, privateKeyJwk };
}

export async function signTerminalChallenge(
  privateKeyJwk: JsonWebKey,
  message: string
): Promise<string> {
  const privateKey = await window.crypto.subtle.importKey(
    "jwk",
    privateKeyJwk,
    {
      name: "ECDSA",
      namedCurve: "P-256",
    },
    false,
    ["sign"]
  );

  const encoded = new TextEncoder().encode(message);
  const rawSig = await window.crypto.subtle.sign(
    {
      name: "ECDSA",
      hash: { name: "SHA-256" },
    },
    privateKey,
    encoded
  );

  return arrayBufferToBase64(rawSig);
}

export const terminalStorage = {
  get(): StoredTerminalState | null {
    if (typeof window === "undefined") return null;
    try {
      const raw = localStorage.getItem(TERMINAL_STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as StoredTerminalState;
    } catch {
      return null;
    }
  },
  set(state: StoredTerminalState): void {
    if (typeof window === "undefined") return;
    localStorage.setItem(TERMINAL_STORAGE_KEY, JSON.stringify(state));
  },
  updateToken(token: string, expiresInSeconds = 3600): void {
    const current = this.get();
    if (!current) return;
    this.set({
      ...current,
      terminal_token: token,
      terminal_token_expires_at: Date.now() + expiresInSeconds * 1000,
    });
  },
  hasValidToken(): boolean {
    const current = this.get();
    if (!current?.terminal_token || !current.terminal_token_expires_at) return false;
    return Date.now() < current.terminal_token_expires_at - 60_000;
  },
  clear(): void {
    if (typeof window === "undefined") return;
    localStorage.removeItem(TERMINAL_STORAGE_KEY);
  },
};
