import {
  ALL_TOPICS,
  MISTAKE_LABELS,
  SUBJECT_CODES,
  SUBJECT_MAP,
  topicName,
  type MistakeCategory,
  type SubjectCode,
} from './blueprint';
import { recordIdFor } from './ids';
import type {
  ChoiceLabel,
  ExamAnswerRecord,
  ExamSessionRecord,
  MasteryLevel,
  MistakeRecord,
  PracticeAttemptRecord,
  Question,
} from './schemas';
import { round1 } from './scoring';

export interface AnswerEvent {
  questionId: string;
  subject: SubjectCode;
  topic: string;
  correct: boolean;
  unanswered: boolean;
  timeSpentSeconds: number;
  at: string;
  source: 'exam' | 'practice';
}

export function collectAnswerEvents(
  questions: Map<string, Question>,
  sessions: ExamSessionRecord[],
  examAnswers: ExamAnswerRecord[],
  attempts: PracticeAttemptRecord[],
): AnswerEvent[] {
  const events: AnswerEvent[] = [];
  const answersBySession = new Map<string, Map<string, ExamAnswerRecord>>();
  for (const a of examAnswers) {
    if (!answersBySession.has(a.sessionId)) answersBySession.set(a.sessionId, new Map());
    answersBySession.get(a.sessionId)!.set(a.questionId, a);
  }
  for (const s of sessions) {
    if (s.status !== 'submitted' && s.status !== 'auto_submitted') continue;
    const map = answersBySession.get(s.id) ?? new Map();
    for (const qid of s.questionIds) {
      const q = questions.get(qid);
      if (!q) continue;
      const a = map.get(qid);
      events.push({
        questionId: qid,
        subject: q.subject,
        topic: q.topic,
        correct: !!a && a.selected === q.correct,
        unanswered: !a || a.selected == null,
        timeSpentSeconds: a?.timeSpentSeconds ?? 0,
        at: s.submittedAt ?? s.updatedAt,
        source: 'exam',
      });
    }
  }
  for (const att of attempts) {
    for (const a of att.answers) {
      const q = questions.get(a.questionId);
      if (!q) continue;
      events.push({
        questionId: a.questionId,
        subject: q.subject,
        topic: q.topic,
        correct: a.correct,
        unanswered: a.selected == null,
        timeSpentSeconds: a.timeSpentSeconds,
        at: a.answeredAt,
        source: 'practice',
      });
    }
  }
  return events.sort((x, y) => x.at.localeCompare(y.at));
}

export interface TopicStat {
  subject: SubjectCode;
  topic: string;
  name: string;
  answered: number;
  correct: number;
  accuracy: number;
  recentAccuracy: number;
  averageTimeSeconds: number;
  mastery: MasteryLevel;
  lastStudiedAt: string | null;
}

export function masteryLevel(answered: number, accuracy: number, recentAccuracy: number): MasteryLevel {
  if (answered === 0) return 'not_started';
  if (answered >= 8 && accuracy >= 85 && recentAccuracy >= 80) return 'mastered';
  if (answered >= 5 && accuracy >= 70) return 'proficient';
  if (accuracy >= 50) return 'developing';
  return 'learning';
}

export const MASTERY_LABELS: Record<MasteryLevel, string> = {
  not_started: 'Not started',
  learning: 'Learning',
  developing: 'Developing',
  proficient: 'Proficient',
  mastered: 'Mastered',
};

export function computeTopicStats(events: AnswerEvent[]): TopicStat[] {
  return ALL_TOPICS.map((t) => {
    const ev = events.filter((e) => e.topic === t.code);
    const answered = ev.length;
    const correct = ev.filter((e) => e.correct).length;
    const recent = ev.slice(-5);
    const accuracy = answered ? round1((correct / answered) * 100) : 0;
    const recentAccuracy = recent.length ? round1((recent.filter((e) => e.correct).length / recent.length) * 100) : 0;
    const timed = ev.filter((e) => e.timeSpentSeconds > 0);
    return {
      subject: t.subject,
      topic: t.code,
      name: t.name,
      answered,
      correct,
      accuracy,
      recentAccuracy,
      averageTimeSeconds: timed.length ? round1(timed.reduce((a, e) => a + e.timeSpentSeconds, 0) / timed.length) : 0,
      mastery: masteryLevel(answered, accuracy, recentAccuracy),
      lastStudiedAt: ev.length ? ev[ev.length - 1].at : null,
    };
  });
}

export interface SubjectStat {
  subject: SubjectCode;
  answered: number;
  correct: number;
  accuracy: number | null;
  topicsPracticed: number;
  topicsTotal: number;
}

