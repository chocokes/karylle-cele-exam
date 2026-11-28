export type Collection =
  | 'questions'
  | 'exams'
  | 'sessions'
  | 'answers'
  | 'attempts'
  | 'bookmarks'
  | 'mistakes'
  | 'favorites'
  | 'profile'
  | 'progress'
  | 'conversations';

export interface StoredDoc {
  collection: Collection;
  id: string;
  json: string;
}

export interface OutboxRow {
  mutationId: string;
  json: string;
  createdAt: string;
}

/** Persistence used by the in-memory store. SQLite on Android/iOS, IndexedDB on the web. */
export interface LocalDb {
  readonly engine: 'sqlite' | 'indexeddb' | 'memory';
  init(): Promise<void>;
  loadAll(): Promise<StoredDoc[]>;
  putDocs(docs: StoredDoc[]): Promise<void>;
  deleteDocs(keys: { collection: Collection; id: string }[]): Promise<void>;
  clearCollections(collections: Collection[]): Promise<void>;
  getMeta(key: string): Promise<string | null>;
  setMeta(key: string, value: string | null): Promise<void>;
  loadOutbox(): Promise<OutboxRow[]>;
  putOutbox(rows: OutboxRow[]): Promise<void>;
  deleteOutbox(ids: string[]): Promise<void>;
}

export class MemoryDb implements LocalDb {
  readonly engine = 'memory' as const;
  private docs = new Map<string, StoredDoc>();
  private meta = new Map<string, string>();
  private outbox = new Map<string, OutboxRow>();
  async init() {}
  async loadAll() {
    return [...this.docs.values()];
  }
  async putDocs(docs: StoredDoc[]) {
    for (const d of docs) this.docs.set(`${d.collection}:${d.id}`, d);
  }
  async deleteDocs(keys: { collection: Collection; id: string }[]) {
    for (const k of keys) this.docs.delete(`${k.collection}:${k.id}`);
  }
  async clearCollections(c: Collection[]) {
    for (const [k, d] of this.docs) if (c.includes(d.collection)) this.docs.delete(k);
  }
  async getMeta(key: string) {
    return this.meta.get(key) ?? null;
  }
  async setMeta(key: string, value: string | null) {
    if (value === null) this.meta.delete(key);
    else this.meta.set(key, value);
  }
  async loadOutbox() {
    return [...this.outbox.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  async putOutbox(rows: OutboxRow[]) {
    for (const r of rows) this.outbox.set(r.mutationId, r);
  }
  async deleteOutbox(ids: string[]) {
    for (const id of ids) this.outbox.delete(id);
  }
}
