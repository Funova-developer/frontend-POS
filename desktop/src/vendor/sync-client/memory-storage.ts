import type { Storage } from './types.ts';

/** For tests and for a browser tab that does not need to survive a restart. Real terminals use a file, SQLite or IndexedDB. */
export class MemoryStorage implements Storage {
  data: string | null = null;
  saves = 0;
  async load() { return this.data; }
  async save(state: string) { this.data = state; this.saves++; }
}
