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
 * Google Gemini client (Generative Language REST API, generateContent).
 * Used for independent mathematical/quality verification and as the fallback provider.
 */
export class GeminiService implements ChatProvider {
  readonly name = 'gemini' as const;
  constructor(
    private cfg: AiConfig,
    private fetchImpl: FetchLike = fetch,
  ) {}

  isConfigured(): boolean {
    return this.cfg.gemini.apiKey.length > 0;
  }

  async complete(req: CompletionRequest): Promise<CompletionResult> {
    if (!this.isConfigured()) throw new AiProviderError('gemini', 'not_configured', 'GEMINI_API_KEY is not set on the server');
    const model = req.model ?? this.cfg.gemini.model;
    const system = req.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const contents = req.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
    const body: Record<string, unknown> = {
      contents,
      generationConfig: {
        temperature: req.temperature,
        // Thinking models count reasoning tokens against the output budget, so leave generous headroom.
        maxOutputTokens: Math.max(req.maxTokens * 2, 4096),
        responseMimeType: req.json ? 'application/json' : 'text/plain',
      },
    };
    if (system) body.systemInstruction = { parts: [{ text: system }] };
    const url = `${this.cfg.gemini.baseUrl}/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetchWithTimeout(
      this.fetchImpl,
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.cfg.gemini.apiKey },
        body: JSON.stringify(body),
      },
      this.cfg.timeoutMs,
      'gemini',
    );
    const raw = await res.text();
    if (!res.ok) {
      let message = raw.slice(0, 300);
      try {
        message = JSON.parse(raw)?.error?.message ?? message;
      } catch {
        /* not JSON */
      }
      throw new AiProviderError('gemini', classifyHttpStatus(res.status), `Gemini HTTP ${res.status}: ${scrubSecrets(message)}`, res.status);
    }
    let data: any;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new AiProviderError('gemini', 'bad_response', 'Gemini returned a non-JSON response');
    }
    if (data?.promptFeedback?.blockReason) throw new AiProviderError('gemini', 'safety', `Gemini blocked the prompt: ${data.promptFeedback.blockReason}`);
    const cand = data?.candidates?.[0];
    const text = (cand?.content?.parts ?? [])
      .filter((p: any) => typeof p.text === 'string' && !p.thought)
      .map((p: any) => p.text)
      .join('');
    if (cand?.finishReason === 'MAX_TOKENS' && !text) throw new AiProviderError('gemini', 'truncated', 'Gemini output was truncated (max tokens reached)');
    if (cand?.finishReason === 'SAFETY') throw new AiProviderError('gemini', 'safety', 'Gemini stopped for safety reasons');
    if (!text) throw new AiProviderError('gemini', 'bad_response', 'Gemini response had no text');
    return {
      text,
      model: data.modelVersion ?? model,
      promptTokens: data.usageMetadata?.promptTokenCount ?? null,
      completionTokens: data.usageMetadata?.candidatesTokenCount ?? null,
    };
  }
}
