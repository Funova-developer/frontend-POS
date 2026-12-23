import type { SealedStore } from './store.ts';

/**
 * What the counter needs to take orders without the internet: the menu, taxes, floors and tables, outlet settings, printers, kitchen setup and
 * the open orders, as the server last sent them. The server stays the owner of all of it; this is a sealed copy. Each part is its own
 * file, so a damaged part costs one download, not everything.
 */
export const SECTIONS = ['menu', 'tax', 'floors', 'settings', 'printing', 'kds', 'tills'] as const;
export type Section = typeof SECTIONS[number];

export interface DataSummary { menuItems: number; categories: number; tables: number; openOrders: number; printers: number; updatedAt: string | null; complete: boolean }

type Meta = { updatedAt: string | null; have: Section[]; sectionAt: Partial<Record<Section, string>> };
type OrderRow = { id: string; status?: string; updated_at?: string; [k: string]: unknown };
const CLOSED = new Set(['closed', 'paid', 'settled', 'cancelled', 'void', 'billed']);
const DAY = 86_400_000;

export class ReferenceData {
  private meta: Meta = { updatedAt: null, have: [], sectionAt: {} };
  private cache = new Map<string, unknown>();
  private orders: Record<string, OrderRow> = {};
  constructor(private readonly store: SealedStore, private readonly now: () => number = Date.now) {}

  async load() {
    try { const raw = await this.store.read('ref-meta'); if (raw) this.meta = { updatedAt: null, have: [], sectionAt: {}, ...JSON.parse(raw) }; } catch { /* start empty */ }
    // A section that was recorded but whose file is gone or damaged is simply "not downloaded".
    const have: Section[] = [];
    for (const s of SECTIONS) { try { const raw = await this.store.read(`ref-${s}`); if (raw !== null) { this.cache.set(s, JSON.parse(raw)); have.push(s); } } catch { /* damaged */ } }
    this.meta.have = have;
    try { const raw = await this.store.read('ref-orders'); if (raw) this.orders = JSON.parse(raw); } catch { this.orders = {}; }
  }

  /** True when the first full download has happened: only then can the counter take orders without the internet. */
  isComplete() { return SECTIONS.every((s) => this.meta.have.includes(s)); }
  has(section: Section) { return this.meta.have.includes(section); }
  get(section: Section): unknown { return this.cache.get(section) ?? null; }
  missing(): Section[] { return SECTIONS.filter((s) => !this.meta.have.includes(s)); }
  openOrder(id: string) { return this.orders[id] ?? null; }
  openOrders(): OrderRow[] { return Object.values(this.orders).filter((o) => !CLOSED.has(String(o.status ?? ''))); }

  /** Saves what a bootstrap (or a partial one) brought. `orders` replaces the open orders, because bootstrap lists exactly the running ones. */
  async applyBootstrap(boot: Record<string, unknown>) {
    const at = new Date(this.now()).toISOString();
    for (const s of SECTIONS) {
      if (boot[s] === undefined) continue;
      await this.store.write(`ref-${s}`, JSON.stringify(boot[s]));
      this.cache.set(s, boot[s]);
      if (!this.meta.have.includes(s)) this.meta.have.push(s);
      this.meta.sectionAt[s] = at;
    }
    if (Array.isArray(boot.orders)) {
      const next: Record<string, OrderRow> = {};
      for (const o of boot.orders as OrderRow[]) if (o && typeof o.id === 'string') next[o.id] = o;
      this.orders = next;
      await this.store.write('ref-orders', JSON.stringify(this.orders));
    }
    this.meta.updatedAt = at;
    await this.store.write('ref-meta', JSON.stringify(this.meta));
  }

  /** Orders that changed on the server (from a pull). Finished orders are kept for a day and a half, then dropped. */
  async applyOrders(orders: unknown[]) {
    let changed = false;
    for (const o of orders as OrderRow[]) { if (o && typeof o.id === 'string') { this.orders[o.id] = o; changed = true; } }
    const cutoff = this.now() - 1.5 * DAY;
    for (const [id, o] of Object.entries(this.orders)) {
      if (CLOSED.has(String(o.status ?? '')) && new Date(String(o.updated_at ?? 0)).getTime() < cutoff) { delete this.orders[id]; changed = true; }
    }
    if (changed) await this.store.write('ref-orders', JSON.stringify(this.orders));
  }

  summary(): DataSummary {
    const arr = (v: unknown) => (Array.isArray(v) ? v : []);
    const menu = (this.cache.get('menu') ?? {}) as { items?: unknown; categories?: unknown };
    const floors = arr(this.cache.get('floors')) as Array<{ tables?: unknown[] }>;
    const printing = (this.cache.get('printing') ?? {}) as { printers?: unknown };
    return {
      menuItems: arr(menu.items).length, categories: arr(menu.categories).length,
      tables: floors.reduce((n, f) => n + arr(f?.tables).length, 0),
      openOrders: this.openOrders().length, printers: arr(printing.printers).length,
      updatedAt: this.meta.updatedAt, complete: this.isComplete(),
    };
  }

  async clear() { this.meta = { updatedAt: null, have: [], sectionAt: {} }; this.cache.clear(); this.orders = {}; for (const s of SECTIONS) await this.store.remove(`ref-${s}`); await this.store.remove('ref-orders'); await this.store.remove('ref-meta'); }
}
