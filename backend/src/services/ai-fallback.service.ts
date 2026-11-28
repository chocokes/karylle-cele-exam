import type { AiProviderName } from '../config/ai.config';
import { AiProviderError } from './ai-errors';

export interface RetryOptions {
  retries: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Retries transient provider errors with exponential backoff and jitter. */
export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions): Promise<T> {
  const sleep = opts.sleep ?? defaultSleep;
  const base = opts.baseDelayMs ?? 600;
  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      const retryable = err instanceof AiProviderError && err.retryable;
      if (!retryable || attempt >= opts.retries) throw err;
      const delay = base * 2 ** attempt + Math.floor(Math.random() * base);
      attempt++;
      await sleep(delay);
    }
  }
}

export interface FallbackOutcome<T> {
  value: T;
  provider: AiProviderName;
  fallbackUsed: boolean;
  errors: AiProviderError[];
}

/**
 * Runs `call` on the primary provider (with retries). When it fails with an error that makes switching sensible
 * (unavailable, rate-limited, not configured, …) and a fallback provider is allowed for the task, it runs on the fallback.
 */
export async function runWithFallback<T>(
  primary: AiProviderName,
  fallback: AiProviderName | null,
  call: (provider: AiProviderName) => Promise<T>,
  opts: RetryOptions,
): Promise<FallbackOutcome<T>> {
  const errors: AiProviderError[] = [];
  try {
    const value = await withRetry(() => call(primary), opts);
    return { value, provider: primary, fallbackUsed: false, errors };
  } catch (err) {
    if (!(err instanceof AiProviderError)) throw err;
    errors.push(err);
    if (!fallback || !err.fallbackEligible) throw err;
  }
  try {
    const value = await withRetry(() => call(fallback), opts);
    return { value, provider: fallback, fallbackUsed: true, errors };
  } catch (err) {
    if (err instanceof AiProviderError) errors.push(err);
    throw err;
  }
}
