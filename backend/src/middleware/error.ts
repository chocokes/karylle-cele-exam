import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AiProviderError } from '../services/ai-errors';
import { AiOutputError } from '../services/ai-provider.service';
import { HttpError } from '../utils/http-error';
import { scrubSecrets, type Logger } from '../utils/logger';

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({ error: { code: 'not_found', message: `No route for ${req.method} ${req.path}` } });
}

export function errorHandler(log: Logger) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return (err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    }
    if (err instanceof ZodError) {
      return res.status(400).json({ error: { code: 'bad_request', message: 'Validation failed', details: err.issues.slice(0, 20) } });
    }
    if (err instanceof AiProviderError) {
      const status = err.code === 'not_configured' ? 503 : err.code === 'rate_limited' ? 429 : 502;
      const message =
        err.code === 'not_configured'
          ? 'AI is not configured on the server. Add GROQ_API_KEY and/or GEMINI_API_KEY to backend/.env.'
          : 'The AI provider is temporarily unavailable. Please try again shortly.';
      log.warn({ requestId: req.requestId, provider: err.provider, code: err.code, msg: scrubSecrets(err.message) }, 'AI provider error');
      return res.status(status).json({ error: { code: `ai_${err.code}`, message, provider: err.provider } });
    }
    if (err instanceof AiOutputError) {
      log.warn({ requestId: req.requestId, provider: err.provider }, 'AI output failed validation');
      return res.status(502).json({ error: { code: 'ai_invalid_output', message: 'The AI response could not be validated. Please retry.' } });
    }
    if ((err as any)?.type === 'entity.too.large') {
      return res.status(413).json({ error: { code: 'payload_too_large', message: 'Request body too large' } });
    }
    if ((err as any)?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'bad_json', message: 'Malformed JSON body' } });
    }
    log.error({ requestId: req.requestId, err: scrubSecrets(String((err as Error)?.stack ?? err)) }, 'unhandled error');
    return res.status(500).json({ error: { code: 'internal', message: 'Internal server error', requestId: req.requestId } });
  };
}
