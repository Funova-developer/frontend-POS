import type { Connection, Discovered } from './types.ts';

/** Printer makers seen in India, taken from the old Game On setup. The model name decides the starting paper width and settings. */
export const BRANDS: { id: string; name: string; match: RegExp }[] = [
  { id: 'epson', name: 'Epson (TM-T20, TM-T82, TM-T88...)', match: /epson|tm-?t\d/ },
  { id: 'star', name: 'Star Micronics (TSP100, TSP143...)', match: /star\s?(micronics|tsp)|tsp\s?\d{3}/ },
  { id: 'citizen', name: 'Citizen (CT-S310, CT-S4000...)', match: /citizen|ct-?s\d/ },
  { id: 'bixolon', name: 'Bixolon (SRP-330, SRP-350...)', match: /bixolon|srp-?\d{3}/ },
  { id: 'tvs', name: 'TVS (RP 3160, RP 3200...)', match: /tvs|rp\s?3\d{3}/ },
  { id: 'rongta', name: 'Rongta (RP326, RP80...)', match: /rongta|rp-?(326|80|58)|rpp/ },
  { id: 'xprinter', name: 'Xprinter (XP-58, XP-80, XP-Q200...)', match: /xprinter|xp-?(58|80|q|n|t)/ },
  { id: 'retsol', name: 'Retsol (RTP-82...)', match: /retsol|rtp-?\s?\d/ },
  { id: 'posiflex', name: 'Posiflex (PP-8000...)', match: /posiflex|pp-?\d{4}/ },
  { id: 'zjiang', name: 'Zjiang / ZJ (ZJ-5890, ZJ-8250...)', match: /zjiang|zj-?\d{4}|5890|8250/ },
  { id: 'goojprt', name: 'GOOJPRT / Jiabo (PT-210, PT-280...)', match: /goojprt|jiabo|pt-?2\d\d/ },
  { id: 'everycom', name: 'Everycom (EC58, EC80...)', match: /everycom|ec-?(58|80)/ },
  { id: 'hoin', name: 'HOIN (HOP-H58, HOP-H80...)', match: /hoin|hop-?h/ },
  { id: 'blackcopper', name: 'Black Copper (BC-85AC...)', match: /black\s?copper|bc-?\d/ },
  { id: 'sewoo', name: 'Sewoo / Sam4s', match: /sewoo|sam4s|slk-/ },
  { id: 'munbyn', name: 'Munbyn', match: /munbyn|itpp/ },
  { id: 'sunmi', name: 'Sunmi (built-in printer)', match: /sunmi/ },
  { id: 'tsc', name: 'TSC (label printers)', match: /\btsc\b|ttp-?\d/ },
  { id: 'zebra', name: 'Zebra (label printers)', match: /zebra|zd\d{3}|gk\d{3}/ },
];

export const isVirtualPrinter = (name = ''): boolean => /pdf|xps|onenote|fax|document writer|print to file|snagit|anydesk|teamviewer/i.test(name);

/** A good guess of the brand and paper width from what the printer calls itself. Only a guess: the manager confirms it. */
export function detectFromName(name = ''): { brand: string | null; paperMm: 58 | 80 | null } {
  const n = name.toLowerCase();
  const brand = BRANDS.find((b) => b.match.test(n))?.id ?? null;
  let paperMm: 58 | 80 | null = null;
  if (/(^|[^0-9])(57|58)([^0-9]|$)|pt-?2[18]0|ec-?58|h58|5802|5890/.test(n)) paperMm = 58;
  else if (/(^|[^0-9])(80|82)([^0-9]|$)|tm-?t(20|82|88)|tsp\s?1\d\d|ct-?s|srp-?3|rp\s?3\d{3}|rtp-?\s?8|xp-?q|n160|ec-?80|h80/.test(n)) paperMm = 80;
  return { brand, paperMm };
}

export interface WinPrinter { name: string; port: string; isDefault: boolean; virtual?: boolean }
export interface PortInfo { path: string; manufacturer?: string; vendorId?: string; productId?: string; friendly?: string }

/** Everything this computer can print to, in one list, ready to show and to send to the server. Virtual printers (PDF, XPS, Fax) are left out. */
export function buildDiscovered(win: WinPrinter[], ports: PortInfo[]): Discovered[] {
  const out: Discovered[] = [];
  for (const p of win) {
    if (p.virtual ?? isVirtualPrinter(p.name)) continue;
    out.push({ name: p.name, connection: 'system', address: p.name, model_guess: detectFromName(p.name).brand, is_default: p.isDefault });
  }
  for (const s of ports) {
    if (!/^COM\d+$/i.test(s.path)) continue;
    out.push({ name: s.friendly || `Serial port ${s.path}`, connection: /bluetooth/i.test(`${s.friendly ?? ''} ${s.manufacturer ?? ''}`) ? 'bluetooth' : 'serial', address: s.path.toUpperCase(),
      vendor_id: s.vendorId ?? null, product_id: s.productId ?? null, model_guess: detectFromName(s.friendly ?? '').brand });
  }
  return out;
}

/** The ids of a USB printer as a "vendor:product" address (hex, 4 digits each), the form the printer settings use. */
export const usbAddress = (vendor: number, product: number) => `${vendor.toString(16).padStart(4, '0')}:${product.toString(16).padStart(4, '0')}`;
