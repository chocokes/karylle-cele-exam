import type { z } from 'zod';
import { AI_ROUTES, type AiConfig, type AiProviderName, type AiTask } from '../config/ai.config';
import type { Db } from '../db/pool';
import type { Logger } from '../utils/logger';
import { scrubSecrets } from '../utils/logger';
import { AiProviderError, type ChatMessage, type ChatProvider } from './ai-errors';
import { runWithFallback } from './ai-fallback.service';

export interface AiCallResult {
  text: string;
  provider: AiProviderName;
  model: string;
  fallbackUsed: boolean;
  latencyMs: number;
}

export interface AiJsonResult<T> extends Omit<AiCallResult, 'text'> {
  data: T;
}

export class AiOutputError extends Error {
  constructor(
    message: string,
    public provider: AiProviderName,
    public raw: string,
  ) {
    super(message);
  }
}

/** Extracts a JSON object from model output that may contain code fences or prose. */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    /* fall through */
  }
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenced) {
    try {
      return JSON.parse(fenced[1]);
    } catch {
      /* fall through */
    }
  }
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
  throw new Error('No JSON object found in model output');
}

/**
 * Unified AI entry point: chooses the provider per task (Groq primary, Gemini verification/fallback),
 * retries transient failures, validates JSON output with zod and records usage in ai_usage_logs.
 */
export class AiProviderService {
  private providers: Record<AiProviderName, ChatProvider>;

  constructor(
    private cfg: AiConfig,
    groq: ChatProvider,
    gemini: ChatProvider,
    private db: Db | null,
    private log?: Logger,
  ) {
    this.providers = { groq, gemini };
  }

  status() {
    return {
      groq: { configured: this.providers.groq.isConfigured(), model: this.cfg.groq.model },
      gemini: { configured: this.providers.gemini.isConfigured(), model: this.cfg.gemini.model },
    };
  }

  isAvailable(task: AiTask): boolean {
    const r = AI_ROUTES[task];
    return this.providers[r.primary].isConfigured() || (!!r.fallback && this.providers[r.fallback].isConfigured());
  }

  async complete(task: AiTask, messages: ChatMessage[], userId: string | null, overrides: { json?: boolean; maxTokens?: number; temperature?: number } = {}): Promise<AiCallResult> {
    const route = AI_ROUTES[task];
    const json = overrides.json ?? route.json;
    const started = Date.now();
    const fallback = route.fallback && this.providers[route.fallback].isConfigured() ? route.fallback : null;
    const primary = !this.providers[route.primary].isConfigured() && fallback ? fallback : route.primary;
    let lastProvider: AiProviderName = primary;
    try {
      const outcome = await runWithFallback(
        primary,
        primary === fallback ? null : fallback,
        async (p) => {
          lastProvider = p;
          const t0 = Date.now();
          try {
            const r = await this.providers[p].complete({
              messages,
              json,
              temperature: overrides.temperature ?? route.temperature,
              maxTokens: overrides.maxTokens ?? route.maxTokens,
            });
            await this.logUsage({ userId, task, provider: p, model: r.model, success: true, fallbackUsed: p !== route.primary, latencyMs: Date.now() - t0, promptTokens: r.promptTokens, completionTokens: r.completionTokens });
            return r;
          } catch (err) {
            const code = err instanceof AiProviderError ? err.code : 'unknown';
            await this.logUsage({ userId, task, provider: p, model: p === 'groq' ? this.cfg.groq.model : this.cfg.gemini.model, success: false, fallbackUsed: p !== route.primary, latencyMs: Date.now() - t0, errorCode: code });
            throw err;
          }
        },
        { retries: this.cfg.maxRetries },
      );
      return {
        text: outcome.value.text,
        provider: outcome.provider,
        model: outcome.value.model,
        fallbackUsed: outcome.provider !== route.primary,
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      this.log?.warn({ task, provider: lastProvider, err: scrubSecrets((err as Error).message) }, 'AI call failed');
      throw err;
    }
  }

  /** JSON task with schema validation; one corrective retry when the output does not validate. */
  async completeJson<S extends z.ZodTypeAny>(task: AiTask, messages: ChatMessage[], schema: S, userId: string | null, overrides: { maxTokens?: number; temperature?: number } = {}): Promise<AiJsonResult<z.infer<S>>> {
    let convo = messages;
    let last: AiCallResult | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      last = await this.complete(task, convo, userId, { ...overrides, json: true });
      let parsed: unknown;
      let problem: string;
      try {
        parsed = extractJson(last.text);
        const res = schema.safeParse(parsed);
        if (res.success) {
          const { text: _t, ...meta } = last;
          return { ...meta, data: res.data };
        }
        problem = res.error.issues
          .slice(0, 12)
          .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
          .join('; ');
      } catch (e) {
        problem = (e as Error).message;
      }
      convo = [
        ...messages,
        { role: 'assistant', content: last.text.slice(0, 12000) },
        { role: 'user', content: `Your previous output did not match the required JSON schema: ${problem}. Return ONLY the corrected JSON object, no prose.` },
      ];
    }
    throw new AiOutputError('AI output failed schema validation', last!.provider, last!.text.slice(0, 2000));
  }

  private async logUsage(e: {
    userId: string | null;
    task: AiTask;
    provider: AiProviderName;
    model: string;
    success: boolean;
    fallbackUsed: boolean;
    latencyMs: number;
    promptTokens?: number | null;
    completionTokens?: number | null;
    errorCode?: string;
  }) {
    if (!this.db) return;
    try {
      await this.db.query(
        `insert into ai_usage_logs (user_id, task, provider, model, success, fallback_used, latency_ms, prompt_tokens, completion_tokens, error_code)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [e.userId, e.task, e.provider, e.model, e.success, e.fallbackUsed, e.latencyMs, e.promptTokens ?? null, e.completionTokens ?? null, e.errorCode ?? null],
      );
    } catch (err) {
      this.log?.warn({ err: (err as Error).message }, 'failed to write ai_usage_logs');
    }
  }
}
