import type { Request, Response } from 'express';
import { APP_NAME, OFFICIAL_REFERENCE_URL, REFERENCE_PASSING_RULE, SIMULATOR_PRESETS, SUBJECTS, SIMULATOR_DISCLAIMER } from '@karylle/shared';
import type { AppContext } from '../context';

export const metaController = (ctx: AppContext) => ({
  health: async (_req: Request, res: Response) => {
    let db = 'ok';
    try {
      await ctx.db.query('select 1');
    } catch {
      db = 'unavailable';
    }
    res.status(db === 'ok' ? 200 : 503).json({
      app: APP_NAME,
      status: db === 'ok' ? 'ok' : 'degraded',
      db,
      ai: { groq: ctx.ai.status().groq.configured, gemini: ctx.ai.status().gemini.configured },
      authMode: ctx.env.AUTH_MODE,
      serverTime: new Date().toISOString(),
    });
  },
  blueprint: (_req: Request, res: Response) => {
    res.json({
      official: { subjects: SUBJECTS, reference: OFFICIAL_REFERENCE_URL, passingRuleReference: REFERENCE_PASSING_RULE },
      simulator: { presets: SIMULATOR_PRESETS, note: 'Question counts are simulator configuration, not official PRC counts.' },
      disclaimer: SIMULATOR_DISCLAIMER,
    });
  },
  analytics: async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const progress = await ctx.db.query('select topic_code, subject_code, answered, correct, accuracy, mastery, last_studied_at from study_progress where user_id = $1 order by subject_code, topic_code', [userId]);
    const results = await ctx.db.query(
      `select er.session_id, er.examination_id, er.subject_code, er.score_percent, er.correct, er.incorrect, er.unanswered, er.total, er.computed_at, e.title, e.kind
       from examination_results er join examinations e on e.id = er.examination_id where er.user_id = $1 order by er.computed_at desc limit 100`,
      [userId],
    );
    res.json({ studyProgress: progress.rows, examResults: results.rows });
  },
});
