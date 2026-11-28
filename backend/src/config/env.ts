import 'dotenv/config';
import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGINS: z.string().default('http://localhost:8081'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DATABASE_SSL: bool,
  AUTH_MODE: z.enum(['local', 'supabase']).default('local'),
  OWNER_EMAIL: z
    .string()
    .optional()
    .transform((v) => (v ? v.trim().toLowerCase() : '')),
  APP_JWT_SECRET: z.string().default(''),
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().min(5).max(1440).default(60),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(60),
  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_JWT_SECRET: z.string().optional().default(''),
  GROQ_API_KEY: z.string().optional().default(''),
  GEMINI_API_KEY: z.string().optional().default(''),
  GROQ_MODEL: z.string().default('openai/gpt-oss-120b'),
  GROQ_FAST_MODEL: z.string().default('openai/gpt-oss-20b'),
  /** One model or a comma-separated list tried in order when a model is overloaded (503/429) or slow. */
  GEMINI_MODEL: z.string().default('gemini-3.8-flash,gemini-3.1-flash-lite'),
  /** Time budget per Gemini model before moving to the next one in GEMINI_MODEL (the last model gets AI_TIMEOUT_MS). */
  GEMINI_MODEL_TIMEOUT_MS: z.coerce.number().int().min(5000).max(300000).default(45000),
  /** 'openai' = Gemini's OpenAI-compatible endpoint (key as Bearer token); 'native' = generateContent with x-goog-api-key. */
  GEMINI_API_STYLE: z.enum(['openai', 'native']).default('openai'),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300000).default(120000),
  AI_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  RATE_LIMIT_GENERAL_PER_15MIN: z.coerce.number().int().min(10).default(600),
  RATE_LIMIT_AUTH_PER_15MIN: z.coerce.number().int().min(3).default(30),
  RATE_LIMIT_AI_PER_MINUTE: z.coerce.number().int().min(1).default(20),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  const env = parsed.data;
  if (env.AUTH_MODE === 'local' && env.APP_JWT_SECRET.length < 32) {
    throw new Error('APP_JWT_SECRET must be at least 32 characters when AUTH_MODE=local');
  }
  if (env.AUTH_MODE === 'supabase' && (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY)) {
    throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY are required when AUTH_MODE=supabase');
  }
  return env;
}
