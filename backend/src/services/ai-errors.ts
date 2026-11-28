import type { AiProviderName } from '../config/ai.config';

export class AiProviderError extends Error {
  constructor(
    public provider: AiProviderName,
    public code: 'not_configured' | 'rate_limited' | 'timeout' | 'network' | 'server_error' | 'bad_request' | 'auth' | 'bad_response' | 'truncated' | 'safety',
    message: string,
    public status?: number,
  ) {
    super(message);
  }
  /** Transient errors are retried; they also trigger fallback to the other provider. */
  get retryable(): boolean {
    return this.code === 'rate_limited' || this.code === 'timeout' || this.code === 'network' || this.code === 'server_error';
  }
  /** Errors after which trying the other provider makes sense. */
  get fallbackEligible(): boolean {
    return this.retryable || this.code === 'not_configured' || this.code === 'auth' || this.code === 'truncated';
  }
}

export function classifyHttpStatus(status: number): AiProviderError['code'] {
  if (status === 401 || status === 403) return 'auth';
  if (status === 429) return 'rate_limited';
  if (status >= 500) return 'server_error';
  return 'bad_request';
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface CompletionRequest {
  messages: ChatMessage[];
  temperature: number;
  maxTokens: number;
  json: boolean;
  model?: string;
  /** For reasoning models that support it (Groq gpt-oss): low | medium | high. */
  reasoningEffort?: 'low' | 'medium' | 'high';
}

export interface CompletionResult {
  text: string;
  model: string;
  promptTokens: number | null;
  completionTokens: number | null;
}

export interface ChatProvider {
  readonly name: AiProviderName;
  isConfigured(): boolean;
  complete(req: CompletionRequest): Promise<CompletionResult>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export async function fetchWithTimeout(fetchImpl: FetchLike, url: string, init: RequestInit, timeoutMs: number, provider: AiProviderName): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw new AiProviderError(provider, 'timeout', `${provider} request timed out after ${timeoutMs} ms`);
    throw new AiProviderError(provider, 'network', `${provider} network error: ${(err as Error).message}`);
  } finally {
    clearTimeout(timer);
  }
}
