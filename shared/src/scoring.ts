import { REFERENCE_PASSING_RULE, SUBJECT_CODES, SUBJECT_MAP, type SubjectCode } from './blueprint';
import type { ChoiceLabel, ExamAnswerRecord, ExamSessionRecord, Question, SessionResult } from './schemas';

export function scoreSession(
  questionIds: string[],
  questionsById: Map<string, Question> | Record<string, Question>,
  answers: Iterable<ExamAnswerRecord>,
): SessionResult {
  const get = (id: string) => (questionsById instanceof Map ? questionsById.get(id) : questionsById[id]);
  const byQ = new Map<string, ExamAnswerRecord>();
  for (const a of answers) byQ.set(a.questionId, a);
  let correct = 0,
    incorrect = 0,
    unanswered = 0,
    time = 0,
    timed = 0;
  const topicBreakdown: SessionResult['topicBreakdown'] = {};
  for (const id of questionIds) {
    const q = get(id);
    const a = byQ.get(id);
    const topic = q?.topic ?? 'unknown';
    topicBreakdown[topic] ??= { correct: 0, total: 0 };
    topicBreakdown[topic].total++;
    if (a?.timeSpentSeconds) {
      time += a.timeSpentSeconds;
      timed++;
    }
    if (!a || a.selected == null) {
      unanswered++;
      continue;
    }
    if (q && a.selected === q.correct) {
      correct++;
      topicBreakdown[topic].correct++;
    } else incorrect++;
  }
  const total = questionIds.length;
  return {
    total,
    correct,
    incorrect,
    unanswered,
    scorePercent: total ? round1((correct / total) * 100) : 0,
    averageTimeSeconds: timed ? round1(time / timed) : 0,
    topicBreakdown,
  };
}

export function isCorrect(q: Question, selected: ChoiceLabel | null | undefined): boolean {
  return selected != null && selected === q.correct;
}

/**
 * Weighted score using the official subject weights (35/35/30).
 * Returns null unless all three subject scores are available.
 */
export function weightedScore(subjectScores: Partial<Record<SubjectCode, number | null | undefined>>): number | null {
  let sum = 0;
  for (const code of SUBJECT_CODES) {
    const s = subjectScores[code];
    if (s == null || Number.isNaN(s)) return null;
    sum += (s * SUBJECT_MAP[code].weightPercent) / 100;
  }
  return round1(sum);
}

/** Reference pass/fail estimate (GWA ≥ 70, no subject < 50). Null unless all subjects are present. */
export function referencePass(subjectScores: Partial<Record<SubjectCode, number | null | undefined>>): boolean | null {
  const w = weightedScore(subjectScores);
  if (w == null) return null;
  return (
    w >= REFERENCE_PASSING_RULE.generalAverage &&
    SUBJECT_CODES.every((c) => (subjectScores[c] ?? 0) >= REFERENCE_PASSING_RULE.minimumSubject)
  );
}

export function examSubjectScores(sessions: ExamSessionRecord[]): Partial<Record<SubjectCode, number>> {
  const out: Partial<Record<SubjectCode, number>> = {};
  for (const s of sessions) if (s.result) out[s.subject] = s.result.scorePercent;
  return out;
}

export function round1(x: number): number {
  return Math.round(x * 10) / 10;
}
