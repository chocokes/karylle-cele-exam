import { AI_QUESTION_LABEL, type ChoiceLabel, type Question, type QuestionValidation } from '@karylle/shared';
import type { DbClient } from './pool';

const NIL = '00000000-0000-0000-0000-000000000000';

export interface UpsertOptions {
  ownerId?: string | null;
  batchId?: string | null;
}

/** Inserts or updates a question with its choices, solution and sources. Returns false if a duplicate hash exists under another id. */
export async function upsertQuestion(db: DbClient, q: Question, opts: UpsertOptions = {}): Promise<'inserted' | 'updated' | 'duplicate'> {
  const ownerId = opts.ownerId ?? q.ownerId ?? null;
  const dup = await db.query(
    `select id from questions where content_hash = $1 and coalesce(owner_id, $2::uuid) = coalesce($3::uuid, $2::uuid) and id <> $4`,
    [q.contentHash, NIL, ownerId, q.id],
  );
  if (dup.rowCount) return 'duplicate';
  const res = await db.query(
    `insert into questions (id, label, subject_code, topic_code, subtopic, difficulty, question_type, stem, correct_choice,
        formula, learning_objective, estimated_time_seconds, origin, template_id, template_seed, verification_expression,
        validation_status, deterministic_check, gemini_check, validation_notes, validated_at, content_hash, owner_id, batch_id,
        created_at, updated_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)
     on conflict (id) do update set
        subtopic = excluded.subtopic, difficulty = excluded.difficulty, question_type = excluded.question_type,
        stem = excluded.stem, correct_choice = excluded.correct_choice, formula = excluded.formula,
        learning_objective = excluded.learning_objective, estimated_time_seconds = excluded.estimated_time_seconds,
        verification_expression = excluded.verification_expression, validation_status = excluded.validation_status,
        deterministic_check = excluded.deterministic_check, gemini_check = excluded.gemini_check,
        validation_notes = excluded.validation_notes, validated_at = excluded.validated_at,
        content_hash = excluded.content_hash, updated_at = excluded.updated_at
     returning (xmax = 0) as inserted`,
    [
      q.id,
      AI_QUESTION_LABEL,
      q.subject,
      q.topic,
      q.subtopic,
      q.difficulty,
      q.type,
      q.stem,
      q.correct,
      q.formula,
      q.learningObjective,
      q.estimatedTimeSeconds,
      q.origin,
      q.templateId ?? null,
      q.templateSeed ?? null,
      q.verificationExpression ?? null,
      q.validation.status,
      q.validation.deterministic,
      q.validation.gemini,
      q.validation.notes ?? null,
      q.validation.checkedAt ?? null,
      q.contentHash,
      ownerId,
      opts.batchId ?? null,
      q.createdAt,
      q.updatedAt,
    ],
  );
  await db.query('delete from answer_choices where question_id = $1', [q.id]);
  for (const c of q.choices) {
    await db.query(
      'insert into answer_choices (question_id, label, text, is_correct, mistake_category, rationale) values ($1,$2,$3,$4,$5,$6)',
      [q.id, c.label, c.text, c.isCorrect, c.mistakeCategory ?? null, c.rationale ?? null],
    );
  }
  await db.query(
    `insert into question_solutions (question_id, steps, final_answer, explanation, common_mistakes) values ($1,$2,$3,$4,$5)
     on conflict (question_id) do update set steps = excluded.steps, final_answer = excluded.final_answer,
       explanation = excluded.explanation, common_mistakes = excluded.common_mistakes`,
    [q.id, JSON.stringify(q.solution.steps), q.solution.finalAnswer, q.explanation, JSON.stringify(q.commonMistakes)],
  );
  await db.query('delete from question_sources where question_id = $1', [q.id]);
  for (const [i, s] of q.sources.entries()) {
    await db.query('insert into question_sources (question_id, position, title, detail, url) values ($1,$2,$3,$4,$5)', [
      q.id,
      i,
      s.title,
      s.detail ?? null,
      s.url ?? null,
    ]);
  }
  return res.rows[0].inserted ? 'inserted' : 'updated';
}

export async function updateValidation(db: DbClient, questionId: string, v: QuestionValidation, nowIso: string): Promise<void> {
  await db.query(
    `update questions set validation_status = $2, deterministic_check = $3, gemini_check = $4, validation_notes = $5,
       validated_at = $6, updated_at = $6 where id = $1`,
    [questionId, v.status, v.deterministic, v.gemini, v.notes ?? null, nowIso],
  );
}

const SELECT_COLS = `q.id, q.subject_code, q.topic_code, q.subtopic, q.difficulty, q.question_type, q.stem, q.correct_choice,
  q.formula, q.learning_objective, q.estimated_time_seconds, q.origin, q.template_id, q.template_seed, q.verification_expression,
  q.validation_status, q.deterministic_check, q.gemini_check, q.validation_notes, q.validated_at, q.content_hash, q.owner_id,
  q.created_at, q.updated_at, q.seq`;

export interface QuestionRowWithSeq {
  question: Question;
  seq: number;
}

