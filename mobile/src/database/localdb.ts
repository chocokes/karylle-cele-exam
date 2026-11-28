import * as SQLite from 'expo-sqlite';
import type { Collection, LocalDb, OutboxRow, StoredDoc } from './types';

/** Android / iOS: SQLite database in the app sandbox (works fully offline). */
class SqliteDb implements LocalDb {
  readonly engine = 'sqlite' as const;
  private db: SQLite.SQLiteDatabase | null = null;

  private get conn(): SQLite.SQLiteDatabase {
    if (!this.db) throw new Error('Local database not initialized');
    return this.db;
  }

  async init() {
    if (this.db) return;
    this.db = await SQLite.openDatabaseAsync('karylle-cele.db');
    await this.db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS docs (collection TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (collection, id));
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS outbox (mutation_id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL, created_at TEXT NOT NULL);
    `);
  }

  async loadAll(): Promise<StoredDoc[]> {
    return this.conn.getAllAsync<StoredDoc>('SELECT collection, id, json FROM docs');
  }

  async putDocs(docs: StoredDoc[]) {
    if (!docs.length) return;
    await this.conn.withTransactionAsync(async () => {
      for (const d of docs) {
        await this.conn.runAsync('INSERT OR REPLACE INTO docs (collection, id, json) VALUES (?, ?, ?)', [d.collection, d.id, d.json]);
      }
    });
  }

  async deleteDocs(keys: { collection: Collection; id: string }[]) {
    if (!keys.length) return;
    await this.conn.withTransactionAsync(async () => {
      for (const k of keys) await this.conn.runAsync('DELETE FROM docs WHERE collection = ? AND id = ?', [k.collection, k.id]);
    });
  }

  async clearCollections(collections: Collection[]) {
    for (const c of collections) await this.conn.runAsync('DELETE FROM docs WHERE collection = ?', [c]);
  }

  async getMeta(key: string) {
    const row = await this.conn.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key]);
    return row?.value ?? null;
  }

  async setMeta(key: string, value: string | null) {
    if (value === null) await this.conn.runAsync('DELETE FROM meta WHERE key = ?', [key]);
    else await this.conn.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [key, value]);
  }

  async loadOutbox(): Promise<OutboxRow[]> {
    const rows = await this.conn.getAllAsync<{ mutation_id: string; json: string; created_at: string }>('SELECT mutation_id, json, created_at FROM outbox ORDER BY created_at');
    return rows.map((r) => ({ mutationId: r.mutation_id, json: r.json, createdAt: r.created_at }));
  }

  async putOutbox(rows: OutboxRow[]) {
    if (!rows.length) return;
    await this.conn.withTransactionAsync(async () => {
      for (const r of rows) await this.conn.runAsync('INSERT OR REPLACE INTO outbox (mutation_id, json, created_at) VALUES (?, ?, ?)', [r.mutationId, r.json, r.createdAt]);
    });
  }

  async deleteOutbox(ids: string[]) {
    if (!ids.length) return;
    await this.conn.withTransactionAsync(async () => {
      for (const id of ids) await this.conn.runAsync('DELETE FROM outbox WHERE mutation_id = ?', [id]);
    });
  }
}

export function createLocalDb(): LocalDb {
  return new SqliteDb();
}
