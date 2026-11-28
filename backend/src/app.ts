import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import type { AppContext } from './context';
import { errorHandler, notFoundHandler } from './middleware/error';
import { createRateLimiters } from './middleware/rate-limit';
import { requestId } from './middleware/request-id';
import { buildRouter } from './routes';

export function createApp(ctx: AppContext) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(requestId);
  app.use(helmet());
  const origins = ctx.env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || origins.includes('*') || origins.includes(origin)),
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-Device-Id'],
      exposedHeaders: ['X-Request-Id', 'Content-Disposition'],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use('/api', createRateLimiters(ctx.env).general);
  app.use('/api', buildRouter(ctx));
  app.get('/', (_req, res) => res.json({ name: 'Karylle CELE Exam API', docs: '/api/health' }));
  app.use(notFoundHandler);
  app.use(errorHandler(ctx.log));
  return app;
}
