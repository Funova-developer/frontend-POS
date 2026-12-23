/** Small pure helpers (no I/O), easy to test. */

/** "1.4.2" < "1.10.0". Anything that does not look like a version counts as "unknown" and never blocks anybody. */
export function versionIsOlder(current: string, minimum: string | null | undefined): boolean {
  if (!minimum) return false;
  const parse = (v: string) => (/^\d+(\.\d+){0,3}/.exec(v.trim())?.[0] ?? '').split('.').map(Number);
  const a = parse(current);
  const b = parse(minimum);
  if (!a[0] && a[0] !== 0 || !b[0] && b[0] !== 0 || Number.isNaN(a[0]) || Number.isNaN(b[0])) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
}

/** Normalises what a person typed or a QR held ("k7qm 4txd", "funova://pair?code=K7QM-4TXD") into 8 letters/digits, or null. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function readPairingCode(input: string): string | null {
  let text = input.trim();
  if (text.length > 200) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    try {
      const u = new URL(text);
      if (u.protocol !== 'funova:' || u.hostname !== 'pair') return null;   // only OUR link counts: a random QR from elsewhere is never a pairing code
      text = u.searchParams.get('code') ?? '';
    } catch { return null; }
  }
  const code = text.toUpperCase().replace(/[\s-]/g, '');
  return code.length === 8 && [...code].every((c) => CODE_ALPHABET.includes(c)) ? code : null;
}
export const prettyCode = (c: string) => (c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);

/** Easy-to-guess PINs a person should not choose. The server also has its own rules; this only saves a round trip and explains why. */
export function weakPinReason(pin: string): string | null {
  if (!/^\d+$/.test(pin)) return 'A PIN has digits only.';
  if (new Set(pin).size === 1) return 'Do not use the same digit every time.';
  const diffs = [...pin].slice(1).map((c, i) => Number(c) - Number(pin[i]));
  if (diffs.every((d) => d === 1) || diffs.every((d) => d === -1)) return 'Do not use digits in a row (like 1234).';
  for (const size of [2, 3]) {
    if (pin.length % size === 0 && pin.length / size >= 2) {
      const unit = pin.slice(0, size);
      if (unit.repeat(pin.length / size) === pin) return 'Do not repeat the same short pattern.';
    }
  }
  if (['1234', '4321', '2580', '0852', '1004', '2000', '2024', '2025', '2026'].some((w) => pin.startsWith(w) && pin.length <= 6)) return 'That PIN is too common.';
  return null;
}