export function computeSubjectStats(events: AnswerEvent[]): SubjectStat[] {
  return SUBJECT_CODES.map((code) => {
    const ev = events.filter((e) => e.subject === code);
    const correct = ev.filter((e) => e.correct).length;
    const topics = new Set(ev.map((e) => e.topic));
    return {
      subject: code,
      answered: ev.length,
      correct,
      accuracy: ev.length ? round1((correct / ev.length) * 100) : null,
      topicsPracticed: topics.size,
      topicsTotal: SUBJECT_MAP[code].topics.length,
    };
  });
}

export interface Readiness {
  score: number;
  coverage: number;
  components: Record<SubjectCode, { accuracy: number; coverage: number; weight: number }>;
  label: string;
}

/**
 * CELE readiness (simulator estimate): official subject weights × recent accuracy (last 100 answers per subject),
 * scaled by topic coverage (√coverage, so breadth matters but does not dominate).
 */
export function computeReadiness(events: AnswerEvent[]): Readiness {
  let score = 0;
  let cov = 0;
  const components = {} as Readiness['components'];
  for (const code of SUBJECT_CODES) {
    const ev = events.filter((e) => e.subject === code).slice(-100);
    const acc = ev.length ? (ev.filter((e) => e.correct).length / ev.length) * 100 : 0;
    const topics = new Set(ev.map((e) => e.topic)).size;
    const coverage = topics / SUBJECT_MAP[code].topics.length;
    const w = SUBJECT_MAP[code].weightPercent / 100;
    score += w * acc * Math.sqrt(coverage);
    cov += w * coverage;
    components[code] = { accuracy: round1(acc), coverage: round1(coverage * 100), weight: SUBJECT_MAP[code].weightPercent };
  }
  const s = round1(score);
  const label = s >= 80 ? 'Board-ready' : s >= 70 ? 'Nearly ready' : s >= 50 ? 'Building up' : s > 0 ? 'Getting started' : 'No data yet';
  return { score: s, coverage: round1(cov * 100), components, label };
}

