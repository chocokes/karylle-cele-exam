import { describe, expect, it } from 'vitest';
import {
  FORMULAS,
  FORMULA_CATEGORIES,
  buildAnswerReview,
  buildExamReport,
  buildRecommendations,
  buildSeedBank,
  collectAnswerEvents,
  computeReadiness,
  computeTopicStats,
  createExamPlan,
  decideMerge,
  formatClock,
  formulaExample,
  isExpired,
  referencePass,
  remainingSeconds,
  reportToHtml,
  answerReviewToHtml,
  scoreSession,
  searchFormulas,
  selectExamQuestions,
  shouldAdoptServerChange,
  startSessionTimes,
  studyStreak,
  updateMistakeRecord,
  weightedScore,
  type ExamAnswerRecord,
  type Question,
} from '../src';

const bank = buildSeedBank();
const byId = new Map(bank.map((q) => [q.id, q] as [string, Question]));

describe('scoring', () => {
  it('computes weighted score only when all three subjects exist', () => {
    expect(weightedScore({ SAD: 80, AMSTC: 70 })).toBeNull();
    expect(weightedScore({ SAD: 80, AMSTC: 70, HGE: 60 })).toBe(70.5); // 28 + 24.5 + 18
    expect(referencePass({ SAD: 80, AMSTC: 70, HGE: 60 })).toBe(true);
    expect(referencePass({ SAD: 95, AMSTC: 90, HGE: 45 })).toBe(false); // subject below 50
    expect(referencePass({ SAD: 60 })).toBeNull();
  });
  it('scores a session with unanswered items', () => {
    const qs = bank.filter((q) => q.subject === 'SAD').slice(0, 4);
    const answers: ExamAnswerRecord[] = [
      { id: crypto.randomUUID(), sessionId: crypto.randomUUID(), questionId: qs[0].id, selected: qs[0].correct, marked: false, timeSpentSeconds: 30, updatedAt: 'x' },
      { id: crypto.randomUUID(), sessionId: crypto.randomUUID(), questionId: qs[1].id, selected: qs[1].correct === 'A' ? 'B' : 'A', marked: true, timeSpentSeconds: 50, updatedAt: 'x' },
    ];
    const r = scoreSession(qs.map((q) => q.id), byId, answers);
    expect(r).toMatchObject({ total: 4, correct: 1, incorrect: 1, unanswered: 2, scorePercent: 25, averageTimeSeconds: 40 });
  });
});

describe('timer', () => {
  it('derives remaining time from persisted timestamps', () => {
    const now = Date.parse('2026-11-28T08:00:00Z');
    const { startedAt, endsAt } = startSessionTimes(6 * 3600, now);
    const s = { status: 'in_progress' as const, startedAt, endsAt, durationSeconds: 6 * 3600 };
    expect(remainingSeconds(s, now)).toBe(21600);
    // simulate the app being closed for 2 hours
    expect(remainingSeconds(s, now + 2 * 3600 * 1000)).toBe(14400);
    expect(isExpired(s, now + 6 * 3600 * 1000)).toBe(true);
    expect(remainingSeconds(s, now + 7 * 3600 * 1000)).toBe(0);
    expect(formatClock(21600)).toBe('6:00:00');
    expect(formatClock(59)).toBe('00:59');
  });
});

describe('exam builder', () => {
  it('spreads questions across topics, excludes rejected ones, and fills shortfalls offline', () => {
    const rejected = { ...bank.find((q) => q.subject === 'HGE')!, validation: { status: 'rejected' as const, deterministic: 'not_run' as const, gemini: 'not_run' as const } };
    const testBank = bank.map((q) => (q.id === rejected.id ? rejected : q));
    const r = selectExamQuestions({ subject: 'HGE', count: 17, bank: testBank, seed: 42 });
    expect(r.questions).toHaveLength(17);
    expect(new Set(r.questions.map((q) => q.topic)).size).toBe(17); // one per coverage topic
    expect(r.questions.some((q) => q.id === rejected.id)).toBe(false);
    const big = selectExamQuestions({ subject: 'SAD', count: 150, bank, seed: 7 });
    expect(big.questions).toHaveLength(150);
    expect(big.generated.length).toBeGreaterThan(0);
    expect(new Set(big.questions.map((q) => q.contentHash)).size).toBe(150);
  });
  it('creates full-board plans with official durations', () => {
    const { exam, sessions } = createExamPlan({ kind: 'full_board', subjects: [], questionsPerSession: 10, source: 'bank', nowIso: new Date().toISOString() }, {});
    expect(exam.subjects).toEqual(['SAD', 'AMSTC', 'HGE']);
    expect(sessions.map((s) => s.durationSeconds)).toEqual([21600, 18000, 14400]);
  });
});

