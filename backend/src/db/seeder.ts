import { ALL_TOPICS, FORMULAS, SUBJECTS, buildSeedBank, formulaExample } from '@karylle/shared';
import type pg from 'pg';
import { withTransaction } from './pool';
import { upsertQuestion } from './question-repo';

/** Idempotent seed of the PRC blueprint, formula library and starter question bank. */
export async function seedDatabase(pool: pg.Pool, log: (m: string) => void = () => undefined) {
  return withTransaction(pool, async (db) => {
    for (const [i, s] of SUBJECTS.entries()) {
      await db.query(
        `insert into subjects (code, name, short_name, exam_day, start_time, end_time, duration_minutes, weight_percent, sort_order)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         on conflict (code) do update set name = excluded.name, short_name = excluded.short_name, exam_day = excluded.exam_day,
           start_time = excluded.start_time, end_time = excluded.end_time, duration_minutes = excluded.duration_minutes,
           weight_percent = excluded.weight_percent, sort_order = excluded.sort_order`,
        [s.code, s.name, s.shortName, s.day, s.startTime, s.endTime, s.durationMinutes, s.weightPercent, i],
      );
    }
    for (const [i, t] of ALL_TOPICS.entries()) {
      await db.query(
        `insert into topics (code, subject_code, name, scope, sort_order) values ($1,$2,$3,$4,$5)
         on conflict (code) do update set subject_code = excluded.subject_code, name = excluded.name, scope = excluded.scope, sort_order = excluded.sort_order`,
        [t.code, t.subject, t.name, t.scope, i],
      );
    }
    for (const f of FORMULAS) {
      await db.query(
        `insert into formula_library (id, subject_code, category, topic_code, name, equation, variables, result_unit, application, example, reference, updated_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now())
         on conflict (id) do update set subject_code = excluded.subject_code, category = excluded.category, topic_code = excluded.topic_code,
           name = excluded.name, equation = excluded.equation, variables = excluded.variables, result_unit = excluded.result_unit,
           application = excluded.application, example = excluded.example, reference = excluded.reference, updated_at = now()`,
        [f.id, f.subject, f.category, f.topic, f.name, f.equation, JSON.stringify(f.variables), f.resultUnit, f.application, JSON.stringify(formulaExample(f)), f.reference],
      );
    }
    let inserted = 0;
    for (const q of buildSeedBank()) {
      const exists = await db.query('select 1 from questions where id = $1', [q.id]);
      if (exists.rowCount) continue; // never overwrite verification results of existing seed questions
      const r = await upsertQuestion(db, q, { ownerId: null });
      if (r === 'inserted') inserted++;
    }
    log(`subjects: ${SUBJECTS.length}, topics: ${ALL_TOPICS.length}, formulas: ${FORMULAS.length}, new seed questions: ${inserted}`);
    return { inserted };
  });
}
