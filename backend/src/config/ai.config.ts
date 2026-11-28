import type { Env } from './env';

/**
 * AI routing. Only two providers are used: Groq (generation, tutoring, explanations) and
 * Google Gemini (independent verification, and fallback for supported tasks when Groq is unavailable).
 * Keys live only in backend environment variables and are never sent to clients.
 */
export type AiProviderName = 'groq' | 'gemini';

export type AiTask =
  | 'question_generation'
  | 'tutor'
  | 'explanation'
  | 'math_verification'
  | 'quality_verification'
  | 'translation';

export interface TaskRoute {
  primary: AiProviderName;
  /** Provider used when the primary is unavailable. `null` = no fallback (e.g. verification must stay independent). */
  fallback: AiProviderName | null;
  temperature: number;
  maxTokens: number;
  json: boolean;
}

export const AI_ROUTES: Record<AiTask, TaskRoute> = {
  question_generation: { primary: 'groq', fallback: 'gemini', temperature: 0.7, maxTokens: 16000, json: true },
  tutor: { primary: 'groq', fallback: 'gemini', temperature: 0.4, maxTokens: 6000, json: false },
  explanation: { primary: 'groq', fallback: 'gemini', temperature: 0.3, maxTokens: 6000, json: true },
  translation: { primary: 'groq', fallback: 'gemini', temperature: 0.2, maxTokens: 2500, json: true },
  // Independent checks are Gemini-only: falling back to Groq would no longer be independent of the generator.
  math_verification: { primary: 'gemini', fallback: null, temperature: 0, maxTokens: 2500, json: true },
  quality_verification: { primary: 'gemini', fallback: null, temperature: 0, maxTokens: 2500, json: true },
};

export interface AiConfig {
  groq: { apiKey: string; model: string; fastModel: string; baseUrl: string };
  gemini: { apiKey: string; model: string; models: string[]; modelTimeoutMs: number; baseUrl: string; apiStyle: 'openai' | 'native' };
  timeoutMs: number;
  maxRetries: number;
}

export function buildAiConfig(env: Env): AiConfig {
  return {
    groq: {
      apiKey: env.GROQ_API_KEY,
      model: env.GROQ_MODEL,
      fastModel: env.GROQ_FAST_MODEL,
      baseUrl: 'https://api.groq.com/openai/v1',
    },
    gemini: {
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL.split(',')[0].trim(),
      models: env.GEMINI_MODEL.split(',').map((m) => m.trim()).filter(Boolean),
      modelTimeoutMs: env.GEMINI_MODEL_TIMEOUT_MS,
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      apiStyle: env.GEMINI_API_STYLE,
    },
    timeoutMs: env.AI_TIMEOUT_MS,
    maxRetries: env.AI_MAX_RETRIES,
  };
}

export function providerConfigured(cfg: AiConfig, p: AiProviderName): boolean {
  return p === 'groq' ? cfg.groq.apiKey.length > 0 : cfg.gemini.apiKey.length > 0;
}
