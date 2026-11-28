import pg from 'pg';
import request from 'supertest';
import { createApp } from '../src/app';
import { loadEnv } from '../src/config/env';
import { createContext, type AppContext } from '../src/context';
import { runMigrations } from '../src/db/migrator';
import { seedDatabase } from '../src/db/seeder';
import type { FetchLike } from '../src/services/ai-errors';
import { createLogger } from '../src/utils/logger';

export const TEST_DB_URL = process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/karylle_test';

export async function resetDatabase(): Promise<pg.Pool> {
  const pool = new pg.Pool({ connectionString: TEST_DB_URL, max: 5 });
  await pool.query('drop schema if exists public cascade; create schema public; drop schema if exists auth cascade;');
  await pool.query('grant usage on schema public to public');
  await runMigrations(pool);
  await seedDatabase(pool);
  return pool;
}

/** Programmable fake for provider HTTP endpoints. */
export class FakeProvider {
  calls: { url: string; body: any; headers: Record<string, string> }[] = [];
  private handlers: ((body: any) => Response | Promise<Response>)[] = [];
  fallbackHandler: ((body: any) => Response | Promise<Response>) | null = null;

  enqueue(...h: ((body: any) => Response | Promise<Response>)[]) {
    this.handlers.push(...h);
    return this;
  }

  fetch: FetchLike = async (url, init) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    const headers = Object.fromEntries(Object.entries((init?.headers as Record<string, string>) ?? {}));
    this.calls.push({ url, body, headers });
    const h = this.handlers.shift() ?? this.fallbackHandler;
    if (!h) return new Response(JSON.stringify({ error: { message: 'no fake handler' } }), { status: 500 });
    return h(body);
  };
}

export const groqJson = (content: unknown, finish = 'stop') =>
  new Response(
    JSON.stringify({
      model: 'llama-test',
      choices: [{ message: { role: 'assistant', content: typeof content === 'string' ? content : JSON.stringify(content) }, finish_reason: finish }],
      usage: { prompt_tokens: 100, completion_tokens: 200 },
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );

export const geminiJson = (content: unknown) =>
  new Response(
    JSON.stringify({
      modelVersion: 'gemini-test',
      candidates: [{ content: { parts: [{ text: typeof content === 'string' ? content : JSON.stringify(content) }] }, finishReason: 'STOP' }],
      usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 80 },
    }),
    { status: 200 },
  );

export const geminiOpenAiJson = (content: unknown) =>
  new Response(
    JSON.stringify({
      model: 'gemini-test',
      choices: [{ message: { role: 'assistant', content: typeof content === 'string' ? content : JSON.stringify(content) }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 40, completion_tokens: 20 },
    }),
    { status: 200 },
  );

export const httpError = (status: number, message = 'error') => new Response(JSON.stringify({ error: { message } }), { status });

export interface TestApp {
  ctx: AppContext;
  app: ReturnType<typeof createApp>;
  groq: FakeProvider;
  gemini: FakeProvider;
  pool: pg.Pool;
}

export function buildTestApp(pool: pg.Pool, envOverrides: Record<string, string> = {}): TestApp {
  const env = loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: TEST_DB_URL,
    AUTH_MODE: 'local',
    APP_JWT_SECRET: 'test-secret-test-secret-test-secret-1234',
    GROQ_API_KEY: 'gsk_testkey_abcdefghijklmnop',
    GEMINI_API_KEY: 'AIzaTestKey_abcdefghijklmnop',
    AI_MAX_RETRIES: '1',
    GEMINI_API_STYLE: 'native',
    RATE_LIMIT_AI_PER_MINUTE: '1000',
    RATE_LIMIT_AUTH_PER_15MIN: '1000',
    LOG_LEVEL: 'silent',
    ...envOverrides,
  });
  const groq = new FakeProvider();
  const gemini = new FakeProvider();
  const ctx = createContext(env, { db: pool, groqFetch: groq.fetch, geminiFetch: gemini.fetch, logger: createLogger('silent') });
  return { ctx, app: createApp(ctx), groq, gemini, pool };
}

export async function registerUser(app: TestApp['app'], email = 'owner@example.com', password = 'password123', displayName = 'Owner') {
  const res = await request(app).post('/api/auth/register').send({ email, password, displayName });
  if (res.status !== 201) throw new Error(`register failed ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as { accessToken: string; refreshToken: string; user: { id: string } };
}
