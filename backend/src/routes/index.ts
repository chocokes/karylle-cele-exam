import { Router, type RequestHandler } from 'express';
import type { AppContext } from '../context';
import { aiController } from '../controllers/ai.controller';
import { authController } from '../controllers/auth.controller';
import { metaController } from '../controllers/meta.controller';
import { questionsController } from '../controllers/questions.controller';
import { reportsController } from '../controllers/reports.controller';
import { syncController } from '../controllers/sync.controller';
import { tutorController } from '../controllers/tutor.controller';
import { requireAuth } from '../middleware/auth';
import { createRateLimiters } from '../middleware/rate-limit';

export function buildRouter(ctx: AppContext): Router {
  const r = Router();
  const limit = createRateLimiters(ctx.env);
  const auth = requireAuth(ctx.auth);
  const ai = [auth, limit.ai] as RequestHandler[];

  const meta = metaController(ctx);
  r.get('/health', meta.health);
  r.get('/blueprint', meta.blueprint);

  const a = authController(ctx);
  r.get('/auth/config', a.config);
  r.post('/auth/register', limit.auth, a.register);
  r.post('/auth/login', limit.auth, a.login);
  r.post('/auth/refresh', limit.auth, a.refresh);
  r.post('/auth/logout', a.logout);
  r.get('/auth/me', auth, a.me);

  const q = questionsController(ctx);
  r.get('/questions', auth, q.list);
  r.get('/questions/download', auth, q.download);
  r.get('/questions/:id', auth, q.get);
  r.get('/questions/:id/validation-logs', auth, q.validationLogs);
  r.post('/questions/:id/review', auth, q.review);

  const c = aiController(ctx);
  r.get('/ai/status', auth, c.status);
  r.get('/ai/usage', auth, c.usage);
  r.post('/ai/generate', ...ai, c.generate);
  r.post('/ai/verify/:id', ...ai, c.verify);
  r.post('/ai/explain', ...ai, c.explain);
  r.post('/ai/similar', ...ai, c.similar);

  const t = tutorController(ctx);
  r.get('/tutor/conversations', auth, t.list);
  r.get('/tutor/conversations/:id', auth, t.get);
  r.delete('/tutor/conversations/:id', auth, t.remove);
  r.post('/tutor/messages', ...ai, t.send);

  const s = syncController(ctx);
  r.post('/sync/push', auth, s.push);
  r.get('/sync/pull', auth, s.pull);
  r.get('/sync/status', auth, s.status);

  const rep = reportsController(ctx);
  r.get('/reports/exams/:examId/summary.pdf', auth, rep.examSummary);
  r.get('/reports/exams/:examId/answers.pdf', auth, rep.answerReview);

  r.get('/analytics/summary', auth, meta.analytics);
  return r;
}
