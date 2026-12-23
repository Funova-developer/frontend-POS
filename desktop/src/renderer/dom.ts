/** Tiny helpers to build the screen with real DOM nodes. Text always goes in as text (never as HTML), so nothing from outside can inject markup. */
type Child = Node | string | null | undefined | false;
type Props = { class?: string; text?: string; on?: Record<string, (e: Event) => void> } & Record<string, string | number | boolean | undefined | Record<string, (e: Event) => void>>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k === 'text') el.textContent = String(v);
    else if (k === 'on') for (const [ev, fn] of Object.entries(v as Record<string, (e: Event) => void>)) el.addEventListener(ev, fn);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const kid of kids) if (kid) el.append(kid);
  return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** A QR code as an SVG, drawn from the matrix of dark squares. */
export function qrSvg(matrix: boolean[][], size: number, label: string): SVGElement {
  const quiet = 3;
  const n = matrix.length + quiet * 2;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${n} ${n}`);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  const bg = document.createElementNS(SVG_NS, 'rect');
  bg.setAttribute('width', String(n)); bg.setAttribute('height', String(n)); bg.setAttribute('fill', '#ffffff');
  svg.append(bg);
  const path = document.createElementNS(SVG_NS, 'path');
  let d = '';
  matrix.forEach((row, y) => row.forEach((dark, x) => { if (dark) d += `M${x + quiet} ${y + quiet}h1v1h-1z`; }));
  path.setAttribute('d', d); path.setAttribute('fill', '#0f2a22');
  svg.append(path);
  return svg;
}

/** Small line icons (24x24 grid). Drawn from path text, so nothing is ever parsed as HTML. */
const ICONS: Record<string, string> = {
  qr: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v3M14 20h3M20 20h1',
  keyboard: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  back: 'M15 5l-7 7 7 7',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-6 8-6s8 2 8 6',
  switch: 'M7 7h11l-3-3M17 17H6l3 3',
  store: 'M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6',
  pin: 'M12 21s-7-6-7-11a7 7 0 0114 0c0 5-7 11-7 11zM12 12a2 2 0 100-4 2 2 0 000 4z',
  screen: 'M3 5h18v11H3zM8 20h8M12 16v4',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
  pause: 'M8 5v14M16 5v14',
  wifioff: 'M3 3l18 18M8.5 8.5A11 11 0 003 12M12 18h.01M16.5 11A8 8 0 0012 9',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3',
  printer: 'M7 8V3h10v5M7 17H4v-7h16v7h-3M7 14h10v7H7zM16 11h.01',
  refresh: 'M20 12a8 8 0 11-2.3-5.7M20 4v5h-5',
  drawer: 'M3 14h18v6H3zM5 14l2-6h10l2 6M10 17h4',
  alert: 'M12 3l10 18H2zM12 10v5M12 18h.01',
};
export function icon(name: keyof typeof ICONS | string, size = 22): SVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', String(size)); svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path'); p.setAttribute('d', ICONS[name] ?? ''); svg.append(p);
  return svg;
}