/** Consecutive study days ending today (or yesterday if nothing yet today). Dates are local YYYY-MM-DD. */
export function studyStreak(activityDates: Iterable<string>, today: string): number {
  const set = new Set(activityDates);
  const d = new Date(today + 'T00:00:00Z');
  if (!set.has(today)) d.setUTCDate(d.getUTCDate() - 1);
  let streak = 0;
  for (;;) {
    const key = d.toISOString().slice(0, 10);
    if (!set.has(key)) break;
    streak++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return streak;
}

export function localDateKey(iso: string, tzOffsetMinutes = new Date().getTimezoneOffset()): string {
  const t = Date.parse(iso) - tzOffsetMinutes * 60000;
  return new Date(t).toISOString().slice(0, 10);
}

/* ---------------------------------------------------------------------------------------------- */
/* Learn From My Mistakes                                                                          */
/* ---------------------------------------------------------------------------------------------- */

export function classifyMistake(q: Question, selected: ChoiceLabel | null | undefined): MistakeCategory {
  if (selected == null) return 'misinterpretation';
  const choice = q.choices.find((c) => c.label === selected);
  return (choice?.mistakeCategory as MistakeCategory | null | undefined) ?? 'conceptual';
}

/** Record ids are derived from (user, question) so every device of the same user produces the same id. */
export function mistakeRecordId(userId: string, questionId: string): string {
  return recordIdFor('mistake', userId, questionId);
}
export function bookmarkRecordId(userId: string, questionId: string): string {
  return recordIdFor('bookmark', userId, questionId);
}
export function favoriteRecordId(userId: string, formulaId: string): string {
  return recordIdFor('formula_favorite', userId, formulaId);
}

/**
 * Updates the mistake log after an answer. Wrong answers create/increment a record; correct answers
 * on a logged question build a streak — two consecutive correct answers mark it mastered.
 */
export function updateMistakeRecord(
  userId: string,
  existing: MistakeRecord | undefined,
  q: Question,
  selected: ChoiceLabel | null,
  nowIso: string,
): MistakeRecord | undefined {
  const correct = selected != null && selected === q.correct;
  if (correct) {
    if (!existing) return undefined;
    const streak = existing.correctStreak + 1;
    const mastered = streak >= 2;
    return {
      ...existing,
      correctStreak: streak,
      mastered,
      masteredAt: mastered && !existing.mastered ? nowIso : existing.masteredAt ?? null,
      lastSeenAt: nowIso,
      updatedAt: nowIso,
    };
  }
  const category = classifyMistake(q, selected);
  if (!existing) {
    return {
      id: mistakeRecordId(userId, q.id),
      questionId: q.id,
      subject: q.subject,
      topic: q.topic,
      lastSelected: selected,
      category,
      occurrences: 1,
      correctStreak: 0,
      mastered: false,
      lastSeenAt: nowIso,
      masteredAt: null,
      updatedAt: nowIso,
    };
  }
  return {
    ...existing,
    lastSelected: selected,
    category,
    occurrences: existing.occurrences + 1,
    correctStreak: 0,
    mastered: false,
    masteredAt: null,
    lastSeenAt: nowIso,
    updatedAt: nowIso,
  };
}

export interface Recommendation {
  id: string;
  title: string;
  detail: string;
  priority: number;
  action:
    | { kind: 'practice_topic'; subject: SubjectCode; topic: string }
    | { kind: 'mastery_test'; subject: SubjectCode; topic: string }
    | { kind: 'formulas'; topic: string }
    | { kind: 'review_mistakes' }
    | { kind: 'board_simulation'; subject?: SubjectCode }
    | { kind: 'start_subject'; subject: SubjectCode };
}

export function mistakeSummary(mistakes: MistakeRecord[]): { category: MistakeCategory; label: string; count: number }[] {
  const counts = new Map<MistakeCategory, number>();
  for (const m of mistakes) if (!m.mastered) counts.set(m.category, (counts.get(m.category) ?? 0) + m.occurrences);
  return [...counts.entries()]
    .map(([category, count]) => ({ category, label: MISTAKE_LABELS[category], count }))
    .sort((a, b) => b.count - a.count);
}

const CATEGORY_TIPS: Record<MistakeCategory, string> = {
  conceptual: 'Revisit the underlying theory before doing more drills.',
  wrong_formula: 'Write the governing formula and its conditions before substituting values.',
  arithmetic: 'Slow down on the final computation; check with an estimate or a second method.',
  unit_conversion: 'Convert everything to one consistent unit system (N–mm–MPa or kN–m–kPa) first.',
  assumption: 'Check support conditions, loading and code assumptions stated in the problem.',
  misinterpretation: 'Underline exactly what is being asked before solving.',
};

export function buildRecommendations(topicStats: TopicStat[], mistakes: MistakeRecord[], hasFullSimulation: boolean): Recommendation[] {
  const recs: Recommendation[] = [];
  const practiced = topicStats.filter((t) => t.answered > 0);
  const weak = practiced
    .filter((t) => t.mastery === 'learning' || t.mastery === 'developing')
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, 3);
  for (const t of weak) {
    recs.push({
      id: `weak-${t.topic}`,
      title: `Strengthen ${t.name}`,
      detail: `Accuracy ${t.accuracy}% over ${t.answered} answers. Review the formulas, practice 10 targeted problems, then take a 5-question mastery test.`,
      priority: 100 - t.accuracy,
      action: { kind: 'practice_topic', subject: t.subject, topic: t.topic },
    });
    recs.push({
      id: `formulas-${t.topic}`,
      title: `Review formulas: ${t.name}`,
      detail: 'Go through the formula sheet and worked examples for this topic.',
      priority: 90 - t.accuracy,
      action: { kind: 'formulas', topic: t.topic },
    });
  }
  const nearlyMastered = practiced.filter((t) => t.mastery === 'proficient').slice(0, 2);
  for (const t of nearlyMastered) {
    recs.push({
      id: `mastery-${t.topic}`,
      title: `Mastery test: ${t.name}`,
      detail: 'You are proficient — a 5-question mastery test can confirm mastery.',
      priority: 40,
      action: { kind: 'mastery_test', subject: t.subject, topic: t.topic },
    });
  }
  const open = mistakes.filter((m) => !m.mastered);
  if (open.length) {
    const top = mistakeSummary(mistakes)[0];
    recs.push({
      id: 'mistakes',
      title: `Re-try ${open.length} missed question${open.length > 1 ? 's' : ''}`,
      detail: top ? `Most common: ${top.label}. ${CATEGORY_TIPS[top.category]}` : 'Re-answer your missed questions.',
      priority: 80,
      action: { kind: 'review_mistakes' },
    });
  }
  for (const code of SUBJECT_CODES) {
    if (!practiced.some((t) => t.subject === code)) {
      recs.push({
        id: `start-${code}`,
        title: `Start ${SUBJECT_MAP[code].shortName}`,
        detail: `No answers yet in this subject (${SUBJECT_MAP[code].weightPercent}% of the exam).`,
        priority: 70,
        action: { kind: 'start_subject', subject: code },
      });
    }
  }
  if (!hasFullSimulation && practiced.length >= 6) {
    recs.push({
      id: 'full-sim',
      title: 'Take a full board simulation',
      detail: 'Experience the real 6-, 5- and 4-hour sessions to build exam stamina.',
      priority: 50,
      action: { kind: 'board_simulation' },
    });
  }
  return recs.sort((a, b) => b.priority - a.priority);
}

export function weakestAndStrongest(subjects: SubjectStat[]): { strongest: SubjectStat | null; weakest: SubjectStat | null } {
  const withData = subjects.filter((s) => s.accuracy != null);
  if (!withData.length) return { strongest: null, weakest: null };
  const sorted = withData.slice().sort((a, b) => (b.accuracy ?? 0) - (a.accuracy ?? 0));
  return { strongest: sorted[0], weakest: sorted.length > 1 ? sorted[sorted.length - 1] : null };
}

export { topicName };
