import { loadEnv } from '../config/env';
import { createPool } from './pool';
import { seedDatabase } from './seeder';

const env = loadEnv();
const pool = createPool(env.DATABASE_URL, env.DATABASE_SSL);
seedDatabase(pool, (m) => console.log(m))
  .then(() => console.log('Seed complete.'))
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
