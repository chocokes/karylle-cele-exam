import type { AiConfig } from '../config/ai.config';
import { scrubSecrets } from '../utils/logger';
import {
  AiProviderError,
  classifyHttpStatus,
  fetchWithTimeout,
  type ChatProvider,
  type CompletionRequest,
  type CompletionResult,
  type FetchLike,
} from './ai-errors';

/**
 * Groq chat-completions client (OpenAI-compatible REST endpoint hosted by Groq).
 * Primary provider for question generation, tutoring and explanations.
 */
export class GroqService implements ChatProvider {
  readonly name = 'groq' as const;
  constructor(
    private cfg: AiConfig,
    private fetchImpl: FetchLike = fetch,
  ) {}

  isConfigured(): boolean {
    return this.cfg.groq.apiKey.length > 0;
  }

  async complete(req: CompletionRequest): Promise<CompletionResult> {
    if (!this.isConfigured()) throw new AiProviderError('groq', 'not_configured', 'GROQ_API_KEY is not set on the server');
    const model = req.model ?? this.cfg.groq.model;
    const body: Record<string, unknown> = {
      model,
      messages: req.messages,
      temperature: req.temperature,
      max_tokens: req.maxTokens,
    };
    if (req.json) body.response_format = { type: 'json_object' };
    if (req.reasoningEffort && /gpt-oss/.test(model)) body.reasoning_effort = req.reasoningEffort;
    const res = await fetchWithTimeout(
      this.fetchImpl,
      `${this.cfg.groq.baseUrl}/chat/completions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.cfg.groq.apiKey}` },
        body: JSON.stringify(body),
      },
      this.cfg.timeoutMs,
      'groq',
    );
    const raw = await res.text();
    if (!res.ok) {
      let message = raw.slice(0, 300);
      let failedGeneration: string | null = null;
      try {
        const err = JSON.parse(raw)?.error;
        message = err?.message ?? message;
        failedGeneration = typeof err?.failed_generation === 'string' ? err.failed_generation : null;
      } catch {
        /* not JSON */
      }
      // Groq's JSON mode rejects output that is not strictly valid JSON (usually LaTeX backslashes such as \frac).
      // The attempted output is returned; hand it to the caller, which repairs and schema-validates it.
      if (res.status === 400 && req.json && failedGeneration) {
        return { text: failedGeneration, model, promptTokens: null, completionTokens: null };
      }
      if (res.status === 400 && req.json && failedGeneration === '') {
        // Empty attempt = the reasoning budget was used up before any JSON was written.
        throw new AiProviderError('groq', 'truncated', 'Groq JSON output was empty (token budget exhausted)', 400);
      }
      throw new AiProviderError('groq', classifyHttpStatus(res.status), `Groq HTTP ${res.status}: ${scrubSecrets(message)}`, res.status);
    }
    let data: any;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new AiProviderError('groq', 'bad_response', 'Groq returned a non-JSON response');
    }
    const choice = data?.choices?.[0];
    const text: string | undefined = choice?.message?.content;
    if (!text) throw new AiProviderError('groq', 'bad_response', 'Groq response had no content');
    if (choice.finish_reason === 'length') throw new AiProviderError('groq', 'truncated', 'Groq output was truncated (max tokens reached)');
    return {
      text,
      model: data.model ?? model,
      promptTokens: data.usage?.prompt_tokens ?? null,
      completionTokens: data.usage?.completion_tokens ?? null,
    };
  }
}
