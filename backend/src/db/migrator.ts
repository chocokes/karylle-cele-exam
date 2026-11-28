import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type pg from 'pg';
import { sha256 } from '../utils/crypto';

export function migrationsDir(): string {
  if (process.env.MIGRATIONS_DIR && existsSync(process.env.MIGRATIONS_DIR)) return process.env.MIGRATIONS_DIR;
  const here = dirname(fileURLToPath(import.meta.url));
  // Works from backend/src/db (tsx) and backend/dist (bundled): walk up to the repository root.
  for (const up of ['../../..', '../..', '..']) {
    const candidate = resolve(here, up, 'database/migrations');
    if (existsSync(candidate)) return candidate;
  }
  throw new Error('database/migrations directory not found (set MIGRATIONS_DIR)');
}

export async function runMigrations(pool: pg.Pool, log: (msg: string) => void = () => undefined): Promise<string[]> {
  await pool.query(
    'create table if not exists schema_migrations (name text primary key, checksum text not null, applied_at timestamptz not null default now())',
  );
  const dir = migrationsDir();
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const applied = new Map<string, string>(
    (await pool.query('select name, checksum from schema_migrations')).rows.map((r) => [r.name, r.checksum]),
  );
  const ran: string[] = [];
  for (const file of files) {
    const sql = readFileSync(join(dir, file), 'utf8');
    const checksum = sha256(sql);
    if (applied.has(file)) {
      if (applied.get(file) !== checksum) throw new Error(`Migration ${file} was modified after being applied`);
      continue;
    }
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query(sql);
      await client.query('insert into schema_migrations (name, checksum) values ($1, $2)', [file, checksum]);
      await client.query('commit');
      ran.push(file);
      log(`applied ${file}`);
    } catch (err) {
      await client.query('rollback');
      throw new Error(`Migration ${file} failed: ${(err as Error).message}`);
    } finally {
      client.release();
    }
  }
  return ran;
}
