import { MemoryDb, type Collection, type LocalDb, type OutboxRow, type StoredDoc } from './types';

/** Browsers: IndexedDB (persists across refreshes and works offline). Falls back to memory if unavailable. */
class IndexedDb implements LocalDb {
  readonly engine = 'indexeddb' as const;
  private db: IDBDatabase | null = null;

  init(): Promise<void> {
    if (this.db) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('karylle-cele', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs', { keyPath: ['collection', 'id'] });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
        if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'mutationId' });
      };
      req.onsuccess = () => {
        this.db = req.result;
        resolve();
      };
      req.onerror = () => reject(req.error);
    });
  }

  private tx(stores: string[], mode: IDBTransactionMode) {
    if (!this.db) throw new Error('Local database not initialized');
    return this.db.transaction(stores, mode);
  }

  private done(tx: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  private all<T>(store: string): Promise<T[]> {
    return new Promise((resolve, reject) => {
      const req = this.tx([store], 'readonly').objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result as T[]);
      req.onerror = () => reject(req.error);
    });
  }

  loadAll(): Promise<StoredDoc[]> {
    return this.all<StoredDoc>('docs');
  }

  async putDocs(docs: StoredDoc[]) {
    if (!docs.length) return;
    const tx = this.tx(['docs'], 'readwrite');
    const s = tx.objectStore('docs');
    for (const d of docs) s.put(d);
    await this.done(tx);
  }

  async deleteDocs(keys: { collection: Collection; id: string }[]) {
    if (!keys.length) return;
    const tx = this.tx(['docs'], 'readwrite');
    const s = tx.objectStore('docs');
    for (const k of keys) s.delete([k.collection, k.id]);
    await this.done(tx);
  }

  async clearCollections(collections: Collection[]) {
    const docs = await this.loadAll();
    await this.deleteDocs(docs.filter((d) => collections.includes(d.collection)));
  }

  getMeta(key: string): Promise<string | null> {
    return new Promise((resolve, reject) => {
      const req = this.tx(['meta'], 'readonly').objectStore('meta').get(key);
      req.onsuccess = () => resolve((req.result as string | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  }

  async setMeta(key: string, value: string | null) {
    const tx = this.tx(['meta'], 'readwrite');
    if (value === null) tx.objectStore('meta').delete(key);
    else tx.objectStore('meta').put(value, key);
    await this.done(tx);
  }

  async loadOutbox(): Promise<OutboxRow[]> {
    const rows = await this.all<OutboxRow>('outbox');
    return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async putOutbox(rows: OutboxRow[]) {
    if (!rows.length) return;
    const tx = this.tx(['outbox'], 'readwrite');
    for (const r of rows) tx.objectStore('outbox').put(r);
    await this.done(tx);
  }

  async deleteOutbox(ids: string[]) {
    if (!ids.length) return;
    const tx = this.tx(['outbox'], 'readwrite');
    for (const id of ids) tx.objectStore('outbox').delete(id);
    await this.done(tx);
  }
}

export function createLocalDb(): LocalDb {
  if (typeof indexedDB === 'undefined') return new MemoryDb();
  return new IndexedDb();
}