async function hydrate(db: DbClient, rows: any[]): Promise<QuestionRowWithSeq[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [choices, solutions, sources] = await Promise.all([
    db.query('select * from answer_choices where question_id = any($1::uuid[]) order by label', [ids]),
    db.query('select * from question_solutions where question_id = any($1::uuid[])', [ids]),
    db.query('select * from question_sources where question_id = any($1::uuid[]) order by position', [ids]),
  ]);
  const ch = group(choices.rows, 'question_id');
  const so = new Map(solutions.rows.map((r) => [r.question_id, r]));
  const src = group(sources.rows, 'question_id');
  return rows.map((r) => {
    const sol = so.get(r.id);
    const question: Question = {
      id: r.id,
      label: AI_QUESTION_LABEL,
      subject: r.subject_code,
      topic: r.topic_code,
      subtopic: r.subtopic,
      difficulty: r.difficulty,
      type: r.question_type,
      stem: r.stem,
      choices: (ch.get(r.id) ?? []).map((c: any) => ({
        label: c.label as ChoiceLabel,
        text: c.text,
        isCorrect: c.is_correct,
        mistakeCategory: c.mistake_category,
        rationale: c.rationale,
      })),
      correct: r.correct_choice,
      formula: r.formula,
      solution: { steps: sol?.steps ?? [], finalAnswer: sol?.final_answer ?? '' },
      explanation: sol?.explanation ?? '',
      commonMistakes: sol?.common_mistakes ?? [],
      learningObjective: r.learning_objective,
      estimatedTimeSeconds: r.estimated_time_seconds,
      sources: (src.get(r.id) ?? []).map((s: any) => ({
        title: s.title,
        ...(s.detail ? { detail: s.detail } : {}),
        ...(s.url ? { url: s.url } : {}),
      })),
      validation: {
        status: r.validation_status,
        deterministic: r.deterministic_check,
        gemini: r.gemini_check,
        notes: r.validation_notes,
        checkedAt: r.validated_at ? new Date(r.validated_at).toISOString() : null,
      },
      origin: r.origin,
      templateId: r.template_id,
      templateSeed: r.template_seed,
      verificationExpression: r.verification_expression,
      contentHash: r.content_hash,
      ownerId: r.owner_id,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
    return { question, seq: r.seq };
  });
}

function group(rows: any[], key: string): Map<string, any[]> {
  const m = new Map<string, any[]>();
  for (const r of rows) {
    if (!m.has(r[key])) m.set(r[key], []);
    m.get(r[key])!.push(r);
  }
  return m;
}

export async function getQuestionsByIds(db: DbClient, ids: string[], userId: string): Promise<Question[]> {
  if (!ids.length) return [];
  const res = await db.query(
    `select ${SELECT_COLS} from questions q where q.id = any($1::uuid[]) and (q.owner_id is null or q.owner_id = $2)`,
    [ids, userId],
  );
  return (await hydrate(db, res.rows)).map((r) => r.question);
}

export async function getQuestion(db: DbClient, id: string, userId: string): Promise<Question | null> {
  const [q] = await getQuestionsByIds(db, [id], userId);
  return q ?? null;
}

export interface QuestionListFilter {
  subject?: string;
  topic?: string;
  difficulty?: string;
  type?: string;
  status?: string;
  search?: string;
  limit: number;
  offset: number;
}

export async function listQuestions(db: DbClient, userId: string, f: QuestionListFilter): Promise<{ items: Question[]; total: number }> {
  const where = ['(q.owner_id is null or q.owner_id = $1)'];
  const args: unknown[] = [userId];
  const add = (sql: string, v: unknown) => {
    args.push(v);
    where.push(sql.replace('?', `$${args.length}`));
  };
  if (f.subject) add('q.subject_code = ?', f.subject);
  if (f.topic) add('q.topic_code = ?', f.topic);
  if (f.difficulty) add('q.difficulty = ?', f.difficulty);
  if (f.type) add('q.question_type = ?', f.type);
  if (f.status) add('q.validation_status = ?', f.status);
  if (f.search) add("q.stem ilike '%' || ? || '%'", f.search);
  const total = (await db.query(`select count(*)::int as n from questions q where ${where.join(' and ')}`, args)).rows[0].n;
  args.push(f.limit, f.offset);
  const res = await db.query(
    `select ${SELECT_COLS} from questions q where ${where.join(' and ')} order by q.created_at desc, q.id limit $${args.length - 1} offset $${args.length}`,
    args,
  );
  return { items: (await hydrate(db, res.rows)).map((r) => r.question), total };
}

/** Questions visible to the user that changed after `cursor` (sync pull). */
export async function questionsSince(db: DbClient, userId: string, cursor: number, limit: number): Promise<QuestionRowWithSeq[]> {
  const res = await db.query(
    `select ${SELECT_COLS} from questions q where q.seq > $2 and (q.owner_id is null or q.owner_id = $1) order by q.seq limit $3`,
    [userId, cursor, limit],
  );
  return hydrate(db, res.rows);
}

export async function existingHashes(db: DbClient, userId: string, subject: string): Promise<{ id: string; hash: string; stem: string; topic: string }[]> {
  const res = await db.query(
    'select id, content_hash, stem, topic_code from questions where subject_code = $1 and (owner_id is null or owner_id = $2)',
    [subject, userId],
  );
  return res.rows.map((r) => ({ id: r.id, hash: r.content_hash, stem: r.stem, topic: r.topic_code }));
}
