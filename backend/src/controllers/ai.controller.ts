import type { Request, Response } from 'express';
import { QuestionSchema, similarTemplateQuestion } from '@karylle/shared';
import type { AppContext } from '../context';
import { withTransaction } from '../db/pool';
import { getQuestion, updateValidation, upsertQuestion } from '../db/question-repo';
import { badRequest, notFound, serviceUnavailable } from '../utils/http-error';
import { ExplainBody, GenerateBody, SimilarBody, UuidParam, parse } from '../validators';

export const aiController = (ctx: AppContext) => ({
  status: (_req: Request, res: Response) => {
    res.json({
      providers: ctx.ai.status(),
      routing: {
        question_generation: 'groq (fallback: gemini)',
        tutor: 'groq (fallback: gemini)',
        explanation: 'groq (fallback: gemini)',
        math_verification: 'gemini (no fallback — must stay independent)',
        quality_verification: 'gemini (no fallback — must stay independent)',
      },
    });
  },
  usage: async (req: Request, res: Response) => {
    const r = await ctx.db.query(
      `select provider, task, count(*)::int as calls, sum(case when success then 1 else 0 end)::int as ok,
         sum(case when fallback_used then 1 else 0 end)::int as fallbacks, coalesce(sum(prompt_tokens),0)::int as prompt_tokens,
         coalesce(sum(completion_tokens),0)::int as completion_tokens, round(avg(latency_ms))::int as avg_latency_ms
       from ai_usage_logs where user_id = $1 and created_at > now() - interval '30 days' group by provider, task order by provider, task`,
      [req.user!.id],
    );
    res.json({ windowDays: 30, items: r.rows });
  },
  generate: async (req: Request, res: Response) => {
    const b = parse(GenerateBody, req.body);
    if (!ctx.ai.isAvailable('question_generation')) throw serviceUnavailable('AI question generation is not configured on the server (GROQ_API_KEY / GEMINI_API_KEY).', 'ai_not_configured');
    const out = await ctx.generator.generate(req.user!.id, b);
    res.status(out.summary.generated ? 201 : 502).json(out);
  },
  verify: async (req: Request, res: Response) => {
    const { id } = parse(UuidParam, req.params);
    const q = await getQuestion(ctx.db, id, req.user!.id);
    if (!q) throw notFound('Question not found');
    if (!ctx.ai.isAvailable('quality_verification')) throw serviceUnavailable('Gemini verification is not configured on the server (GEMINI_API_KEY).', 'ai_not_configured');
    const result = await ctx.validator.verify(q, req.user!.id, ctx.db);
    // Shared (global) questions keep their stored status; the review is logged for the user.
    if (q.ownerId === req.user!.id) await updateValidation(ctx.db, id, result.validation, new Date().toISOString());
    res.json({ question: await getQuestion(ctx.db, id, req.user!.id), review: result.review, deterministic: result.deterministic, validation: result.validation });
  },
  explain: async (req: Request, res: Response) => {
    const b = parse(ExplainBody, req.body);
    let q = await getQuestion(ctx.db, b.questionId, req.user!.id);
    if (!q && b.question) {
      // Question created offline (e.g. template variant) that the server has not seen yet.
      const parsed = QuestionSchema.parse(b.question);
      if (parsed.id !== b.questionId) throw badRequest('question.id must equal questionId');
      q = parsed;
    }
    if (!q) throw notFound('Question not found');
    if (!ctx.ai.isAvailable('explanation')) throw serviceUnavailable('AI explanations are not configured on the server.', 'ai_not_configured');
    res.json(await ctx.explainer.explain(req.user!.id, q, b.selected, b.language, b.includeSimilar));
  },
  /** Similar questions with different values: deterministic for template questions, Groq for AI questions. */
  similar: async (req: Request, res: Response) => {
    const b = parse(SimilarBody, req.body);
    const q = await getQuestion(ctx.db, b.questionId, req.user!.id);
    if (!q) throw notFound('Question not found');
    if (q.templateId) {
      const base = (Date.now() % 1_000_000) + 1000;
      const now = new Date().toISOString();
      const items = Array.from({ length: b.count }, (_, i) => similarTemplateQuestion(q, base + i * 13, now)).filter((x): x is NonNullable<typeof x> => !!x);
      await withTransaction(ctx.db, async (client) => {
        for (const item of items) await upsertQuestion(client, item, { ownerId: null });
      });
      return res.json({ source: 'template', questions: items });
    }
    if (!ctx.ai.isAvailable('question_generation')) throw serviceUnavailable('AI generation is not configured on the server.', 'ai_not_configured');
    const out = await ctx.generator.generate(req.user!.id, { subject: q.subject, topic: q.topic, difficulty: q.difficulty, types: [q.type], count: b.count, verify: true });
    res.json({ source: 'ai', questions: out.questions, summary: out.summary });
  },
});
