/**
 * A tiny ESC/POS writer for the pages the app makes by itself (test page, width ruler, drawer kick, status questions).
 * Real slips (bills, kitchen slips, Hindi, QR codes) are drawn by the server and only forwarded.
 */
const ESC = 0x1b, GS = 0x1d, LF = 0x0a, DLE = 0x10, EOT = 0x04;

export class EscposBuilder {
  private parts: number[] = [];
  raw(...b: number[]) { this.parts.push(...b); return this; }
  init() { return this.raw(ESC, 0x40); }
  align(a: 'left' | 'center' | 'right') { return this.raw(ESC, 0x61, a === 'left' ? 0 : a === 'center' ? 1 : 2); }
  bold(on: boolean) { return this.raw(ESC, 0x45, on ? 1 : 0); }
  size(w: 1 | 2 | 3 | 4, h: 1 | 2 | 3 | 4) { return this.raw(GS, 0x21, ((w - 1) << 4) | (h - 1)); }
  /** Plain ASCII only (anything else becomes "?"): the page must print on every printer whatever its code page. */
  text(s: string) { for (const ch of s) { const c = ch.codePointAt(0)!; this.parts.push(c >= 0x20 && c < 0x7f ? c : c === 10 ? LF : 0x3f); } return this; }
  line(s = '') { return this.text(s).raw(LF); }
  feed(n = 1) { return this.raw(ESC, 0x64, Math.min(255, Math.max(0, n))); }
  cut(kind: 'full' | 'partial' | 'none' = 'partial') { return kind === 'none' ? this.feed(4) : this.feed(3).raw(GS, 0x56, kind === 'full' ? 0x30 : 0x31); }
  /** Opens the cash drawer: pin 0 = connector pin 2, pin 1 = pin 5. Pulse 100 ms on, 200 ms off. */
  drawer(pin: 0 | 1 = 0) { return this.raw(ESC, 0x70, pin, 50, 100); }
  build(): Buffer { return Buffer.from(this.parts); }
}

/** The three status questions of ESC/POS (printer, offline cause, paper). Most printers answer one byte each. */
export const STATUS_QUERY = Buffer.from([DLE, EOT, 1, DLE, EOT, 2, DLE, EOT, 4]);

export interface EscposStatus { reachable: true; offline: boolean; coverOpen: boolean; paperOut: boolean; paperLow: boolean; error: boolean }

/** Reads the answers to STATUS_QUERY. Returns null when the printer did not answer (many cheap models never do: that is not an error). */
export function parseStatus(reply: Buffer): EscposStatus | null {
  if (reply.length < 3) return null;
  const [printer, cause, paper] = [reply[0]!, reply[1]!, reply[2]!];
  return {
    reachable: true,
    offline: (printer & 0x08) !== 0,
    coverOpen: (cause & 0x04) !== 0,
    paperOut: (cause & 0x20) !== 0 || (paper & 0x60) !== 0,
    paperLow: (paper & 0x0c) !== 0,
    error: (cause & 0x40) !== 0,
  };
}

/** The page printed by "Test print" on this computer. It shows how many characters fit a line (the ruler), so the width can be set right. */
export function testPage(o: { name: string; where: string; cols: number; cut: 'full' | 'partial' | 'none'; drawer?: 0 | 1 | null }): Buffer {
  const b = new EscposBuilder().init().align('center').bold(true).size(2, 2).line('FUNOVA').size(1, 1).bold(false)
    .line('Printer test').line(o.name.slice(0, o.cols)).line(`Connected: ${o.where}`.slice(0, o.cols)).feed(1).align('left');
  b.line('-'.repeat(o.cols));
  b.line(ruler(o.cols));
  b.line('-'.repeat(o.cols));
  b.line('Left edge: first character "1" must be');
  b.line('visible. Right edge: the last digit of the');
  b.line('ruler must be visible too.');
  b.line('-'.repeat(o.cols)).align('center').bold(true).line('Printer is working').bold(false);
  b.cut(o.cut);
  if (o.drawer === 0 || o.drawer === 1) b.drawer(o.drawer);
  return b.build();
}

/** "1234567890123..." with a marker every ten characters, as wide as the line. */
export function ruler(cols: number): string {
  let s = '';
  for (let i = 1; i <= cols; i++) s += String(i % 10);
  return s;
}

/** A strip of marks every 5 mm, to check that nothing is cut off and the paper width is right. */
export function calibrationStrip(o: { cols: number; cut: 'full' | 'partial' | 'none' }): Buffer {
  const b = new EscposBuilder().init().align('left').bold(true).line('CALIBRATION').bold(false);
  for (let i = 0; i < 3; i++) b.line('|' + '.'.repeat(Math.max(0, o.cols - 2)) + '|');
  b.line(ruler(o.cols));
  for (let n = 10; n <= o.cols; n += 10) b.line(`${' '.repeat(Math.max(0, n - String(n).length))}${n}`.slice(0, o.cols));
  b.line('|' + '#'.repeat(Math.max(0, o.cols - 2)) + '|');
  b.cut(o.cut);
  return b.build();
}