describe('analytics + mistakes', () => {
  it('computes readiness, mastery, streak and recommendations', () => {
    const qs = bank.filter((q) => q.subject === 'SAD').slice(0, 12);
    const attempt = {
      id: crypto.randomUUID(), subject: 'SAD' as const, difficulty: null, types: [], topics: [], mode: 'random' as const,
      questionIds: qs.map((q) => q.id),
      answers: qs.map((q, i) => ({ questionId: q.id, selected: i % 3 === 0 ? null : q.correct, correct: i % 3 !== 0, timeSpentSeconds: 60, answeredAt: `2026-11-2${i % 3}T10:00:00.000Z` })),
      status: 'completed' as const, startedAt: '2026-11-20T10:00:00.000Z', completedAt: '2026-11-22T10:00:00.000Z', updatedAt: '2026-11-22T10:00:00.000Z',
    };
    const events = collectAnswerEvents(byId, [], [], [attempt]);
    expect(events).toHaveLength(12);
    const stats = computeTopicStats(events);
    expect(stats.find((s) => s.answered > 0)).toBeTruthy();
    const readiness = computeReadiness(events);
    expect(readiness.score).toBeGreaterThan(0);
    expect(readiness.components.AMSTC.accuracy).toBe(0);
    expect(studyStreak(['2026-11-26', '2026-11-27', '2026-11-28'], '2026-11-28')).toBe(3);
    expect(studyStreak(['2026-11-26', '2026-11-27'], '2026-11-28')).toBe(2);
    expect(studyStreak(['2026-11-25'], '2026-11-28')).toBe(0);
    const recs = buildRecommendations(stats, [], false);
    expect(recs.some((r) => r.action.kind === 'start_subject')).toBe(true);
  });
  it('logs mistakes with categories and marks mastery after two correct answers', () => {
    const q = bank.find((x) => x.templateId === 'sad.ss-udl-mmax')!;
    const wrong = q.choices.find((c) => !c.isCorrect)!;
    let rec = updateMistakeRecord('u1', undefined, q, wrong.label, '2026-11-28T00:00:00Z');
    expect(rec?.category).toBe(wrong.mistakeCategory);
    rec = updateMistakeRecord('u1', rec, q, q.correct, '2026-11-28T01:00:00Z');
    expect(rec?.mastered).toBe(false);
    rec = updateMistakeRecord('u1', rec, q, q.correct, '2026-11-28T02:00:00Z');
    expect(rec?.mastered).toBe(true);
    expect(updateMistakeRecord('u1', undefined, q, q.correct, 'x')).toBeUndefined();
  });
});

describe('sync conflict rules', () => {
  const older = '2026-11-28T08:00:00.000Z';
  const newer = '2026-11-28T09:00:00.000Z';
  it('applies newer, rejects older, dedupes equal', () => {
    expect(decideMerge('bookmark', { data: {}, updatedAt: older }, { data: {}, updatedAt: newer })).toBe('apply');
    expect(decideMerge('bookmark', { data: {}, updatedAt: newer }, { data: {}, updatedAt: older })).toBe('stale');
    expect(decideMerge('bookmark', { data: {}, updatedAt: newer }, { data: {}, updatedAt: newer })).toBe('duplicate');
  });
  it('never reverts a submitted session, even with a newer timestamp', () => {
    expect(decideMerge('exam_session', { data: { status: 'submitted' }, updatedAt: older }, { data: { status: 'in_progress' }, updatedAt: newer })).toBe('stale');
    expect(decideMerge('exam_session', { data: { status: 'in_progress' }, updatedAt: newer }, { data: { status: 'submitted' }, updatedAt: older })).toBe('apply');
  });
  it('client keeps pending local edits over equal server copies', () => {
    expect(shouldAdoptServerChange('bookmark', { data: {}, updatedAt: newer }, { data: {}, updatedAt: older }, false)).toBe(false);
    expect(shouldAdoptServerChange('bookmark', { data: {}, updatedAt: older }, { data: {}, updatedAt: newer }, true)).toBe(true);
  });
});

describe('reports and formulas', () => {
  it('builds exam report models and HTML', () => {
    const now = '2026-11-28T10:00:00.000Z';
    const qs = bank.filter((q) => q.subject === 'SAD').slice(0, 3);
    const { exam, sessions } = createExamPlan({ kind: 'subject', subjects: ['SAD'], questionsPerSession: 3, source: 'bank', nowIso: now }, { SAD: qs.map((q) => q.id) });
    const answers: ExamAnswerRecord[] = qs.map((q, i) => ({ id: crypto.randomUUID(), sessionId: sessions[0].id, questionId: q.id, selected: i === 0 ? q.correct : q.choices.find((c) => !c.isCorrect)!.label, marked: false, timeSpentSeconds: 10, updatedAt: now }));
    sessions[0] = { ...sessions[0], status: 'submitted', result: scoreSession(sessions[0].questionIds, byId, answers) };
    const model = buildExamReport({ studentName: 'Test Student', exam, sessions, questionsById: byId, answers, generatedAt: now });
    expect(model.weightedScore).toBeNull();
    expect(model.totals).toMatchObject({ correct: 1, incorrect: 2 });
    expect(model.commonMistakes.length).toBeGreaterThan(0);
    const html = reportToHtml(model);
    expect(html).toContain('Test Student');
    expect(html).toContain('Simulator estimate');
    const review = buildAnswerReview(sessions[0], byId, answers);
    expect(review).toHaveLength(3);
    expect(answerReviewToHtml('Review', 'Test Student', review)).toContain('Correct answer');
  });
  it('formula library covers required categories with worked examples', () => {
    expect(FORMULAS.length).toBeGreaterThanOrEqual(70);
    for (const cat of FORMULA_CATEGORIES) expect(FORMULAS.some((f) => f.category === cat)).toBe(true);
    for (const f of FORMULAS) {
      const ex = formulaExample(f);
      expect(ex, f.id).not.toBeNull();
      expect(ex!.steps.length).toBeGreaterThan(0);
    }
    expect(new Set(FORMULAS.map((f) => f.id)).size).toBe(FORMULAS.length);
    expect(searchFormulas('bearing capacity').some((f) => f.id === 'ge-terzaghi')).toBe(true);
  });
});
