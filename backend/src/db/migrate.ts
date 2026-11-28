import { loadEnv } from '../config/env';
import { createPool } from './pool';
import { runMigrations } from './migrator';

const env = loadEnv();
const pool = createPool(env.DATABASE_URL, env.DATABASE_SSL);
runMigrations(pool, (m) => console.log(m))
  .then((ran) => console.log(ran.length ? `Done (${ran.length} applied).` : 'Database is up to date.'))
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
