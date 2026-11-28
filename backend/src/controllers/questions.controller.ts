import type { Request, Response } from 'express';
import { SubjectCodeSchema } from '@karylle/shared';
import { z } from 'zod';
import type { AppContext } from '../context';
import { getQuestion, listQuestions, updateValidation } from '../db/question-repo';
import { notFound } from '../utils/http-error';
import { QuestionListQuery, ReviewBody, UuidParam, parse } from '../validators';

export const questionsController = (ctx: AppContext) => ({
  list: async (req: Request, res: Response) => {
    const q = parse(QuestionListQuery, req.query);
    res.json(await listQuestions(ctx.db, req.user!.id, q));
  },
  get: async (req: Request, res: Response) => {
    const { id } = parse(UuidParam, req.params);
    const q = await getQuestion(ctx.db, id, req.user!.id);
    if (!q) throw notFound('Question not found');
    res.json(q);
  },
  /** Offline download of a full question bank (paged). */
  download: async (req: Request, res: Response) => {
    const p = parse(z.object({ subject: SubjectCodeSchema.optional(), offset: z.coerce.number().int().min(0).default(0) }), req.query);
    const page = await listQuestions(ctx.db, req.user!.id, { subject: p.subject, limit: 500, offset: p.offset });
    res.json({ ...page, nextOffset: p.offset + page.items.length < page.total ? p.offset + page.items.length : null });
  },
  validationLogs: async (req: Request, res: Response) => {
    const { id } = parse(UuidParam, req.params);
    const q = await getQuestion(ctx.db, id, req.user!.id);
    if (!q) throw notFound('Question not found');
    const logs = await ctx.db.query('select validator, status, agrees, model, details, created_at from question_validation_logs where question_id = $1 order by created_at desc limit 50', [id]);
    res.json({ items: logs.rows });
  },
  /** Human review of flagged/uncertain questions (required when Groq and Gemini disagree). */
  review: async (req: Request, res: Response) => {
    const { id } = parse(UuidParam, req.params);
    const b = parse(ReviewBody, req.body);
    const q = await getQuestion(ctx.db, id, req.user!.id);
    if (!q) throw notFound('Question not found');
    const now = new Date().toISOString();
    const validation = { ...q.validation, status: b.decision, checkedAt: now, notes: `Human review (${b.decision})${b.note ? `: ${b.note}` : ''}` };
    if (q.ownerId) {
      await updateValidation(ctx.db, id, validation, now);
    }
    await ctx.db.query(
      `insert into question_validation_logs (question_id, validator, status, agrees, details, created_by) values ($1, 'human', $2, $3, $4, $5)`,
      [id, b.decision, b.decision === 'verified', JSON.stringify({ note: b.note ?? null, appliedToSharedQuestion: !q.ownerId }), req.user!.id],
    );
    res.json(await getQuestion(ctx.db, id, req.user!.id));
  },
});
