import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { Env } from '../config/env';

const key = (req: Request) => (req.user ? `u:${req.user.id}` : `ip:${ipKeyGenerator(req.ip ?? '0.0.0.0')}`);
const handler = (message: string) => (_req: Request, res: any) =>
  res.status(429).json({ error: { code: 'rate_limited', message } });

export function createRateLimiters(env: Env) {
  const common = { standardHeaders: 'draft-7' as const, legacyHeaders: false, keyGenerator: key };
  return {
    general: rateLimit({ ...common, windowMs: 15 * 60_000, limit: env.RATE_LIMIT_GENERAL_PER_15MIN, handler: handler('Too many requests. Please slow down.') }),
    auth: rateLimit({ ...common, windowMs: 15 * 60_000, limit: env.RATE_LIMIT_AUTH_PER_15MIN, handler: handler('Too many sign-in attempts. Try again in a few minutes.') }),
    ai: rateLimit({ ...common, windowMs: 60_000, limit: env.RATE_LIMIT_AI_PER_MINUTE, handler: handler('AI request limit reached. Please wait a minute.') }),
  };
}
