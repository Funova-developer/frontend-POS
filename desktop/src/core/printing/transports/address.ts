import { PrintError } from '../errors.ts';

/** `192.168.1.50`, `192.168.1.50:9100`, `kitchen-printer.local:9100`. */
export function parseHostPort(address: string | null | undefined, defaultPort = 9100): { host: string; port: number } {
  const a = (address ?? '').trim();
  const m = /^([A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?)(?::(\d{1,5}))?$/.exec(a);
  if (!m) throw new PrintError('BAD_ADDRESS', 'The network address of this printer is not valid. It should look like 192.168.1.50 or 192.168.1.50:9100.', false);
  const port = m[3] ? Number(m[3]) : defaultPort;
  if (port < 1 || port > 65535) throw new PrintError('BAD_ADDRESS', 'The port of this printer is not valid (1 to 65535).', false);
  return { host: m[1]!, port };
}

/** A printer lives on the local network, never on the internet: this app refuses to send slips to a public address. */
export function isPrivateIp(ip: string): boolean {
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
  }
  const l = ip.toLowerCase();
  return l === '::1' || l.startsWith('fe80:') || l.startsWith('fc') || l.startsWith('fd');
}

export const COM_RE = /^(COM\d{1,3}|\/dev\/[A-Za-z0-9._-]{1,60})(?::(\d{3,6}))?$/i;
export function parseSerial(address: string | null | undefined): { path: string; baud: number } {
  const m = COM_RE.exec((address ?? '').trim());
  if (!m) throw new PrintError('BAD_ADDRESS', 'The COM port of this printer is not valid. It should look like COM3 or COM3:9600.', false);
  const baud = m[2] ? Number(m[2]) : 9600;
  return { path: m[1]!.toUpperCase().startsWith('COM') ? m[1]!.toUpperCase() : m[1]!, baud };
}

export const MAC_RE = /^([0-9A-F]{2}[:-]){5}[0-9A-F]{2}$/i;
export const USB_ID_RE = /^([0-9a-f]{4}):([0-9a-f]{4})$/i;

/** Printer names go to the Windows print system. Nothing but a plain name is accepted. */
export function assertPlainPrinterName(name: string | null | undefined): string {
  const n = (name ?? '').trim();
  if (!n) throw new PrintError('BAD_ADDRESS', 'No printer is chosen for this printer yet.', false);
  // eslint-disable-next-line no-control-regex
  if (n.length > 200 || /[\u0000-\u001f]/.test(n)) throw new PrintError('BAD_ADDRESS', 'The printer name is not valid.', false);
  return n;
}
