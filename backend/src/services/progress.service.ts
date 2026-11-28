import {
  computeTopicStats,
  examSubjectScores,
  referencePass,
  scoreSession,
  weightedScore,
  type AnswerEvent,
  type ExamAnswerRecord,
  type ExamSessionRecord,
  type Question,
} from '@karylle/shared';
import type { Db } from '../db/pool';
import { getQuestionsByIds } from '../db/question-repo';

/** Authoritative server-side scoring of a submitted session (uses the server's answer keys). */
export async function recomputeSessionResult(db: Db, userId: string, sessionId: string): Promise<void> {
  const s = await db.query('select * from examination_sessions where id = $1 and user_id = $2', [sessionId, userId]);
  if (!s.rowCount) return;
  const session = s.rows[0];
  if (session.status !== 'submitted' && session.status !== 'auto_submitted') return;
  const qids = (await db.query('select question_id from examination_questions where session_id = $1 order by position', [sessionId])).rows.map((r) => r.question_id as string);
  const questions = await getQuestionsByIds(db, qids, userId);
  const byId = new Map(questions.map((q) => [q.id, q] as [string, Question]));
  const answers = (await db.query('select * from student_answers where session_id = $1 and not deleted', [sessionId])).rows.map(
    (a): ExamAnswerRecord => ({
      id: a.id,
      sessionId: a.session_id,
      questionId: a.question_id,
      selected: a.selected_choice,
      marked: a.marked_for_review,
      timeSpentSeconds: Number(a.time_spent_seconds),
      updatedAt: new Date(a.updated_at).toISOString(),
    }),
  );
  const r = scoreSession(qids, byId, answers);
  await db.query(
    `insert into examination_results (session_id, examination_id, user_id, subject_code, total, correct, incorrect, unanswered, score_percent, average_time_seconds, topic_breakdown, computed_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now())
     on conflict (session_id) do update set total = excluded.total, correct = excluded.correct, incorrect = excluded.incorrect,
       unanswered = excluded.unanswered, score_percent = excluded.score_percent, average_time_seconds = excluded.average_time_seconds,
       topic_breakdown = excluded.topic_breakdown, computed_at = now()`,
    [sessionId, session.examination_id, userId, session.subject_code, r.total, r.correct, r.incorrect, r.unanswered, r.scorePercent, r.averageTimeSeconds, JSON.stringify(r.topicBreakdown)],
  );
  // When every session of the examination is scored, finalize the examination result.
  const all = await db.query(
    `select s.subject_code, s.status, er.score_percent from examination_sessions s
     left join examination_results er on er.session_id = s.id where s.examination_id = $1 and not s.deleted`,
    [session.examination_id],
  );
  const done = all.rows.every((x) => x.score_percent !== null && (x.status === 'submitted' || x.status === 'auto_submitted'));
  if (done) {
    const scores = examSubjectScores(
      all.rows.map((x) => ({ subject: x.subject_code, result: { scorePercent: x.score_percent } }) as unknown as ExamSessionRecord),
    );
    const result = {
      weightedScore: weightedScore(scores),
      subjectScores: scores,
      passedReference: referencePass(scores),
    };
    await db.query(
      `update examinations set status = 'completed', result = $2, completed_at = coalesce(completed_at, now()),
         updated_at = greatest(updated_at, now()) where id = $1 and user_id = $3`,
      [session.examination_id, JSON.stringify(result), userId],
    );
  }
}

/** Rebuilds per-topic study progress (mastery) from exam and practice answers. */
export async function recomputeStudyProgress(db: Db, userId: string): Promise<void> {
  const examRows = await db.query(
    `select eq.question_id, q.subject_code, q.topic_code, q.correct_choice, sa.selected_choice, coalesce(sa.time_spent_seconds, 0) as t,
            coalesce(s.submitted_at, s.updated_at) as at
     from examination_sessions s
     join examination_questions eq on eq.session_id = s.id
     join questions q on q.id = eq.question_id
     left join student_answers sa on sa.session_id = s.id and sa.question_id = eq.question_id and not sa.deleted
     where s.user_id = $1 and not s.deleted and s.status in ('submitted', 'auto_submitted')`,
    [userId],
  );
  const events: AnswerEvent[] = examRows.rows.map((r) => ({
    questionId: r.question_id,
    subject: r.subject_code,
    topic: r.topic_code,
    correct: r.selected_choice !== null && r.selected_choice === r.correct_choice,
    unanswered: r.selected_choice === null,
    timeSpentSeconds: Number(r.t),
    at: new Date(r.at).toISOString(),
    source: 'exam',
  }));
  const attempts = await db.query('select answers from practice_attempts where user_id = $1 and not deleted', [userId]);
  const practiceAnswers = attempts.rows.flatMap((r) => (Array.isArray(r.answers) ? r.answers : []));
  const ids = [...new Set(practiceAnswers.map((a: any) => a.questionId))];
  if (ids.length) {
    const qs = await db.query('select id, subject_code, topic_code, correct_choice from questions where id = any($1::uuid[])', [ids]);
    const map = new Map(qs.rows.map((q) => [q.id, q]));
    for (const a of practiceAnswers) {
      const q = map.get(a.questionId);
      if (!q) continue;
      events.push({
        questionId: a.questionId,
        subject: q.subject_code,
        topic: q.topic_code,
        correct: a.selected != null && a.selected === q.correct_choice,
        unanswered: a.selected == null,
        timeSpentSeconds: Number(a.timeSpentSeconds) || 0,
        at: a.answeredAt,
        source: 'practice',
      });
    }
  }
  events.sort((x, y) => x.at.localeCompare(y.at));
  const stats = computeTopicStats(events).filter((t) => t.answered > 0);
  for (const t of stats) {
    await db.query(
      `insert into study_progress (user_id, topic_code, subject_code, answered, correct, accuracy, mastery, last_studied_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8, now())
       on conflict (user_id, topic_code) do update set answered = excluded.answered, correct = excluded.correct, accuracy = excluded.accuracy,
         mastery = excluded.mastery, last_studied_at = excluded.last_studied_at, updated_at = now()
       where study_progress.answered <> excluded.answered or study_progress.correct <> excluded.correct or study_progress.mastery <> excluded.mastery`,
      [userId, t.topic, t.subject, t.answered, t.correct, t.accuracy, t.mastery, t.lastStudiedAt],
    );
  }
}
